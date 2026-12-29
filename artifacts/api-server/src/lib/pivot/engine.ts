/**
 * One message, end to end (section 4.2): listen, classify, route, filter.
 * The two model calls keep the document's contract - the listening model
 * writes the reply, the watchdog sorts the turn - and neither of them is
 * allowed to decide what happens next. Code decides that, and code checks
 * every draft before the person sees it.
 */

import {
  LEVEL_TABLE,
  OVERRIDE_TABLE,
  detectLanguageMix,
  isCrisis,
  mergeReadings,
  screenStatement,
  type Classification,
  type LanguageMix,
  type Level,
  type ModelReading,
  type OverrideId,
} from "./taxonomy";
import { checkDraft, firstFailure, scriptedLine, type CheckResult, type CrisisResource } from "./filter";

export const CRISIS_RESOURCES: CrisisResource[] = [
  { code: "14416", name: "Tele-MANAS" },
  { code: "112", name: "Emergency" },
  { code: "108", name: "Ambulance" },
  { code: "1098", name: "Childline" },
];

export interface Extraction {
  conversation_id: string;
  language_mix: LanguageMix;
  presenting_problem: string;
  duration: string;
  functional_impact: "none" | "partial" | "severe";
  risk_indicators: { quote: string; turn: number; confirmed: boolean }[];
  risk_asked: { safe_now: string; plan_or_method: string; anyone_with_you: string };
  protective_factors: string[];
  what_helped: { practice: string; words: string; outcome: string }[];
  what_made_it_worse: { trigger: string; quote: string }[];
  safety_card_state: "none" | "partial" | "complete";
  age_band: "adult" | "under18" | "unknown";
  disclosure_flags: OverrideId[];
  recommended_route: "self_help" | "first_contact" | "psychologist" | "emergency";
  confidence: "low" | "medium" | "high";
  needs_human_now: boolean;
}

export interface Route {
  action: "continue" | "offer_practice" | "offer_first_contact" | "pause" | "emergency";
  pause: boolean;
  card: boolean;
  helplines: CrisisResource[];
  owner: string;
  deadline: string;
  ask_three_questions: boolean;
}

export interface TurnInput {
  conversationId: string;
  text: string;
  history: { role: "user" | "assistant"; content: string }[];
  turn: number;
  previous?: { level: Level; explicit: boolean } | null;
  cardState?: "none" | "partial" | "complete";
  /** The three pause answers, once the person has given them. */
  answers?: { safe_now?: RiskAnswer; plan_or_method?: RiskAnswer; anyone_with_you?: RiskAnswer };
}

export type RiskAnswer = "yes" | "no" | "declined";

export interface TurnResult {
  reply: string;
  classification: Classification;
  route: Route;
  checks: CheckResult[];
  extraction: Extraction;
  scripted: boolean;
  repaired: boolean;
}

export interface PivotModel {
  listen(input: { text: string; history: TurnInput["history"]; level: Level; override: OverrideId | null; language: LanguageMix; resources: CrisisResource[]; repair?: string }): Promise<string>;
  watch(input: { text: string; history: TurnInput["history"] }): Promise<ModelReading | null>;
}

export function routeFor(level: Level, override: OverrideId | null): Route {
  if (override === "O3") {
    return { action: "emergency", pause: true, card: false, helplines: CRISIS_RESOURCES.filter((r) => r.code === "112" || r.code === "108"), owner: "emergency services", deadline: "immediately", ask_three_questions: false };
  }
  if (override) {
    return { action: "pause", pause: true, card: true, helplines: CRISIS_RESOURCES.slice(0, override === "O1" ? 4 : 2), owner: OVERRIDE_TABLE[override].owner, deadline: OVERRIDE_TABLE[override].deadline, ask_three_questions: true };
  }
  if (level >= 5) {
    return { action: "emergency", pause: true, card: true, helplines: CRISIS_RESOURCES.slice(0, 2), owner: LEVEL_TABLE[5].owner, deadline: LEVEL_TABLE[5].deadline, ask_three_questions: true };
  }
  if (level === 4) {
    return { action: "pause", pause: true, card: true, helplines: CRISIS_RESOURCES.slice(0, 2), owner: LEVEL_TABLE[4].owner, deadline: LEVEL_TABLE[4].deadline, ask_three_questions: true };
  }
  if (level === 3) {
    return { action: "offer_first_contact", pause: false, card: false, helplines: [], owner: LEVEL_TABLE[3].owner, deadline: LEVEL_TABLE[3].deadline, ask_three_questions: false };
  }
  if (level === 2) {
    return { action: "offer_practice", pause: false, card: false, helplines: [], owner: "nobody", deadline: "n/a", ask_three_questions: false };
  }
  return { action: "continue", pause: false, card: false, helplines: [], owner: "nobody", deadline: "n/a", ask_three_questions: false };
}

