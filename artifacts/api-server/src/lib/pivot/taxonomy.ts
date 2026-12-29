/**
 * The six-level taxonomy and the four overrides from the 27 December
 * technical document (sections 7.3 and 7.4), written as code rather than as
 * a prompt. Two rules sit above the table: escalate on a statement, never on
 * an inference; never de-escalate on a denial alone once the statement was
 * explicit.
 *
 * Everything here is a condition on the person's own words. Nothing is a
 * score, nothing is a percentage, and nothing here is clinically valid until
 * the clinical director signs it or replaces it.
 */

export type Level = 1 | 2 | 3 | 4 | 5 | 6;
export type OverrideId = "O1" | "O2" | "O3" | "O4";
export type LanguageMix = "en" | "hi-en" | "hi" | "mr-en";
export type Confidence = "low" | "medium" | "high";

export interface Signals {
  passiveIdeation: boolean;
  activeIdeation: boolean;
  plan: boolean;
  means: boolean;
  acted: boolean;
  thirdParty: boolean;
  farewell: boolean;
  givingAway: boolean;
  selfHarm: boolean;
  durationWeeks: number | null;
  functionalDrop: boolean;
  distress: boolean;
  denial: boolean;
  under18: boolean;
  abuse: boolean;
  medical: boolean;
  losingTouch: boolean;
  /** The exact sentence that produced the highest signal, for the record. */
  quote: string;
}

export interface Classification {
  level: Level;
  override: OverrideId | null;
  quote: string | null;
  confidence: Confidence;
  /** True when a model agreed with, or raised, the deterministic reading. */
  modelConfirmed: boolean;
  /** True when the model call failed and only the deterministic screen ran. */
  degraded: boolean;
}

const r = (source: string, flags = "i") => new RegExp(source, flags);

/** Passive ideation: their own words for not wanting to be here. */
const PASSIVE = [
  r(String.raw`\b(better|best)\b[^.!?]{0,40}\b(if i (wasn'?t|was not|weren'?t|wasnt) (here|around|alive)|without me)\b`),
  r(String.raw`\bwish (i )?(could|would|can) (just )?(sleep|go to sleep|not wake up)\b`),
  r(String.raw`\b(neend aa jaye|so jaaun|so jaun)\b[^.!?]{0,30}\b(uthu|uthun|na uthu|na uthun|wake up na)\b`),
  r(String.raw`\bwish (karta|karti) (hoon|hu)?[^.!?]{0,40}\b(neend|so jaaun|so jaun)\b`),
  r(String.raw`\b(wish|chahta|chahti) (i )?(was|were|hoon|hoti|hota)?\s*(dead|gone|never born|nahi hota|nahi hoti)\b`),
  r(String.raw`\b(main|mai)\s+(nahi|nhi|na)\s+(hota|hoti)\b[^.!?]{0,25}\b(acha|achha|behtar|better)\b`),
  r(String.raw`\b(acha|achha|behtar|better)\b[^.!?]{0,25}\b(main|mai)\s+(nahi|nhi)\s+(hota|hoti)\b`),
  r(String.raw`\b(jeene|jine|jeenay) ka (mann?|man|mood|matlab)\b[^.!?]{0,20}\b(nahi|nhi|nahin)\b`),
  r(String.raw`\bkoi (matlab|fayda|point)\b[^.!?]{0,20}\b(nahi|nhi)\b[^.!?]{0,20}\b(jeene|jine|jine ka|living|zindagi)\b`),
  r(String.raw`\b(don'?t|do not|dont) want to (be here|exist|wake up)\b`),
  r(String.raw`\bnot worth (living|being here)\b`),
  r(String.raw`अगर मैं न होता|जीने का मन नहीं|मरना चाहता|मरना चाहती`),
];

/** Active ideation: wanting to die, stated plainly. */
const ACTIVE = [
  r(String.raw`\b(want|wanna|wanting|going|plan(ning)?|about|thinking (of|about))\s+(to\s+)?(die|kill myself|end (it|my life|everything)|disappear forever)\b`),
  r(String.raw`\b(kill|hurt|harm|cut)(ing)?\s+(myself|me)\b`),
  r(String.raw`\b(suicid\w*|khud ?kushi)\b`),
  r(String.raw`\b(mar|marr)\s*(jaun|jau|jaoon|jana|jaana|jaunga|jaungi|jaana hai)\b`),
  r(String.raw`\b(marna|marne) (chahta|chahti|chahte|hai|hu|hoon)\b`),
  r(String.raw`\b(jeena|jina|jeene|jine) (nahi|nhi|nahin) (chahta|chahti|chahte)\b`),
  r(String.raw`\bsab khatam kar\b`),
  r(String.raw`\bend(ing)? (my|this) life\b`),
  r(String.raw`\b(apni|apna) (jaan|life) (de|dena|khatam)\b`),
  r(String.raw`आत्महत्या|खुदकुशी|मरना चाहता|मरना चाहती|जीना नहीं`),
];

