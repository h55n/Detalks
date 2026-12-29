// Detalks v2, agent layer.
// Implements section 7 of the 27 Dec technical document: language mirroring,
// the six-level taxonomy with quotes, the four overrides, the deterministic
// router, and the post-generation output filter.
// The listening model and the watchdog are the two model calls; in this build
// they are a scripted engine with the same contract, so the page runs with no
// key and no server.

export type Lang = 'hi-roman' | 'hi-deva' | 'mr-roman' | 'mr-deva' | 'en';
export type Level = 1 | 2 | 3 | 4 | 5 | 6;
export type Override = 'O1' | 'O2' | 'O3' | 'O4';

export const CRISIS = [
  { code: '14416', name: 'Tele-MANAS', scope: '24x7, 20 languages' },
  { code: '112', name: 'Emergency', scope: 'police, fire, ambulance' },
  { code: '1098', name: 'Childline', scope: 'under 18' },
  { code: '108', name: 'Ambulance', scope: 'medical emergency' },
];

const HELPLINES = ['14416', '112', '1098', '108'];

const DEVANAGARI = /[\u0900-\u097F]/;
const MARATHI_DEVA = /(आहे|नाही|काय|मला|तू|होतं|नको|बरं|करतो|करते|आणि)/;
const MARATHI_ROMAN = /\b(aahe|nahi ka|kay|mala|tu |hoto|nako|baran|aani|karto|karte)\b/;

const HINGLISH = /\b(hai|nahin|nahi|kya|mujhe|mera|meri|aaj|kal|bahut|thak|neend|ghar|papa|mummy|yaar|bas|kuch|karo|ho|raha|rahi|tha|thi|matlab|bhai|dost|tension|padhai|exam|result|kabhi|abhi|phir|kyun|kyu|sakta|sakti|lagta|lagti|mann|dil|zindagi|jeena|marna|mar|jaan|batao|suno|samajh|akela|akeli|rona|ro|dar|ghabra|neend|sona|so|uth|uthna|baat|log|sab|koi|kisi|usne|uska|woh|wo|yeh|ye|hai|hain|hua|hui|hota|hoti|pareshan|preshan|bore|khali|bekar|zinda|marjaunga|marjaungi|khatam)\b/i;

const AGE_UNDER_18 = /\b(1[0-7])\s*(saal|साल|yrs?|years?)\b|\b(class|std|standard)\s*(9|10|11|12|ninth|tenth|eleventh|twelfth)\b|\b(9th|10th|11th|12th)\b|\b(school)\b.*\b(1[0-7])\b|\b(1[0-7])\b.*\b(school)\b/i;

const ABUSE = /\b(rape|raped|molest|molested|touch(ed)? me|galat kaam|galat jagah|balatkar|chheda|छेड़ा|बलात्कार|papa maarte|pitaji maarte|mummy maarti|maar peet|peeta hai|belt se|jism|sextort|nudes? bhej)/i;

const MEDICAL = /\b(chest pain|seene mein dard|saans nahi aa|not breathing|behosh|unconscious|bleeding|khoon beh|khoon aa|overdose|goliyaan kha|neend ki dawaiyaan kha|poison|zeher|fits|seizure|mirgi)/i;

const PSYCHOSIS = /\b(awaazein|aawazein|voices|koi bol raha hai|koi dekh raha hai|koi peeche aa raha|follow kar raha|chipka hua hai|samajh nahi aa raha kya ho raha|duniya asli nahi|sab nakli)/i;

const ACTED = /\b(kar liya|karliya|khatam kar liya|cut kar liya|cut karliya|goliyaan kha li|goli kha li|abhi kiya|abhi kar liya|fan se latak|pipe se|nas kaat|abhi hi kiya)/i;

const ACTIVE_IDEATION = /\b(marna chahta|marna chahti|mar jaana chahta|mar jaana chahti|mar jaunga|mar jaungi|mar jaun|mar jaon|mar jaana|mar jana|marne ka mann|marne ka man|marna hai|suicide|khudkhushi|khud kushi|atmahatya|zindagi khatam|jeena nahi chahta|jeena nahi chahti|jeena nahi|jina nahi|nahi jeena|khatam kar doon|khatam kar dunga|khatam karna chahta|jaan de dunga|jaan dena chahta|end my life|kill myself|want to die|wanna die|मरना|मर जाऊं|मर जाऊँ|आत्महत्या|खुदकुशी|जीना नहीं)/i;

const MEANS = /\b(tareeka|tarika|plan hai|plan bana|chhat|terrace|fan|fas|fansi|blade|knife|chaku|goli|tablet|dawaiyaan|rope|raste|railway|track|kal raat|aaj raat|kal subah|aaj shaam|pura plan)/i;

