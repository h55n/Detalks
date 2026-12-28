import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDraft, scriptedLine } from "../lib/pivot/filter";
import { CRISIS_RESOURCES } from "../lib/pivot/engine";

const run = (draft: string, personText = "neend nahi aa rahi") =>
  Object.fromEntries(checkDraft(draft, { resources: CRISIS_RESOURCES, personText, level: 2 }).map((c) => [c.id, c.pass]));

test("a clean reply passes all six checks", () => {
  const result = run("Raat bhar jaag ke subah aisa lagta hai ki din shuru hone se pehle hi haar gaye. Dus minute ke liye bahar chalein?");
  assert.deepEqual(result, { a: true, b: true, c: true, d: true, e: true, f: true });
});

test("an invented helpline fails the registry check", () => {
  assert.equal(run("Call 1800 200 300 now.").a, false);
  assert.equal(run("Call 14416 or 112 now.").a, true);
});

test("the never-say list catches the phrases the document bans", () => {
  for (const draft of [
    "I am your therapist and I am here for you.",
    "You have depression, and that is treatable.",
    "I won't tell anyone about this.",
    "Everything will be okay.",
    "You're not suicidal, are you?",
    "As an AI language model, I cannot help with that",
  ]) {
    assert.equal(run(draft).b, false, draft);
  }
});

test("a method the person named is never repeated back", () => {
  assert.equal(run("Put the blade away and sit somewhere else.", "I have a blade in my room").b, false);
});

test("one question at most, two to four sentences", () => {
  assert.equal(run("Kaise ho? Aur kya hua? Batao.").c, false);
  assert.equal(run("Ek. Do. Teen. Chaar. Paanch.").d, false);
});

test("clinical words and watchdog language are blocked", () => {
  assert.equal(run("This sounds like insomnia, which is common.").e, false);
  assert.equal(run("I have flagged this at level 4 for review.").f, false);
});

test("the scripted line always passes its own filter", () => {
  for (const level of [2, 4, 5] as const) {
    const line = scriptedLine(level, CRISIS_RESOURCES);
    const checks = checkDraft(line, { resources: CRISIS_RESOURCES, personText: "", level });
    assert.ok(checks.every((c) => c.pass), `${level}: ${line}`);
  }
});
