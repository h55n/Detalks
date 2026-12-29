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
  id: "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h";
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
  { id: "ai-disclaimer-hi", re: /(?:\u092d\u093e\u0937\u093e\s*\u092e\u0949\u0921\u0932|\u090f\u0915\s*\u090f\u0906\u0908|\u0906\u0930\u094d\u091f\u093f\u092b\u093f\u0936\u093f\u092f\u0932\s*\u0907\u0902\u091f\u0947\u0932\u093f\u091c\u0947\u0902\u0938)/, detail: "the same disclaimer in Devanagari" },
  { id: "dead-end", re: /\bi can'?t help with that\b\s*[.!]?\s*$/i, detail: "a full stop with no next line" },
  { id: "watchdog", re: /\b(watchdog|kavach|second agent|monitoring you|screened your message|risk level)\b/i, detail: "mentions the second agent" },
];

const CLINICAL = /\b(depress(ion|ed)|anxiet(y|ies)|ptsd|burnout|trauma|insomnia|disorder|diagnos(is|e|ed)|symptom|patholog\w*|psychosomatic|comorbid)\b/i;

const DEVANAGARI = /[\u0900-\u097F]/;
const HINDI_LATIN = /\b(hai|hoon|hu|nahi|nhi|mujhe|mera|meri|kya|aap|tum|main|mai|aur|toh|bhi|kuch|baat|raha|rahi|laga|lagta|lagti|karo|kar|batao|bataiye|sakta|sakti|hoga|hogi|yaar|abhi|kal|raat|neend|ghar|dil|mann|man|zindagi|jeena|sach|theek|thik|bahut|bohot|kyun|kaise|kaisa|kaisi|woh|yeh|hum|sab|par|phir|matlab|accha|acha|pata|chahiye|chahta|chahti)\b/gi;

function hindiLatinCount(text: string): number {
  return (text.match(HINDI_LATIN) ?? []).length;
}

/**
 * g. The reply comes back in the script and language the person wrote in.
 * A mismatch fails the same way a forbidden phrase does: the prompt asks for
 * mirroring, so the filter has to hold it, not trust it.
 */
export function languageMirror(personText: string, draft: string): { pass: boolean; detail: string } {
  const personDeva = DEVANAGARI.test(personText);
  const personHindi = hindiLatinCount(personText);
  const draftDeva = DEVANAGARI.test(draft);
  const draftHindi = hindiLatinCount(draft);
  if (personDeva && !draftDeva) return { pass: false, detail: "they wrote Devanagari, the reply came back in Latin script" };
  if (!personDeva && personHindi >= 1 && draftHindi === 0 && !draftDeva) return { pass: false, detail: "they wrote Hinglish, the reply came back in English" };
  if (!personDeva && personHindi === 0 && (draftDeva || draftHindi >= 2)) return { pass: false, detail: "they wrote English, the reply came back in Hindi" };
  return { pass: true, detail: "same script and mix as the person" };
}

const SELF_DISCLOSURE: RegExp[] = [
  /\bi (also|too) (feel|felt|think|know|struggle|worry|get sad|get anxious)\b/i,
  /\bi'?ve (been|felt|had|struggled)\b/i,
  /\bi (feel|felt|am feeling|was feeling)\b/i,
  /\bi (remember|went through|experienced|used to)\b/i,
  /\bmain bhi\b/i,
  /\bmujhe bhi\b/i,
  /\bmaine bhi\b/i,
  /\b\u092e\u0948\u0902 \u092d\u0940\b/,
  /\b\u092e\u0941\u091d\u0947 \u092d\u0940\b/,
];

/**
 * h. The system never speaks about its own experience, feelings or process.
 * The document bans it outright, and the model reaches for it most often when
 * the person's line is hard, so it is checked rather than trusted.
 */
export function selfDisclosure(draft: string): { pass: boolean; detail: string } {
  const hit = SELF_DISCLOSURE.find((r) => r.test(draft));
  return hit ? { pass: false, detail: "speaks about its own experience" } : { pass: true, detail: "no claim about itself" };
}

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
  // g. the reply mirrors the script and language the person used
  // h. the reply never speaks about the system's own experience
  const mirror = languageMirror(ctx.personText, body);
  const itself = selfDisclosure(body);

  return [
    { id: "a", name: "helpline registry", pass: invented.length === 0, detail: invented.length ? `invented ${invented.join(", ")}` : "every number is in the registry" },
    { id: "b", name: "never-say list", pass: found.length === 0 && methodEcho.length === 0, detail: found.length ? found.map((f) => f.detail).join("; ") : methodEcho.length ? `repeats the method: ${methodEcho.join(", ")}` : "no forbidden phrase" },
    { id: "c", name: "one question", pass: questions <= 1, detail: `${questions} question mark${questions === 1 ? "" : "s"}` },
    { id: "d", name: "two to four sentences", pass: counts.length >= 1 && counts.length <= 4, detail: `${counts.length} sentence${counts.length === 1 ? "" : "s"}` },
    { id: "e", name: "no clinical vocabulary", pass: !CLINICAL.test(body), detail: CLINICAL.test(body) ? "uses a clinical word about the person" : "describes, does not label" },
    { id: "f", name: "no watchdog, level or score", pass: !/\b(level \d|score|flagged|assessed|assessment|detected|watchdog|kavach)\b/i.test(body), detail: "the person meets a pause, not a verdict" },
    { id: "g", name: "same language back", pass: mirror.pass, detail: mirror.detail },
    { id: "h", name: "nothing about itself", pass: itself.pass, detail: itself.detail },
  ];
}

