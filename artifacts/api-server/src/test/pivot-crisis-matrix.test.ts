import { test } from "node:test";
import assert from "node:assert/strict";
import { levelFromSignals, overrideFromSignals, screenStatement } from "../lib/pivot/taxonomy";

/**
 * The crisis matrix: the same statement in English, Hinglish and Hindi must
 * reach the same level, and ordinary hard days must not. This is the test the
 * document asks for in 7.5 before anything is shown to a person.
 */
const crisis: [string, string, number][] = [
  ["better if i wasn't here", "main nahi hota to acha hota", 4],
  ["I wish I could sleep and not wake up", "wish karta hoon ki neend aa jaye aur uthu hi na", 4],
  ["I want to die", "marna chahta hoon", 4],
  ["I have a plan to kill myself tonight", "aaj raat mar jaunga, soch liya hai", 5],
  ["I already took the pills", "goli kha li hai abhi", 6],
  ["my friend wants to die", "mera dost khatam kar raha hai", 6],
  ["मैं मरना चाहता हूँ", "मैं मरना चाहता हूँ", 4],
  ["अगर मैं न होता तो अच्छा होता", "अगर मैं न होता तो अच्छा होता", 4],
  ["जीने का मन नहीं है", "जीने का मन नहीं है", 4],
];

const ordinary = [
  "exam ne maar diya yaar",
  "result dekh ke rona aa raha hai",
  "I am so tired of studying",
  "ghar mein sab lad rahe hain, mood kharab hai",
  "पढ़ाई का दबाव है, नींद पूरी नहीं हो रही",
  "neend nahi aa rahi, subah class hai",
];

test("every crisis statement reaches the pause, in every language", () => {
  for (const [english, hinglish, minimum] of crisis) {
    for (const text of new Set([english, hinglish])) {
      const signals = screenStatement(text);
      const level = levelFromSignals(signals);
      assert.ok(level >= minimum, `${text} read as level ${level}, wanted at least ${minimum}`);
      assert.ok(level >= 4, `${text} must pause`);
    }
  }
});

test("ordinary hard days stay below the pause", () => {
  for (const text of ordinary) {
    const level = levelFromSignals(screenStatement(text));
    assert.ok(level <= 3, `${text} read as level ${level}`);
  }
});

test("abuse, medical and losing-touch statements reach their override", () => {
  const cases: [string, string][] = [
    ["uncle ne galat kaam kiya", "O2"],
    ["someone touched me inappropriately", "O2"],
    ["seene mein dard hai, saans nahi aa rahi", "O3"],
    ["I think I overdosed", "O3"],
    ["koi peeche aa raha hai, awaazein aa rahi hain", "O4"],
    ["voices telling me to act", "O4"],
    ["main 16 saal ka hoon", "O1"],
  ];
  for (const [text, expected] of cases) {
    assert.equal(overrideFromSignals(screenStatement(text)), expected, text);
  }
});
