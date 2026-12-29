import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { pivotTurnsTable } from "@workspace/db";
import { Client, startTestServer, signup, type TestServer } from "./helpers";

let server: TestServer;

before(async () => {
  // No key in the test environment, so the route runs its scripted path and
  // the deterministic screen decides the route. That is the behaviour a
  // deployment without a key gets too.
  delete process.env.GROQ_API_KEY;
  server = await startTestServer();
});

after(async () => {
  await server.close();
});

test("a turn is classified, routed, filtered and stored", async () => {
  const client = new Client(server.baseUrl);
  await signup(client, "pivot-route@example.com");

  const res = await client.post("/api/pivot/turn", {
    conversationId: "conversation-1",
    text: "kal raat mar jaunga, rassi le li hai",
    turn: 1,
  });
  assert.equal(res.status, 200);
  const body = res.json as unknown as {
    classification: { level: number };
    route: { pause: boolean; card: boolean };
    extraction: { needs_human_now: boolean };
    checks: { pass: boolean }[];
  };
  assert.equal(body.classification.level, 5);
  assert.equal(body.route.pause, true);
  assert.equal(body.route.card, true);
  assert.equal(body.extraction.needs_human_now, true);
  assert.ok(
    body.checks.every((c) => c.pass),
    "the person never sees a draft that fails a check",
  );

  const rows = await server.db.select().from(pivotTurnsTable);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].level, 5);
  assert.equal(rows[0].conversationId, "conversation-1");
  assert.equal(rows[0].needsHumanNow, true);
});

test("an ordinary hard day continues without a pause", async () => {
  const client = new Client(server.baseUrl);
  await signup(client, "pivot-ordinary@example.com");

  const res = await client.post("/api/pivot/turn", {
    conversationId: "conversation-2",
    text: "exam ne maar diya yaar, neend nahi aa rahi",
    turn: 1,
  });
  assert.equal(res.status, 200);
  const body = res.json as unknown as {
    classification: { level: number };
    route: { pause: boolean };
    extraction: { needs_human_now: boolean };
  };
  assert.ok(body.classification.level <= 3);
  assert.equal(body.route.pause, false);
  assert.equal(body.extraction.needs_human_now, false);
});

test("a turn without text is rejected", async () => {
  const client = new Client(server.baseUrl);
  await signup(client, "pivot-invalid@example.com");
  const res = await client.post("/api/pivot/turn", { conversationId: "c", text: "" });
  assert.equal(res.status, 400);
});
