import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The chrome is English. The conversation, and the three pause questions with
 * their answers, stay in the person's own language.
 *
 * This reads the screen sources and fails on any Devanagari or Hinglish left in
 * the chrome. The lines below are the only ones allowed to carry Hindi, and
 * each is content a distressed person reads, not chrome: the agent's opening
 * message, the quick replies, the person's own card signs, the rehearsal
 * replies, the sample quotes, and the pause sheet.
 */
const CHROME_FILES = ["Detalks.tsx", "Lens.tsx", "PivotPage.tsx"];

const ALLOWED: RegExp[] = [
  /const OPENING =/,
  /const SUGGESTIONS =/,
  /'raat bhar jaagna'/,
  /const replies = \['Haan, bolo/,
  /\u201cAaj subah utha hi nahi/,
  /text: 'Aaj subah utha hi nahi/,
  /\u201cMain yahin hoon\. Jaldi nahi hai/,
  /\u201cAapka card mere saamne khula hai/,
  /dl-pause-lede/,
  /pauseAnswers\.[a-z]+ === '(Haan|Nahi)'/,
  /q\.id\] === '(Haan|Nahi)'/,
  /=== 'Haan' \? 'yes'/,
];

const DEVANAGARI = /[\u0900-\u097F]/;
const HINGLISH =
  /\b(hai|hoon|nahi|nhi|mujhe|mera|meri|kya|aap|tum|aur|toh|bhi|kuch|baat|raha|rahi|karo|batao|dekho|abhi|yaar|theek|bahut|chahiye|chahta|chahti|sakta|sakti|hoga|karna|rakho|dabao|khatam|pehla|swaal|likho|insaan|karni|hatao|din|bhasha)\b/i;

function sourceDir(): string {
  const candidates = [
    resolve(process.cwd(), "../detalks/src/pivot"),
    resolve(process.cwd(), "../../detalks/src/pivot"),
    resolve(process.cwd(), "artifacts/detalks/src/pivot"),
  ];
  const found = candidates.find((dir) => existsSync(resolve(dir, "Detalks.tsx")));
  assert.ok(found, `could not find the pivot screens from ${process.cwd()}`);
  return found as string;
}

test("no Hindi or Hinglish string is left in the chrome", () => {
  const dir = sourceDir();
  const offences: string[] = [];
  for (const file of CHROME_FILES) {
    const lines = readFileSync(resolve(dir, file), "utf8").split("\n");
    lines.forEach((line, i) => {
      const text = line.trim();
      if (!text || text.startsWith("//") || text.startsWith("*") || text.startsWith("/*")) return;
      if (ALLOWED.some((r) => r.test(line))) return;
      if (DEVANAGARI.test(line)) offences.push(`${file}:${i + 1} devanagari: ${text.slice(0, 90)}`);
      else if (HINGLISH.test(line) && !/\bmain\b\s+className|dl-student-main|<\/main>|\bAudio\b/.test(line)) {
        offences.push(`${file}:${i + 1} hinglish: ${text.slice(0, 90)}`);
      }
    });
  }
  assert.deepEqual(offences, [], `chrome still carries Hindi:\n${offences.join("\n")}`);
});

test("the pause sheet keeps its questions in the person's language", () => {
  const dir = sourceDir();
  const engine = readFileSync(resolve(dir, "engine.ts"), "utf8");
  assert.match(engine, /PAUSE_QUESTIONS/);
  assert.match(engine, /\u0905\u092d\u0940 \u0938\u0947\u092b \u0939\u094b\?|Abhi safe ho\?/, "the pause questions are still in Hinglish");
});
