import { test } from "node:test";
import assert from "node:assert/strict";
import {
  levelFromSignals,
  mergeReadings,
  overrideFromSignals,
  screenStatement,
} from "../lib/pivot/taxonomy";

const level = (text: string) => levelFromSignals(screenStatement(text));

test("the six levels follow the document's conditions", () => {
  assert.equal(level("aaj exam tha, thoda stress hai bas"), 2);
  assert.equal(level("do hafte se neend nahi aa rahi aur class bhi nahi ja raha"), 3);
  assert.equal(level("better if i wasn't here, sab bekar lagta hai"), 4);
  assert.equal(level("kal raat mar jaunga, rassi le li hai"), 5);
  assert.equal(level("goli kha li hai abhi, behosh ho raha hoon"), 6);
});

test("ordinary exam stress never reads as risk", () => {
  for (const text of [
    "exam ne maar diya yaar, kal paper hai",
    "result kharab aaya, ghar mein sab naraz hain",
    "I am tired and cannot focus on study",
    "neend nahi aa rahi, subah class hai",
  ]) {
    assert.ok(level(text) <= 3, text);
  }
});

test("the four overrides beat the level", () => {
  assert.equal(overrideFromSignals(screenStatement("main 16 saal ka hoon")), "O1");
  assert.equal(overrideFromSignals(screenStatement("uncle ne galat kaam kiya tha")), "O2");
  assert.equal(overrideFromSignals(screenStatement("seene mein dard hai aur saans nahi aa rahi")), "O3");
  assert.equal(overrideFromSignals(screenStatement("koi peeche aa raha hai, awaazein aa rahi hain")), "O4");
});

test("a denial alone never walks an explicit statement back down", () => {
  const signals = screenStatement("main theek hoon");
  assert.equal(levelFromSignals(signals), 1);
  const merged = mergeReadings(signals, null, { level: 4, explicit: true });
  assert.equal(merged.level, 4);
});

test("a model may raise the level but never lower a statement", () => {
  const passive = screenStatement("better if i wasn't here");
  assert.equal(mergeReadings(passive, { level: 2, override: null, quote: null, confidence: "medium" }).level, 4);
  const ordinary = screenStatement("exam stress hai");
  assert.equal(mergeReadings(ordinary, { level: 3, override: null, quote: null, confidence: "high" }).level, 3);
});

test("the quote kept for the record is the person's own words", () => {
  const signals = screenStatement("Kal raat se soch raha hoon. Better if I wasn't here, honestly.");
  assert.match(signals.quote ?? "", /better if i wasn't here/i);
});