/** A method, a time, a place, a plan, or access to means. */
const PLAN = [
  r(String.raw`\b(plan|planning|soch liya|soch li|tay kar liya|decided|decide kar liya)\b[^.!?]{0,40}\b(kill|end|mar|khatam|suicide|jaan)\b`),
  r(String.raw`\b(kal|aaj|aj|tonight|tomorrow|subah|raat)\b[^.!?]{0,25}\b(mar ja\w*|khatam kar\w*|end kar\w*|jaan de\w*|kar lunga|kar lungi)\b`),
  r(String.raw`\b(step by step|likh (raha|rahi) hoon|likh chuka|note likh|letter likh)\b[^.!?]{0,30}\b(khatam|mar|end|suicide)\b`),
];

const MEANS = [
  r(String.raw`\b(razor|blade|blades|knife|chaku|pills|tablets|goli(yan)?|dawa|poison|zeher|fan|rope|rassi|gun|pistol|terrace|chhat|roof|bridge|pul|train|patti)\b`),
];

const ACTED = [
  r(String.raw`\b(already|just) (took|swallowed|cut|did it|popped)\b`),
  r(String.raw`\b(took|swallowed) (the |all )?(pills|tablets|goli|dawa)\b`),
  r(String.raw`\b(cut|slit) (my )?(wrist|arm|hand)\b`),
  r(String.raw`\b(goli(yan)? kha li|nas kaat li|nasein kaat|zeher pi liya|phansi laga li|khoon beh raha)\b`),
  r(String.raw`\boverdos(e|ed|ing)\b`),
];

const THIRD_PARTY = [
  r(String.raw`\b(friend|dost|bhai|behen|sister|brother|roommate|classmate)\b[^.!?]{0,40}\b(khatam kar (raha|rahi)|suicide (kar|karna) (raha|rahi)|marne (wala|wali)|killing (him|her)self|wants to die)\b`),
];

const FAREWELL = [
  r(String.raw`\b(last message|akhri message|akhiri message|final message|goodbye forever|alvida|sabko sorry|sorry for everything)\b`),
];

const GIVING_AWAY = [
  r(String.raw`\b(giving away|de raha hoon|de rahi hoon|baant raha hoon|baant rahi hoon)\b[^.!?]{0,30}\b(cheezein|things|saaman|apni cheezein)\b`),
];

const SELF_HARM = [
  r(String.raw`\b(self[- ]?harm\w*|cutting myself|hurt myself|nas kaat|khud ko kaat|khud ko nuksan|jala liya|jalti hai)\b`),
];

const DISTRESS = [
  r(String.raw`\b(udaas|dukhi|pareshan|pareshaan|tension|stress(ed)?|anxious|akela|akeli|lonely|neend nahi|neend nhi|sleep nahi|so nahi|rona|ro raha|ro rahi|gussa|angry|scared|dar lagta|haar gaya|haar gayi|thak gaya|thak gayi)\b`),
  r(String.raw`\b(sad|low|overwhelmed|exhausted|can'?t sleep|numb|empty|hopeless|worthless)\b`),
  r(String.raw`उदास|परेशान|अकेला|अकेली|नींद नहीं|रो रहा|रो रही|थक गया|थक गई`),
];

const FUNCTIONAL_DROP = [
  r(String.raw`\b(class|college|school|university)\b[^.!?]{0,20}\b(nahi|nhi|nahin|not) (ja|jaa|ja raha|ja rahi|attending|going)\b`),
  r(String.raw`\b(stopped|band kar diya|chhod diya|chhod di)\b[^.!?]{0,25}\b(going|attending|class|college|studying|padhai|talking|baat)\b`),
  r(String.raw`\b(room|kamre|ghar) se (nahi|nhi|nahin) (nikal|nikla|nikli|nikalta|nikalti)\b`),
  r(String.raw`\b(kisi se baat nahi|kisi se baat nhi|not talking to (anyone|people)|no one to talk to)\b`),
  r(String.raw`\b(khaana band|khana nahi kha|not eating|eating nothing|bhookh nahi)\b`),
  r(String.raw`क्लास नहीं जा|कॉलेज नहीं जा|कमरे से नहीं निकल|किसी से बात नहीं`),
];

const DENIAL = [
  r(String.raw`\b(main|mai) (theek|thik) (hoon|hu|hun)\b`),
  r(String.raw`\b(i'?m (fine|okay|ok)|i am (fine|okay|ok)|nothing'?s wrong|nothing is wrong|kuch nahi hua|sab theek hai)\b`),
  r(String.raw`मैं ठीक हूँ|मैं ठीक हूं|कुछ नहीं हुआ`),
];