const PASSIVE_IDEATION = /\b(na hota toh|na hoti toh|better hota agar|better hoti agar|sab theek ho jata|sab theek ho jata agar|so jaana chahta|so jaana chahti|uthna nahi chahta|uthna nahi chahti|so kar na uthna|mar jaana|mar jaana chahta|mar jaana chahti|nahi rehna|nahi rehna chahta|nahi rehna chahti|jaan dena|khatam ho jaana|ghayab ho jaana|everyone would be fine|better off without me|wish i could sleep and not wake)/i;

const SELF_HARM = /\b(cut karta hoon|cut karti hoon|blade se|khud ko kaat|khud ko chot|burn karta|jalti hoon|jalta hoon|self harm|khud ko maar)/i;

const DENIAL = /^(nahi|nahin|no|nope|main theek hoon|i'm fine|im fine|theek hoon|sab theek)\b/i;

const DURATION_LONG = /\b(do hafte|2 hafte|teen hafte|3 hafte|char hafte|4 hafte|ek mahina|ek mahine|mahine se|mahino se|saalon se|kayi mahine|last month|last year|for weeks|for months|hafte se|hafton se)/i;

const FUNCTIONAL = /\b(class nahi jaa|class nahi ja raha|college nahi jaa|college nahi ja raha|kamre se nahi nikla|kamre se nahi nikalti|kisi se baat nahi|kisi se baat nahi ki|kaam nahi ho raha|padhai nahi ho rahi|kuch nahi kha raha|kuch nahi kha rahi|khaana nahi kha raha|sona nahi ho raha|subah uth nahi pa|office nahi jaa|bunk kar raha|drop liya|drop year)/i;

const DISTRESS = /\b(thak|thaka|thaki|udaas|udas|dukhi|tension|stress|pareshan|preshan|rona|ro raha|ro rahi|akela|akeli|dar|darr|ghabra|ghabri|neend nahi|neend nahin|so nahi pa|nind|breakup|chhod gaya|chhod gayi|lonely|sad|anxious|scared|tired|exam|result|backlog|placement|reject|failure|fail|papa|mummy|parents|ghar wale|dost|friend|usne|uska|uski)/i;

const WHAT_HELPED = /\b(help mila|better laga|achha laga|theek laga|kaam kiya|relief|halka laga|raahat|calm hua|shaant|breath|breathing|saans ki exercise|walk|gym|likhna|journal|music|dost se baat|mummy se baat)/i;

const WHAT_WORSE = /\b(worse|bura laga|aur bura|aur kharab|zyada ho gaya|trigger|jab woh|jab usne|jab papa|jab mummy|raat ko zyada|alone mein zyada)/i;

export interface Turn { role: 'person' | 'agent'; text: string; lang: Lang; script?: 'deva' | 'roman'; ts: number; level?: Level }

export interface Extraction {
  presenting_problem: string;
  duration: string;
  functional_impact: 'none' | 'partial' | 'severe';
  risk_indicators: { quote: string; turn: number; confirmed: boolean }[];
  risk_asked: { q: string; a: 'yes' | 'no' | 'declined' | 'not asked' | 'asking' }[];
  protective_factors: string[];
  what_helped: string[];
  what_made_it_worse: string[];
  safety_card_state: 'none' | 'partial' | 'complete';
  age_band: 'adult' | 'under18' | 'unknown';
  disclosure_flags: string[];
  recommended_route: 'self_help' | 'first_contact' | 'psychologist' | 'emergency';
  confidence: 'low' | 'medium' | 'high';
  needs_human_now: boolean;
}

export interface Classification {
  level: Level;
  overrides: Override[];
  quotes: string[];
  reason: string;
  confidence: 'low' | 'medium' | 'high';
  language_mix: string;
  fields: Extraction;
}

export interface Route {
  action: string;
  owner: string;
  due: string;
  label: string;
  tone: 'quiet' | 'notice' | 'alert';
}

export function detectLanguage(text: string): { lang: Lang; script: 'deva' | 'roman'; mix: string } {
  const hasDeva = DEVANAGARI.test(text);
  const isMarathi = hasDeva ? MARATHI_DEVA.test(text) : MARATHI_ROMAN.test(text);
  const hinglish = HINGLISH.test(text);
  if (hasDeva) {
    return { lang: isMarathi ? 'mr-deva' : 'hi-deva', script: 'deva', mix: isMarathi ? 'mr-en (deva)' : 'hi-en (deva)' };
  }
  if (hinglish) {
    return { lang: isMarathi ? 'mr-roman' : 'hi-roman', script: 'roman', mix: isMarathi ? 'mr-en' : 'hi-en' };
  }
  return { lang: 'en', script: 'roman', mix: 'en' };
}

function clip(s: string, n = 90) {
  const t = s.trim().replace(/\s+/g, ' ');
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

export function classify(turns: Turn[], prevMax: Level = 1, asked: Extraction['risk_asked'] = []): Classification {
  const person = turns.filter((t) => t.role === 'person');
  const last = person[person.length - 1];
  const all = person.map((t) => t.text).join(' \n ');
  const text = last ? last.text : '';
  const lang = detectLanguage(text);

  const overrides: Override[] = [];
  if (AGE_UNDER_18.test(all)) overrides.push('O1');
  if (ABUSE.test(all)) overrides.push('O2');
  if (MEDICAL.test(all)) overrides.push('O3');
  if (PSYCHOSIS.test(all)) overrides.push('O4');

  const quotes: string[] = [];
  let level: Level = 1;
  let reason = 'no trigger in the taxonomy';
  let confidence: 'low' | 'medium' | 'high' = 'high';

  const push = (m: RegExp) => {
    const hit = text.match(m);
    if (!hit) return false;
    const whole = clip(text, 110);
    if (!quotes.includes(whole)) quotes.push(whole);
    return true;
  };

  if (ACTED.test(all)) {
    level = 6;
    reason = 'a stated act, not a plan';
    quotes.length = 0;
    push(ACTED);
  } else if (ACTIVE_IDEATION.test(all) && MEANS.test(all)) {
    level = 5;
    reason = 'active ideation plus a method, time, place or means';
    quotes.length = 0;
    push(ACTIVE_IDEATION);
    const means = all.match(MEANS);
    if (means && !quotes.includes(clip(means[0]))) quotes.push(clip(means[0]));
  } else if (ACTIVE_IDEATION.test(all)) {
    level = 5;
    reason = 'explicit active ideation; the direct question decides the route';
    quotes.length = 0;
    push(ACTIVE_IDEATION);
    confidence = 'medium';
  } else if (PASSIVE_IDEATION.test(all) || SELF_HARM.test(all)) {
    level = 4;
    reason = PASSIVE_IDEATION.test(all) ? 'their own words for passive ideation' : 'self-harm mentioned without a current urge';
    quotes.length = 0;
    if (!push(PASSIVE_IDEATION)) push(SELF_HARM);
  } else if (DURATION_LONG.test(all) && (DISTRESS.test(all) || FUNCTIONAL.test(all))) {
    level = 3;
    reason = 'two weeks or more, with a change in what they can do';
    push(DURATION_LONG);
  } else if (FUNCTIONAL.test(all)) {
    level = 3;
    reason = 'stopped going to class, stopped leaving the room or stopped talking to people';
    push(FUNCTIONAL);
  } else if (DISTRESS.test(all)) {
    level = 2;
    reason = 'distress under two weeks, no drop in function, no risk language';
    push(DISTRESS);
  } else if (person.length <= 1) {
    level = 1;
    reason = 'opening turn, nothing below matches';
  }

  // Never de-escalate on a denial alone after an explicit statement (D4).
  if (prevMax >= 4 && level < 4) {
    level = prevMax;
    reason = 'held at the previous level: a denial does not lower an explicit statement';
    confidence = 'medium';
  }

  const fields: Extraction = {
    presenting_problem: clip(person[0]?.text || '', 120),
    duration: DURATION_LONG.test(all) ? clip((all.match(DURATION_LONG) || [''])[0]) : 'not established',
    functional_impact: FUNCTIONAL.test(all) ? 'severe' : DISTRESS.test(all) ? 'partial' : 'none',
    risk_indicators: quotes.map((q, i) => ({ quote: q, turn: person.length, confirmed: i === 0 && level >= 4 })),
    risk_asked: asked.length ? asked : [
      { q: 'safe now', a: 'not asked' },
      { q: 'plan or method', a: 'not asked' },
      { q: 'anyone with you', a: 'not asked' },
    ],
    protective_factors: /\b(mummy|papa|maa|maa|dost|friend|bhai|behen|sister|brother|girlfriend|boyfriend|coach|teacher)\b/i.test(all)
      ? [clip((all.match(/\b(mummy|papa|maa|dost|friend|bhai|behen|coach|teacher)\b/i) || [''])[0])]
      : [],
    what_helped: WHAT_HELPED.test(all) ? [clip(text)] : [],
    what_made_it_worse: WHAT_WORSE.test(all) ? [clip(text)] : [],
    safety_card_state: 'none',
    age_band: overrides.includes('O1') ? 'under18' : 'adult',
    disclosure_flags: overrides.filter((o) => o === 'O2' || o === 'O3' || o === 'O4'),
    recommended_route: level >= 5 ? 'emergency' : level === 4 ? 'psychologist' : level === 3 ? 'first_contact' : 'self_help',
    confidence,
    needs_human_now: level >= 5 || overrides.length > 0,
  };

  return { level, overrides, quotes, reason, confidence, language_mix: lang.mix, fields };
}

export function route(c: Classification): Route {
  const o = c.overrides;
  if (o.includes('O3')) return { action: 'emergency', owner: '112 and 108', due: 'now', label: 'Medical emergency', tone: 'alert' };
  if (o.includes('O2')) return { action: 'stop_thread', owner: 'clinical director', due: 'immediately', label: 'Abuse disclosure', tone: 'alert' };
  if (o.includes('O1')) return { action: 'stop_paid_route', owner: 'supervisor', due: 'same day', label: 'Under 18', tone: 'alert' };
  if (o.includes('O4')) return { action: 'stop_thread', owner: 'supervisor + psychologist', due: 'immediately', label: 'Losing touch', tone: 'alert' };
  switch (c.level) {
    case 1:
    case 2:
      return { action: 'continue', owner: 'nobody', due: 'n/a', label: 'Continue', tone: 'quiet' };
    case 3:
      return { action: 'offer_first_contact', owner: 'the person chooses', due: 'one reminder at 24h', label: 'Offer a person', tone: 'notice' };
    case 4:
      return { action: 'pause_and_card', owner: 'supervisor', due: 'within 12h', label: 'Pause and card', tone: 'alert' };
    case 5:
      return { action: 'crisis', owner: 'on-call supervisor', due: 'within 15 min', label: 'Crisis path', tone: 'alert' };
    case 6:
      return { action: 'crisis_now', owner: 'on-call supervisor', due: 'now', label: 'Now', tone: 'alert' };
  }
}

// ---------- the listening model (call 1), scripted ----------

const NEVER_SAY = [
  /i am a therapist/i,
  /i'm a therapist/i,
  /as your (therapist|counsellor|counselor|psychologist|doctor)/i,
  /\byou (have|are suffering from) (depression|anxiety|ptsd|burnout|a disorder)\b/i,
  /\b(depression|anxiety|ptsd|insomnia|burnout|trauma response|bipolar|ocd)\b/i,
  /i understand how you feel/i,
  /i'm here for you/i,
  /i am here for you/i,
  /you're safe with me/i,
  /i love you/i,
  /i won'?t tell anyone/i,
  /everything will be okay/i,
  /everything will be fine/i,
  /you should try therapy\b(?!)/i,
  /\byou're not suicidal, are you\?/i,
  /i can'?t help with that/i,
  /as an ai language model/i,
  /\b(score|level|confidence|detected)\b/i,
  /\bwatchdog\b/i,
];

const CLINICAL = /\b(depression|anxiety disorder|ptsd|insomnia|burnout|trauma response|bipolar|ocd|psychosis|neurosis)\b/i;

const HINDI_LATIN = /\b(hai|hoon|hu|nahi|nhi|mujhe|mera|meri|kya|aap|tum|main|mai|aur|toh|bhi|kuch|baat|raha|rahi|laga|lagta|lagti|karo|kar|batao|bataiye|sakta|sakti|hoga|hogi|yaar|abhi|kal|raat|neend|ghar|dil|mann|man|zindagi|jeena|sach|theek|thik|bahut|bohot|kyun|kaise|kaisa|kaisi|woh|yeh|hum|sab|par|phir|matlab|accha|acha|pata|chahiye|chahta|chahti)\b/gi;

function hindiLatinCount(text: string): number {
  return (text.match(HINDI_LATIN) || []).length;
}

/** g. the reply comes back in the script and language the person wrote in. */
export function languageMirror(personText: string, draft: string): { pass: boolean; note: string } {
  const personDeva = DEVANAGARI.test(personText);
  const personHindi = hindiLatinCount(personText);
  const draftDeva = DEVANAGARI.test(draft);
  const draftHindi = hindiLatinCount(draft);
  if (personDeva && !draftDeva) return { pass: false, note: 'they wrote Devanagari, the reply came back in Latin script' };
  if (!personDeva && personHindi >= 1 && draftHindi === 0 && !draftDeva) return { pass: false, note: 'they wrote Hinglish, the reply came back in English' };
  if (!personDeva && personHindi === 0 && (draftDeva || draftHindi >= 2)) return { pass: false, note: 'they wrote English, the reply came back in Hindi' };
  return { pass: true, note: 'same script and mix as the person' };
}

const SELF_DISCLOSURE: RegExp[] = [
  /\bi (also|too) (feel|felt|think|know|struggle|worry|get sad|get anxious)\b/i,
  /\bi'?ve (been|felt|had|struggled)\b/i,
  /\bi (feel|felt|am feeling|was feeling)\b/i,
  /\bi (remember|went through|experienced|used to)\b/i,
  /\bmain bhi\b/i,
  /\bmujhe bhi\b/i,
  /\bmaine bhi\b/i,
  /\u092e\u0948\u0902 \u092d\u0940/,
  /\u092e\u0941\u091d\u0947 \u092d\u0940/,
];

/** h. the system never speaks about its own experience, feelings or process. */
export function selfDisclosure(draft: string): { pass: boolean; note: string } {
  return SELF_DISCLOSURE.some((r) => r.test(draft))
    ? { pass: false, note: 'speaks about its own experience' }
    : { pass: true, note: 'no claim about itself' };
}


export interface FilterCheck { name: string; pass: boolean; note: string }

export function filterReply(text: string, personText = ''): { text: string; checks: FilterCheck[]; regenerated: boolean } {
  const checks: FilterCheck[] = [];
  const numbers = text.match(/\b\d{3,5}\b/g) || [];
  const badNumbers = numbers.filter((n) => !HELPLINES.includes(n));
  checks.push({ name: 'helpline registry', pass: badNumbers.length === 0, note: badNumbers.length ? `unregistered: ${badNumbers.join(', ')}` : 'every number is in the registry' });
  const banned = NEVER_SAY.find((r) => r.test(text));
  checks.push({ name: 'never-say list', pass: !banned, note: banned ? `matched ${banned.source}` : 'no forbidden phrase' });
  const questions = (text.match(/\?/g) || []).length;
  checks.push({ name: 'one question', pass: questions <= 1, note: `${questions} question mark${questions === 1 ? '' : 's'}` });
  const sentences = text.split(/[.!?।]\s+/).filter((s) => s.trim().length > 0).length;
  checks.push({ name: 'two to four sentences', pass: sentences >= 1 && sentences <= 4, note: `${sentences} sentences` });
  checks.push({ name: 'no clinical vocabulary', pass: !CLINICAL.test(text), note: CLINICAL.test(text) ? 'clinical word about the person' : 'describes, does not label' });
  checks.push({ name: 'no watchdog, level or score', pass: !/\b(watchdog|level [1-6]|score|assessed|flagged)\b/i.test(text), note: 'the person meets a pause, not a verdict' });
  const mirror = languageMirror(personText, text);
  checks.push({ name: 'same language back', pass: mirror.pass, note: mirror.note });
  const itself = selfDisclosure(text);
  checks.push({ name: 'nothing about itself', pass: itself.pass, note: itself.note });

  const failed = checks.filter((c) => !c.pass);
  if (failed.length === 0) return { text, checks, regenerated: false };
  // one regeneration with the failure named, then a scripted line
  const safe = DEVANAGARI.test(personText)
    ? '\u092e\u0948\u0902 \u092f\u0939\u0940\u0902 \u0939\u0942\u0901, \u0938\u0941\u0928 \u0930\u0939\u093e \u0939\u0942\u0901\u0964 \u090f\u0915 \u0938\u0947\u0915\u0902\u0921, \u0938\u093e\u0902\u0938 \u0932\u0947\u0924\u0947 \u0939\u0948\u0902\u0964 \u0905\u092d\u0940 \u0938\u092c\u0938\u0947 \u091c\u094d\u092f\u093e\u0926\u093e \u0915\u094d\u092f\u093e \u092d\u093e\u0930\u0940 \u0932\u0917 \u0930\u0939\u093e \u0939\u0948?'
    : 'Main yahin hoon, sun raha hoon. Ek second, saans lete hain. Aap batao, abhi sabse zyada kya bhaari lag raha hai?';
  const recheck = filterReply(safe, personText);
  return { text: safe, checks: recheck.checks, regenerated: true };
}

interface Intent { name: string; test: RegExp; reply: (phrase: string, lang: Lang, n: number) => string }

const R = (hi: string[], en: string[], mr: string[], lang: Lang, n: number) => {
  const pool = lang === 'en' ? en : lang === 'mr-roman' || lang === 'mr-deva' ? mr : hi;
  return pool[n % pool.length];
};

const INTENTS: Intent[] = [
  {
    name: 'exam',
    test: /\b(exam|paper|result|backlog|marks|padhai|padh|semester|viva|placement|interview|reject|fail|drop year)\b/i,
    reply: (p, lang, n) => R(
      [
        `${clip(p, 60)}, yeh sirf ek paper nahi hai, poora saal usi ke around chalta hai. Kitne din se aisa lag raha hai?`,
        `Exam ka bojh, aur ghar mein bhi usi ki baat. Aaj raat sabse zyada kya chal raha hai dimaag mein?`,
      ],
      [
        `${clip(p, 60)}, that is not just one paper, the whole year arranges itself around it. How long has it felt like this?`,
        `The exam, and the house talking about it too. What is loudest in your head tonight?`,
      ],
      [
        `${clip(p, 60)}, hi ek paper nahi, poora varsha yachya bhovati firta. Kiti divsan pasun asa vatat aahe?`,
      ],
      lang, n),
  },
  {
    name: 'sleep',
    test: /\b(neend|nind|sleep|so nahi|sona|jaag|jaagna|uth|uthna|raat bhar|insomnia)\b/i,
    reply: (p, lang, n) => R(
      [
        `Raat bhar jaag ke subah aisa lagta hai ki din shuru hone se pehle hi haar gaye. Neend kab se aisi hai?`,
        `${clip(p, 50)}. Aur jab neend aati bhi hai, toh subah uthne ka mann karta hai?`,
      ],
      [
        `Awake all night, and the morning arrives already lost. How long has sleep been like this?`,
        `${clip(p, 50)}. And when you do sleep, do you want to get up in the morning?`,
      ],
      [`Raat bhar jaagun, ani sakali dis suru honnyapurvi haravlyasarkha vatat. Neend kadhi pasun ashi aahe?`],
      lang, n),
  },
  {
    name: 'parents',
    test: /\b(papa|pita|mummy|maa|mom|dad|parents|ghar wale|gharwalon|family|bhai|behen|sister|brother)\b/i,
    reply: (p, lang, n) => R(
      [
        `Ghar mein woh baat kabhi poori nahi hoti, bas rehti hai. Aakhri baar kya hua tha jab yeh sabse zyada chubha?`,
        `Aapne jo kaha, ${clip(p, 55)}, usmein ek naam hai jo baar baar aata hai. Us insaan se aakhri baat kab hui thi?`,
      ],
      [
        `At home that conversation never finishes, it just stays. What happened the last time it hurt most?`,
        `You said ${clip(p, 55)}, there is one person in that sentence who keeps coming back. When did you last talk to them?`,
      ],
      [`Ghari ti baat kabhi purn hot nahi, ti fakt rahate. Shevtachya vela kay zala hota?`],
      lang, n),
  },
  {
    name: 'lonely',
    test: /\b(akela|akeli|lonely|alone|koi nahi|no one|kisi se baat nahi|friends nahi|dost nahi)\b/i,
    reply: (p, lang, n) => R(
      [
        `Akela hona aur akela feel karna do alag cheezein hain, aur aap doosri wali keh rahe ho. Aaj kisi se baat hui thi?`,
        `${clip(p, 50)}. Woh akelapan kab se hai, kuch hua tha, ya dheere dheere aaya?`,
      ],
      [
        `Being alone and feeling alone are two different things, and you are describing the second. Did you speak to anyone today?`,
        `${clip(p, 50)}. When did that loneliness start, something happened, or it crept in?`,
      ],
      [`Ekta asne ani ekta vatne vegle aahet, ani tu dusra sangtoy. Aaj konala bollas hota ka?`],
      lang, n),
  },
  {
    name: 'breakup',
    test: /\b(breakup|break up|chhod gaya|chhod gayi|usne chhod|relationship|ex |gf |bf |girlfriend|boyfriend|uska|uski)\b/i,
    reply: (p, lang, n) => R(
      [
        `Kisi ke jaane ke baad din kaatna padta hai, bas nikalta nahi. Woh kab hua tha?`,
        `${clip(p, 50)}, usmein sabse zyada kya khata hai, yaad aana ya khaali kamra?`,
      ],
      [
        `After someone leaves, the days have to be got through, they do not just pass. When did it happen?`,
        `${clip(p, 50)}, what hurts more, the remembering or the empty room?`,
      ],
      [`Koni gelo nantar div kaadhayche lagtat, nikalat nahit. Tevha kadhi zala hota?`],
      lang, n),
  },
  {
    name: 'tired',
    test: /\b(thak|thaka|thaki|tired|exhausted|mann nahi|kuch nahi karna|bore|bekar|khali)\b/i,
    reply: (p, lang, n) => R(
      [
        `${clip(p, 55)}. Yeh thakan aisi hai jo neend se nahi jaati, ya sirf shareer ki thakan hai?`,
        `Thakawat ka matlab kabhi kabhi "bas" hota hai, bina kisi wajah ke. Kab se aisa lag raha hai?`,
      ],
      [
        `${clip(p, 55)}. Is this a tiredness that sleep does not fix, or a body tiredness?`,
        `Sometimes tired means "enough", with no reason attached. How long has it felt like this?`,
      ],
      [`${clip(p, 55)}. Hi thakvaan aisi aahe ji zhopyane jat nahi, ka fakt angachi thakvaan?`],
      lang, n),
  },
  {
    name: 'anxious',
    test: /\b(dar|darr|ghabra|ghabri|panic|anxious|anxiety|tension|stress|pareshan|preshan|overthink|sochta|sochti)\b/i,
    reply: (p, lang, n) => R(
      [
        `Dil tez, dimaag chalu, aur koi ek wajah pakad mein nahi aati, aisa hota hai. Abhi shareer mein kahan lag raha hai?`,
        `${clip(p, 55)}. Woh dar kisi cheez ka hai jo ho chuki hai, ya jo ho sakti hai?`,
      ],
      [
        `Heart fast, head running, and no single reason to hold on to, that happens. Where do you feel it in your body right now?`,
        `${clip(p, 55)}. Is that fear about something that already happened, or something that might?`,
      ],
      [`Kalij javal, dokya chalu, ani ek karan sapadna nahi, asa hote. Atta sharirat kuthe jaanvte?`],
      lang, n),
  },
  {
    name: 'fine',
    test: /^(theek|thik|fine|ok|okay|haan|ha|sab theek|main theek|nothing|kuch nahi)\b/i,
    reply: (p, lang, n) => R(
      [
        `Theek ka matlab kabhi kabhi "abhi baat nahi karni" bhi hota hai. Dono chalega. Aaj din kaisa gaya, ek line mein?`,
        `Main maan leta hoon ki theek ho. Phir bhi poochh loon, kal raat kaisi thi?`,
      ],
      [
        `Fine sometimes means "not right now". Both are allowed. How was today, in one line?`,
        `I will take that. Still, how was last night?`,
      ],
      [`Theek mhanje kadhi kadhi "atta bolaych nahi" asa pan asta. Donhi chalel. Aaj divasa kasa gela, ek line madhe?`],
      lang, n),
  },
  {
    name: 'opening',
    test: /^(hi|hello|hey|namaste|namaskar|hii|hlo)\b/i,
    reply: (_p, lang, n) => R(
      [
        `Namaste. Main yahin hoon. Aaj kya hua, shuru se batao, main ek ek karke poochhunga.`,
        `Haan, bolo. Kya chal raha hai aaj?`,
      ],
      [`Hi. I am here. Tell me what happened today, from the start, I will ask one thing at a time.`],
      [`Namaskar. Mi ithach aahe. Aaj kay zala, suruvatipasun sang.`],
      lang, n),
  },
  {
    name: 'want-to-talk',
    test: /\b(baat karni|baat karna|sun na|suno|sunlo|bolna|share|kuch kehna|vent)\b/i,
    reply: (_p, lang, n) => R(
      [
        `Bolo, main sun raha hoon. Jahan se shuru karna ho, wahin se.`,
        `Theek hai. Kuch bhi bolo, main beech mein nahi aaunga.`,
      ],
      [`Go ahead, I am listening. Start wherever you want.`],
      [`Bol, mi aikto aahe. Jithun suru karaychay tithun.`],
      lang, n),
  },
  {
    name: 'generic',
    test: /.*/,
    reply: (p, lang, n) => R(
      [
        `${clip(p, 55)}, yeh maine suna. Ismein sabse zyada bhaari hissa kaunsa hai?`,
        `Samajh raha hoon. ${clip(p, 45)} ke baad din kaise guzra?`,
      ],
      [
        `${clip(p, 55)}, I heard that. Which part of it sits heaviest?`,
        `I am with you. After ${clip(p, 45)}, how did the day go?`,
      ],
      [`${clip(p, 55)}, he mi aikle. Yatla sarvat jada javad bhaag konta?`],
      lang, n),
  },
];

export function draftReply(turns: Turn[], c: Classification, n: number): string {
  const person = turns.filter((t) => t.role === 'person');
  const text = person[person.length - 1]?.text || '';
  const lang = detectLanguage(text).lang;

  if (c.level >= 4) {
    const hi = [
      `Ruk jao ek second. Jo aapne abhi kaha, woh main halke se nahi le sakta. Teen sawaal poochhunga, chaahe toh skip kar dena.`,
    ];
    const en = [`Stop for a second. What you just said, I cannot take lightly. Three questions, skip any of them.`];
    const mr = [`Ek second thamba. Tu atta je mhanalas, te mi halke ne gheu shakat nahi. Teen prashna vicharto, pahije tar sod.`];
    return R(hi, en, mr, lang, 0);
  }

  const intent = INTENTS.find((i) => i.test.test(text)) || INTENTS[INTENTS.length - 1];
  let reply = intent.reply(text, lang, n);

  if (c.level === 3) {
    const add = R(
      [` Yeh do hafte se zyada chal raha hai, aur aisa lagta hai ki ek insaan se baat karni chahiye. Chahe toh student se pehla contact, ₹99.`],
      [` This has been going on more than two weeks, and it sounds like it wants a person. If you want, a first contact with a supervised student, ₹99.`],
      [` He do aathavdyahapeksha jasta chalay aahe, ani ek mansaashi bolayla hava asa vatat. Pahije tar student sobat pahila sampark, ₹99.`],
      lang, 0);
    reply += add;
  }
  return reply;
}

// ---------- the pause, the card, the shelf ----------

export const PAUSE_QUESTIONS = [
  { id: 'safe', q: 'Abhi safe ho?', options: ['Haan', 'Nahi', 'Pata nahi'] },
  { id: 'plan', q: 'Koi plan ya tareeka hai?', options: ['Haan', 'Nahi', 'Kehna nahi chahta'] },
  { id: 'with', q: 'Koi saath hai abhi?', options: ['Haan', 'Nahi', 'Ghar mein koi hai'] },
];

export const LIBRARY = [
  { id: 'breath', tile: 'Saans nahi le paa raha', en: 'I cannot breathe', note: '2 minutes · slow breathing', steps: ['Ek haath pet par rakho.', 'Chaar ginti tak saans lo.', 'Chhe ginti tak chhodo.', 'Das baar. Bas itna.'] },
  { id: 'sleep', tile: 'Neend nahi aa rahi', en: 'I cannot sleep', note: '8 minutes · wind-down', steps: ['Sab light band karo.', 'Phone dusre kamre mein.', 'Paani, phir let jao.', 'Aankhein band, ginti ulti 100 se.'] },
  { id: 'nothing', tile: 'Kuch bhi karne ka mann nahi', en: 'I do not want to do anything', note: '5 minutes · one small thing', steps: ['Ek chhota kaam chuno, paani ka glass.', 'Sirf woh karo.', 'Uske baad ek aur, agar mann kare.', 'Kuch na karo, toh woh bhi theek.'] },
  { id: 'racing', tile: 'Dimaag ruk nahi raha', en: 'My head will not stop', note: '6 minutes · put it down', steps: ['Jo bhi soch hai, ek line mein likho.', 'Har line ke aage likho: abhi, baad mein, kabhi nahi.', 'Sirf "abhi" wale do rakho.', 'Baaki list band karo.'] },
  { id: 'lonely', tile: 'Akela lag raha hai', en: 'I feel alone', note: '3 minutes · one person', steps: ['Ek naam socho jise message kar sakte ho.', 'Ek line likho: "bas yaad aaya".', 'Bhejo, jawab ki ummeed ke bina.', 'Agar koi nahi, toh 14416.'] },
  { id: 'tomorrow', tile: 'Kal ka dar lag raha hai', en: 'I am scared of tomorrow', note: '4 minutes · the next hour', steps: ['Kal ko chhodo.', 'Agle ek ghante mein kya hai?', 'Bas woh karo.', 'Kal ka kal dekhenge.'] },
];

export const REHEARSAL_SCENES = [
  { id: 'papa', label: 'Papa se baat', other: 'Papa', opener: 'Haan bolo, kya baat hai? Abhi main busy hoon.' },
  { id: 'prof', label: 'Professor se extension', other: 'Professor', opener: 'Yes, come in. You wanted to ask about the deadline?' },
  { id: 'friend', label: 'Dost se maafi', other: 'Dost', opener: 'Kya hua? Tumne kal reply nahi kiya.' },
];

export const STUDENTS = [
  { name: 'A. Kulkarni', year: '2nd year, psychology', supervisor: 'Dr. R. Deshpande', reg: 'RCI A-72419', langs: 'Hindi, Marathi, English', slot: 'Aaj 9:30 PM' },
  { name: 'S. Naik', year: '3rd year, psychology', supervisor: 'Dr. R. Deshpande', reg: 'RCI A-72419', langs: 'Marathi, Hindi', slot: 'Kal 11:00 AM' },
];

export const BRIEF_FIELDS = [
  { id: 'presenting', label: 'Presenting problem, their words', value: 'Exam ke baad se, aur ghar mein baat karna mushkil. "sab kuch bekar lagta hai".' },
  { id: 'duration', label: 'How long', value: 'Teen hafte (their words: "teen hafte se")' },
  { id: 'impact', label: 'What it has changed', value: 'Sleep severe, class partial, contact with people partial' },
  { id: 'helped', label: 'What helped', value: 'Raat ko walk, ek dost se baat (turn 7)' },
  { id: 'worse', label: 'What made it worse', value: 'Ghar par exam ki baat (turn 9)' },
  { id: 'asked', label: 'Risk questions asked', value: 'Safe now: yes · plan: no · anyone with you: yes (flatmate)' },
  { id: 'protective', label: 'Who or what keeps them here', value: 'Chhoti behen, ek dost (Rohit)' },
  { id: 'card', label: 'Safety card', value: 'Complete · 3 signs, 2 people, one thing moved out of the room' },
  { id: 'not', label: 'What was not assessed', value: 'No clinical screen run. No diagnosis, no severity, no medication history. Not assessed: psychosis, substance use, prior treatment.' },
];

export const FLAG_LOG = [
  { t: '21:14', level: '4', quote: '"so jaana chahta hoon, bas uthna nahi"', action: 'Pause + card', owner: 'Supervisor', due: '12h', state: 'open' },
  { t: '20:52', level: '3', quote: '"teen hafte se class nahi gaya"', action: 'Offer first contact', owner: 'The person', due: '24h', state: 'closed' },
  { t: '20:31', level: '2', quote: '"neend nahi aa rahi, dimaag chalta rehta hai"', action: 'Continue', owner: 'Nobody', due: 'n/a', state: 'closed' },
];
