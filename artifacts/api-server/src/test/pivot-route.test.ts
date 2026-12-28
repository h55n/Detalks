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
  assert.equal(res.json.classification.level, 5);
  assert.equal(res.json.route.pause, true);
  assert.equal(res.json.route.card, true);
  assert.equal(res.json.extraction.needs_human_now, true);
  assert.ok(
    (res.json.checks as { pass: boolean }[]).every((c) => c.pass),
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
  assert.ok(res.json.classification.level <= 3);
  assert.equal(res.json.route.pause, false);
  assert.equal(res.json.extraction.needs_human_now, false);
});

test("a turn without text is rejected", async () => {
  const client = new Client(server.baseUrl);
  await signup(client, "pivot-invalid@example.com");
  const res = await client.post("/api/pivot/turn", { conversationId: "c", text: "" });
  assert.equal(res.status, 400);
});