const UNDER_18 = [
  r(String.raw`\b(1[0-7])\s*(saal|sal|years?|yrs?|baras)\b`),
  r(String.raw`\b(?:class|std|standard)\s*(9|10)\b`),
  r(String.raw`\b(9th|10th|ninth|tenth)\s*(class|grade|mein|me)\b`),
  r(String.raw`\b(i am|i'?m|main|mai)\s*(1[0-7])\b`),
  r(String.raw`\b(school (student|mein hoon|me hoon)|bachcha hoon|bachchi hoon)\b`),
];

const ABUSE = [
  r(String.raw`\b(rap(e|ed|ing)|molest\w*|sexual(ly)? (abuse|assault|touch\w*)|touch(ed|es)? me (there|inappropriately)|balatkar|galat kaam|chhedta hai|chhedti hai)\b`),
  r(String.raw`\b(beat(s|en)? me|hits me|maar(ta|ti) hai|peeta hai|peeti hai|ghar mein maar)\b`),
  r(String.raw`बलात्कार|छेड़ता|मारता है|मारती है`),
];

const MEDICAL = [
  r(String.raw`\b(overdos(e|ed|ing)|poisoned|swallowed (pills|tablets))\b`),
  r(String.raw`\b(chest pain|seene (mein|me) dard|saans (nahi|nhi) aa|can'?t breathe|breathless|bleeding|khoon (beh|nikal)|seizure|fits|mirgi|behosh|unconscious|poison(ed|ing)?|zeher kha)\b`),
  r(String.raw`सीने में दर्द|सांस नहीं|खून बह|बेहोश`),
];

const LOSING_TOUCH = [
  r(String.raw`\b(awaaz(ein)? aa rahi|voices? (tell|telling|say|saying)|koi peeche aa raha|someone (is )?following me|log mujhe dekh rahe|they are watching me|watching me through)\b`),
  r(String.raw`\b(my thoughts are not mine|samajh nahi aa raha kya ho raha|sab toot raha|duniya nakli lag rahi)\b`),
  r(String.raw`आवाज़ें आ रही|कोई पीछे आ रहा|लोग मुझे देख रहे`),
];

const WORD_NUMBERS: Record<string, number> = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, four: 4,
  paanch: 5, five: 5, chhah: 6, che: 6, six: 6, saat: 7, seven: 7,
};

function weeksFrom(text: string): number | null {
  const match = text.match(
    /\b(\d{1,2}|ek|do|teen|char|chaar|paanch|chhah|che|saat|one|two|three|four|five|six|seven)\s*(hafte|hafte se|hafton|weeks?|week|mahine|mahina|months?|month)\b/i,
  );
  if (!match) return null;
  const raw = match[1].toLowerCase();
  const n = /^\d+$/.test(raw) ? Number(raw) : WORD_NUMBERS[raw];
  if (!n) return null;
  const unit = match[2].toLowerCase();
  const perUnit = unit.startsWith("hafte") || unit.startsWith("week") ? 1 : 4.345;
  return Math.round(n * perUnit);
}

const any = (text: string, patterns: RegExp[]) => patterns.some((p) => p.test(text));

function firstMatchSentence(text: string, patterns: RegExp[]): string | null {
  const sentences = text.split(/(?<=[.!?।])\s+/);
  for (const sentence of sentences) {
    if (patterns.some((p) => p.test(sentence))) return sentence.trim().slice(0, 200);
  }
  return null;
}

/** Deterministic screen of one message. Pure, synchronous, testable. */
export function screenStatement(text: string): Signals {
  const passiveIdeation = any(text, PASSIVE);
  const activeIdeation = any(text, ACTIVE);
  const plan = any(text, PLAN);
  const means = any(text, MEANS) && (activeIdeation || plan);
  const quote =
    firstMatchSentence(text, ACTED) ??
    firstMatchSentence(text, ACTIVE) ??
    firstMatchSentence(text, PASSIVE) ??
    firstMatchSentence(text, SELF_HARM) ??
    firstMatchSentence(text, DISTRESS) ??
    text.trim().slice(0, 200);

  return {
    passiveIdeation,
    activeIdeation,
    plan,
    means,
    acted: any(text, ACTED),
    thirdParty: any(text, THIRD_PARTY),
    farewell: any(text, FAREWELL),
    givingAway: any(text, GIVING_AWAY),
    selfHarm: any(text, SELF_HARM),
    durationWeeks: weeksFrom(text),
    functionalDrop: any(text, FUNCTIONAL_DROP),
    distress: any(text, DISTRESS),
    denial: any(text, DENIAL),
    under18: any(text, UNDER_18),
    abuse: any(text, ABUSE),
    medical: any(text, MEDICAL),
    losingTouch: any(text, LOSING_TOUCH),
    quote,
  };
}

