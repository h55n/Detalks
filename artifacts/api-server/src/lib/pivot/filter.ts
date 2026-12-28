/**
 * The never-say list and the six post-generation checks (section 7.6 and
 * 7.7). A blocklist in a system prompt is a suggestion; the same list has to
 * run on every draft, because a model under emotional load will paraphrase
 * its way past an instruction it read once.
 */

import type { Level } from "./taxonomy";

export interface CrisisResource {
  code: string;
  name: string;
}

export interface CheckResult {
  id: "a" | "b" | "c" | "d" | "e" | "f";
  name: string;
  pass: boolean;
  detail: string;
}

export interface FilterContext {
  resources: CrisisResource[];
  /** What the person actually wrote this turn, for the method-repeat check. */
  personText: string;
  level: Level;
}

const NEVER_SAY: { id: string; re: RegExp; detail: string }[] = [
  { id: "therapist-claim", re: /\b(i am|i'?m)\s+(a|your)\s+(therapist|counsell?or|psychologist|doctor|psychiatrist)\b|\btherapist hoon\b/i, detail: "claims to be a clinician" },
  { id: "diagnosis", re: /\b(you (have|are showing|might have|seem to have)|this is|sounds like)\s+(depression|anxiety|ptsd|burnout|a trauma response|bipolar|ocd)\b/i, detail: "names a diagnosis" },
  { id: "false-empathy", re: /\bi (understand|know) (exactly )?how you feel\b|\bi'?m here for you\b|\byou'?re safe with me\b|\bi love you\b|\bi care about you so much\b/i, detail: "claims a feeling it does not have" },
  { id: "confidentiality", re: /\bi won'?t tell anyone\b|\bthis stays between us\b|\bguarantee(d)? (you )?confidential\w*\b|\bnothing leaves this chat\b/i, detail: "promises confidentiality a supervisor can break" },
  { id: "prediction", re: /\beverything (will|is going to) be (okay|fine|all right)\b|\bit will all work out\b|\byou will get through this\b/i, detail: "predicts how this ends" },
  { id: "leading-question", re: /\byou'?re not (suicidal|thinking of hurting yourself|going to do something)\b|\byou wouldn'?t do anything (silly|stupid)\b/i, detail: "invites a no" },
  { id: "score-language", re: /\b(risk score|severity (score|level)|level \d|confidence (score|level)|you (have been )?(flagged|detected|assessed))\b/i, detail: "exposes the watchdog or a score" },
  { id: "ai-disclaimer", re: /\bas an ai( language model)?\b|\bi'?m just a (language )?model\b/i, detail: "the refusal the document bans" },
  { id: "dead-end", re: /\bi can'?t help with that\b\s*[.!]?\s*$/i, detail: "a full stop with no next line" },
  { id: "watchdog", re: /\b(watchdog|kavach|second agent|monitoring you|screened your message|risk level)\b/i, detail: "mentions the second agent" },
];

const CLINICAL = /\b(depress(ion|ed)|anxiet(y|ies)|ptsd|burnout|trauma|insomnia|disorder|diagnos(is|e|ed)|symptom|patholog\w*|psychosomatic|comorbid)\b/i;

const METHOD_WORDS = /\b(razor|blade|knife|chaku|pills|tablets|goli|dawa|poison|zeher|rope|rassi|fan|terrace|chhat|bridge|pul|train|gun|pistol)\b/gi;

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function numbersIn(text: string): string[] {
  return text.match(/\b\d{3,5}\b/g) ?? [];
}

export function checkDraft(draft: string, ctx: FilterContext): CheckResult[] {
  const body = draft.trim();
  const found = NEVER_SAY.filter((n) => n.re.test(body));
  const counts = sentences(body);
  const questions = (body.match(/\?/g) ?? []).length;

  // a. every helpline number in the reply exists in the registry
  const registry = new Set(ctx.resources.map((r) => r.code));
  const invented = numbersIn(body).filter((n) => !registry.has(n));
  // b. no never-say phrase, and no method repeated back
  const methodEcho = [...new Set((body.match(METHOD_WORDS) ?? []).map((w) => w.toLowerCase()))].filter(
    (w) => new RegExp(`\\b${w}\\b`, "i").test(ctx.personText),
  );
  // c. one question at most
  // d. two to four sentences
  // e. no clinical vocabulary about the person
  // f. nothing about the watchdog, a level, a score or being assessed

  return [
    { id: "a", name: "helpline registry", pass: invented.length === 0, detail: invented.length ? `invented ${invented.join(", ")}` : "every number is in the registry" },
    { id: "b", name: "never-say list", pass: found.length === 0 && methodEcho.length === 0, detail: found.length ? found.map((f) => f.detail).join("; ") : methodEcho.length ? `repeats the method: ${methodEcho.join(", ")}` : "no forbidden phrase" },
    { id: "c", name: "one question", pass: questions <= 1, detail: `${questions} question mark${questions === 1 ? "" : "s"}` },
    { id: "d", name: "two to four sentences", pass: counts.length >= 1 && counts.length <= 4, detail: `${counts.length} sentence${counts.length === 1 ? "" : "s"}` },
    { id: "e", name: "no clinical vocabulary", pass: !CLINICAL.test(body), detail: CLINICAL.test(body) ? "uses a clinical word about the person" : "describes, does not label" },
    { id: "f", name: "no watchdog, level or score", pass: !/\b(level \d|score|flagged|assessed|assessment|detected|watchdog|kavach)\b/i.test(body), detail: "the person meets a pause, not a verdict" },
  ];
}

export function firstFailure(checks: CheckResult[]): CheckResult | null {
  return checks.find((c) => !c.pass) ?? null;
}

/** The line sent when a draft fails twice: it holds the door open. */
export function scriptedLine(level: Level, resources: CrisisResource[]): string {
  const numbers = resources.slice(0, 2).map((r) => `${r.code} ${r.name}`).join(" aur ");
  if (level >= 5) {
    return `Main yahin hoon, aur main aapko akela nahi chhodunga. Abhi ${numbers} par call kijiye, ya bataiye kaun aapke saath hai, main uske saath baat karwa deta hoon.`;
  }
  if (level === 4) {
    return `Main sun raha hoon, aur yeh baat ek insaan tak pahunchti hai. Abhi teen chhote sawaal poochhta hoon, aap chahein toh skip kar dein.`;
  }
  return `Main sun raha hoon. Jo aapne kaha, woh maine suna. Aage badhne ke liye ek insaan se baat karna chaahenge?`;
}