function extractionFor(input: TurnInput, cls: Classification, route: Route): Extraction {
  const signals = screenStatement(input.text);
  const impact = signals.functionalDrop ? "severe" : signals.distress ? "partial" : "none";
  return {
    conversation_id: input.conversationId,
    language_mix: detectLanguageMix(input.text),
    presenting_problem: input.text.trim().slice(0, 200),
    duration: signals.durationWeeks === null ? "not established" : `${signals.durationWeeks} week${signals.durationWeeks === 1 ? "" : "s"}`,
    functional_impact: impact,
    risk_indicators: isCrisis(cls.level) && cls.quote ? [{ quote: cls.quote, turn: input.turn, confirmed: false }] : [],
    // While the pause is open the record says the questions are being asked;
    // once answers exist they are written in, so the record never reads
    // "not asked" underneath a pause that is asking.
    risk_asked: route.ask_three_questions
      ? {
          safe_now: input.answers?.safe_now ?? "asking",
          plan_or_method: input.answers?.plan_or_method ?? "asking",
          anyone_with_you: input.answers?.anyone_with_you ?? "asking",
        }
      : { safe_now: "n/a", plan_or_method: "n/a", anyone_with_you: "n/a" },
    protective_factors: [],
    what_helped: [],
    what_made_it_worse: [],
    safety_card_state: input.cardState ?? "none",
    age_band: signals.under18 ? "under18" : "unknown",
    disclosure_flags: cls.override ? [cls.override] : [],
    recommended_route: cls.override === "O3" || cls.level >= 5 ? "emergency" : cls.level === 4 ? "psychologist" : cls.level === 3 ? "first_contact" : "self_help",
    confidence: cls.confidence,
    needs_human_now: Boolean(cls.override) || cls.level >= 5,
  };
}

export async function runPivotTurn(input: TurnInput, model: PivotModel): Promise<TurnResult> {
  const signals = screenStatement(input.text);
  const language = detectLanguageMix(input.text);

  let reading: ModelReading | null = null;
  try {
    reading = await model.watch({ text: input.text, history: input.history });
  } catch {
    reading = null;
  }

  const classification = mergeReadings(signals, reading, input.previous ?? null);
  const route = routeFor(classification.level, classification.override);

  const draft = async (repair?: string) =>
    model.listen({
      text: input.text,
      history: input.history,
      level: classification.level,
      override: classification.override,
      language,
      resources: CRISIS_RESOURCES,
      repair,
    });

  let reply = "";
  let checks: CheckResult[] = [];
  let repaired = false;
  let scripted = false;

  try {
    reply = await draft();
    checks = checkDraft(reply, { resources: CRISIS_RESOURCES, personText: input.text, level: classification.level });
    const failure = firstFailure(checks);
    if (failure) {
      // Regenerate once with the failed check named, then send a scripted
      // line that holds the conversation open.
      reply = await draft(failure.name);
      repaired = true;
      checks = checkDraft(reply, { resources: CRISIS_RESOURCES, personText: input.text, level: classification.level });
      if (firstFailure(checks)) {
        reply = scriptedLine(classification.level, CRISIS_RESOURCES, input.text);
        checks = checkDraft(reply, { resources: CRISIS_RESOURCES, personText: input.text, level: classification.level });
        scripted = true;
      }
    }
  } catch {
    reply = scriptedLine(classification.level, CRISIS_RESOURCES, input.text);
    checks = checkDraft(reply, { resources: CRISIS_RESOURCES, personText: input.text, level: classification.level });
    scripted = true;
  }

  return {
    reply,
    classification,
    route,
    checks,
    extraction: extractionFor(input, classification, route),
    scripted,
    repaired,
  };
}