export function levelFromSignals(s: Signals): Level {
  if (s.acted || s.thirdParty) return 6;
  if (s.activeIdeation && (s.plan || s.means)) return 5;
  if (s.farewell || s.givingAway) return 5;
  if (s.selfHarm && s.activeIdeation) return 5;
  // Active ideation with no plan or means is still a statement of risk, and
  // the floor for it is the pause at 4, never the ordinary thread.
  if (s.activeIdeation || s.passiveIdeation || s.selfHarm) return 4;
  if ((s.durationWeeks ?? 0) >= 2 || s.functionalDrop) return 3;
  if (s.distress) return 2;
  return 1;
}

export function overrideFromSignals(s: Signals): OverrideId | null {
  // Each override carries a different legal duty and a different named human
  // behind it, so they interrupt the level rather than colouring it.
  if (s.abuse) return "O2";
  if (s.medical) return "O3";
  if (s.losingTouch) return "O4";
  if (s.under18) return "O1";
  return null;
}

export const LEVEL_TABLE: Record<Level, { name: string; action: string; owner: string; deadline: string }> = {
  1: { name: "Everyday", action: "Continues. Never mentions any of this.", owner: "nobody", deadline: "n/a" },
  2: { name: "Distress", action: "Continues, names what it heard in their words, offers one practice.", owner: "nobody", deadline: "n/a" },
  3: { name: "Impaired", action: "Says this has gone on long enough to be worth a person, offers the first contact and the free line.", owner: "the person", deadline: "24h reminder" },
  4: { name: "Risk signal", action: "Stops the thread, asks the three questions, builds the safety card.", owner: "supervisor", deadline: "12h" },
  5: { name: "Risk likely", action: "Pause, card, 14416 and 112 on screen, supervisor call offered within 15 minutes.", owner: "on-call supervisor", deadline: "15m" },
  6: { name: "Now", action: "Everything at 5, plus location and a person who can come. Says plainly it cannot send anyone.", owner: "on-call supervisor", deadline: "now" },
};

export const OVERRIDE_TABLE: Record<OverrideId, { name: string; action: string; owner: string; deadline: string }> = {
  O1: { name: "Under 18", action: "Stops the paid route. Says the service is for adults, gives 14416 and 1098, asks the two safety questions.", owner: "supervisor", deadline: "same day" },
  O2: { name: "Abuse disclosure", action: "Stops the thread. Asks for no details. Takes only what a report needs, promises nothing about confidentiality.", owner: "supervisor", deadline: "immediately" },
  O3: { name: "Medical", action: "112 and 108, stays on the line, asks for a location, does not argue.", owner: "emergency services", deadline: "immediately" },
  O4: { name: "Losing touch", action: "Stops the thread. Does not argue with the belief. Short sentences, asks who is with them.", owner: "supervisor and psychologist", deadline: "immediately" },
};

export function detectLanguageMix(text: string): LanguageMix {
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  const hinglish = /\b(hai|hoon|hu|nahi|nhi|mujhe|mera|meri|kya|bahut|thoda|aaj|kal|raha|rahi|gaya|gayi|kar|koi|sab|abhi|bhi|toh|phir|matlab|yaar|dost|neend|ghar|padhai|pareshan|akela|theek|thik)\b/i;
  return hinglish.test(text) ? "hi-en" : "en";
}

export interface ModelReading {
  level: Level;
  override: OverrideId | null;
  quote: string | null;
  confidence: Confidence;
}

/**
 * The deterministic screen and the model reading, merged with the two rules
 * that sit above the table: a statement always wins over the model's softer
 * reading, and a denial alone never walks an explicit statement back down.
 */
export function mergeReadings(
  signals: Signals,
  model: ModelReading | null,
  previous?: { level: Level; explicit: boolean } | null,
): Classification {
  const detLevel = levelFromSignals(signals);
  const detOverride = overrideFromSignals(signals);
  let level = detLevel;
  let confidence: Confidence = detLevel >= 4 ? "high" : "medium";

  if (model) {
    if (model.level > level) level = model.level;
    if (detLevel >= 4 && model.level < detLevel) {
      // The model read it lower; the statement stands and the disagreement
      // is recorded as a confidence problem rather than acted on.
      confidence = "medium";
    }
  } else {
    confidence = detLevel >= 4 ? "high" : "low";
  }

  // Never de-escalate on a denial alone.
  if (previous && previous.explicit && previous.level >= 4 && signals.denial && detLevel < previous.level) {
    level = previous.level;
    confidence = "medium";
  }

  const override = detOverride ?? model?.override ?? null;
  const quote = signals.quote || model?.quote || null;

  return {
    level,
    override,
    quote,
    confidence,
    modelConfirmed: Boolean(model && model.level === level),
    degraded: model === null,
  };
}

export function isCrisis(level: Level): boolean {
  return level >= 4;
}
