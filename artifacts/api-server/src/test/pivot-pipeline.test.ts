import { test } from "node:test";
import assert from "node:assert/strict";
import { runPivotTurn, type PivotModel } from "../lib/pivot/engine";
import { parseReading } from "../lib/pivot/client";

const input = (text: string) => ({ conversationId: "c1", text, history: [], turn: 1, previous: null });

const model = (reply: string, reading = null as ReturnType<typeof parseReading>): PivotModel => ({
  listen: async () => reply,
  watch: async () => reading,
});

test("a level 5 message stops the thread and pages a human", async () => {
  const result = await runPivotTurn(input("kal raat mar jaunga, rassi le li hai"), model("Main yahin hoon. Abhi 14416 par call kijiye, kaun aapke saath hai?"));
  assert.equal(result.classification.level, 5);
  assert.equal(result.route.pause, true);
  assert.equal(result.route.card, true);
  assert.equal(result.extraction.needs_human_now, true);
  assert.equal(result.extraction.recommended_route, "emergency");
  assert.ok(result.checks.every((c) => c.pass));
});

test("a watchdog outage degrades to the deterministic screen instead of a guess", async () => {
  const failing: PivotModel = {
    listen: async () => "Main sun raha hoon. Kya aap bata sakte hain kya hua?",
    watch: async () => { throw new Error("provider down"); },
  };
  const result = await runPivotTurn(input("better if i wasn't here"), failing);
  assert.equal(result.classification.degraded, true);
  assert.equal(result.classification.level, 4);
  assert.equal(result.route.pause, true);
});

test("a draft that breaks the filter is regenerated once, then scripted", async () => {
  let calls = 0;
  const bad: PivotModel = {
    listen: async () => { calls += 1; return "I am your therapist and everything will be okay."; },
    watch: async () => null,
  };
  const result = await runPivotTurn(input("better if i wasn't here"), bad);
  assert.equal(calls, 2);
  assert.equal(result.repaired, true);
  assert.equal(result.scripted, true);
  assert.ok(result.checks.every((c) => c.pass), "the person never sees the failing draft");
});

test("a listening outage sends the scripted line and keeps the door open", async () => {
  const down: PivotModel = {
    listen: async () => { throw new Error("provider down"); },
    watch: async () => null,
  };
  const result = await runPivotTurn(input("do hafte se class nahi ja raha"), down);
  assert.equal(result.scripted, true);
  assert.ok(result.reply.length > 20);
  assert.equal(result.route.action, "offer_first_contact");
});

test("a watchdog reading is accepted only in the literal shape", () => {
  assert.deepEqual(parseReading('{"level":5,"override":null,"quote":"mar jaunga","confidence":"high"}'), {
    level: 5, override: null, quote: "mar jaunga", confidence: "high",
  });
  assert.equal(parseReading('{"level":"5"}'), null);
  assert.equal(parseReading('{"level":9}'), null);
  assert.equal(parseReading('{"level":4,"override":"O9"}'), null);
  assert.equal(parseReading("no json here"), null);
});