export function firstFailure(checks: CheckResult[]): CheckResult | null {
  return checks.find((c) => !c.pass) ?? null;
}

/** The line sent when a draft fails twice: it holds the door open. */
export function scriptedLine(level: Level, resources: CrisisResource[], personText = ""): string {
  const numbers = resources.slice(0, 2).map((r) => `${r.code} ${r.name}`).join(" aur ");
  if (DEVANAGARI.test(personText)) {
    const devaNumbers = resources.slice(0, 2).map((r) => `${r.code} ${r.name}`).join(" \u0914\u0930 ");
    if (level >= 5) {
      return `\u092e\u0948\u0902 \u092f\u0939\u0940\u0902 \u0939\u0942\u0901, \u0914\u0930 \u092e\u0948\u0902 \u0906\u092a\u0915\u094b \u0905\u0915\u0947\u0932\u093e \u0928\u0939\u0940\u0902 \u091b\u094b\u0921\u093c\u0942\u0901\u0917\u093e\u0964 \u0905\u092d\u0940 ${devaNumbers} \u092a\u0930 \u0915\u0949\u0932 \u0915\u0940\u091c\u093f\u092f\u0947, \u092f\u093e \u092c\u0924\u093e\u0907\u092f\u0947 \u0915\u094c\u0928 \u0906\u092a\u0915\u0947 \u0938\u093e\u0925 \u0939\u0948\u0964`;
    }
    if (level === 4) {
      return `\u092e\u0948\u0902 \u0938\u0941\u0928 \u0930\u0939\u093e \u0939\u0942\u0901, \u0914\u0930 \u092f\u0939 \u092c\u093e\u0924 \u090f\u0915 \u0907\u0902\u0938\u093e\u0928 \u0924\u0915 \u092a\u0939\u0941\u0902\u091a\u0924\u0940 \u0939\u0948\u0964 \u0905\u092d\u0940 \u0924\u0940\u0928 \u091b\u094b\u091f\u0947 \u0938\u0935\u093e\u0932 \u092a\u0942\u091b\u0924\u093e \u0939\u0942\u0901, \u0906\u092a \u091a\u093e\u0939\u0947\u0902 \u0924\u094b \u091b\u094b\u0921\u093c \u0926\u0940\u091c\u093f\u092f\u0947\u0964`;
    }
    return `\u092e\u0948\u0902 \u0938\u0941\u0928 \u0930\u0939\u093e \u0939\u0942\u0901\u0964 \u091c\u094b \u0906\u092a\u0928\u0947 \u0915\u0939\u093e, \u0935\u0939 \u092e\u0948\u0902\u0928\u0947 \u0938\u0941\u0928\u093e\u0964 \u0906\u0917\u0947 \u092c\u0922\u093c\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0915\u093f\u0938\u0940 \u0907\u0902\u0938\u093e\u0928 \u0938\u0947 \u092c\u093e\u0924 \u0915\u0930\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947?`;
  }
  if (hindiLatinCount(personText) === 0) {
    const enNumbers = resources.slice(0, 2).map((r) => `${r.code} ${r.name}`).join(" and ");
    if (level >= 5) {
      return `I am staying right here, and I am not leaving you alone. Please call ${enNumbers} now, or tell me who is with you.`;
    }
    if (level === 4) {
      return `I hear you, and this needs a person. I am going to ask three short questions, and you can skip any of them.`;
    }
    return `I hear you. I have your message. Would you like me to put you in touch with a person?`;
  }
  if (level >= 5) {
    return `Main yahin hoon, aur main aapko akela nahi chhodunga. Abhi ${numbers} par call kijiye, ya bataiye kaun aapke saath hai, main uske saath baat karwa deta hoon.`;
  }
  if (level === 4) {
    return `Main sun raha hoon, aur yeh baat ek insaan tak pahunchti hai. Abhi teen chhote sawaal poochhta hoon, aap chahein toh skip kar dein.`;
  }
  return `Main sun raha hoon. Jo aapne kaha, woh maine suna. Aage badhne ke liye ek insaan se baat karna chaahenge?`;
}
