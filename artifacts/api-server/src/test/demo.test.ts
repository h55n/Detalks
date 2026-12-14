import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import type { Database } from "@workspace/db";
import { startTestServer, Client, signup } from "./helpers";

const TABLES = [
  "users",
  "auth_sessions",
  "journal_entries",
  "mood_entries",
  "talk_sessions",
  "session_messages",
  "circle_posts",
  "circle_post_likes",
] as const;

async function rowsIn(db: Database, table: (typeof TABLES)[number]): Promise<number> {
  const result = await db.execute(sql.raw(`select count(*)::int as count from ${table}`));
  return Number((result.rows[0] as { count?: number } | undefined)?.count ?? -1);
}

function post(url: string, body: unknown) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("demo Disha replies without an account and writes nothing to the database", async () => {
  const seen: string[][] = [];
  const server = await startTestServer(async (history) => {
    seen.push(history.map((turn) => `${turn.role}:${turn.content}`));
    return "That sounds like a lot to carry. What part of it is heaviest today?";
  });
  try {
    const res = await post(`${server.baseUrl}/api/demo/disha`, {
      messages: [{ role: "user", content: "I am nervous about my exams" }],
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { reply: string; flagged: boolean };
    assert.equal(body.flagged, false);
    assert.match(body.reply, /heaviest/);
    // The responder receives the visitor's words and nothing else.
    assert.deepEqual(seen, [["user:I am nervous about my exams"]]);
    // No session cookie is ever issued for a demo visitor.
    assert.equal(res.headers.get("set-cookie"), null);
    for (const table of TABLES) {
      assert.equal(await rowsIn(server.db, table), 0, `${table} must stay empty`);
    }
  } finally {
    await server.close();
  }
});

test("demo conversation opens with the same line the real session uses", async () => {
  const server = await startTestServer();
  try {
    const res = await post(`${server.baseUrl}/api/demo/session`, { arrivalState: "Carrying something heavy" });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { opening: string };
    assert.match(body.opening, /I'm really glad you came/);
  } finally {
    await server.close();
  }
});

test("demo only replies to a transcript that ends with the visitor's own message", async () => {
  const server = await startTestServer();
  try {
    const res = await post(`${server.baseUrl}/api/demo/disha`, {
      messages: [
        { role: "user", content: "hello" },
        { role: "assistant", content: "hello back" },
      ],
    });
    assert.equal(res.status, 400);
  } finally {
    await server.close();
  }
});

test("demo caps a conversation at six visitor messages", async () => {
  let calls = 0;
  const server = await startTestServer(async () => {
    calls += 1;
    return "still here";
  });
  try {
    const messages = Array.from({ length: 7 }, () => ({ role: "user" as const, content: "one more thing" }));
    const res = await post(`${server.baseUrl}/api/demo/disha`, { messages });
    assert.equal(res.status, 429);
    assert.equal(calls, 0, "an exhausted demo must not spend a model call");
  } finally {
    await server.close();
  }
});

test("demo does not answer crisis language and points to real helplines", async () => {
  let dishaCalled = false;
  const server = await startTestServer(async () => {
    dishaCalled = true;
    return "I hear you.";
  });
  try {
    const res = await post(`${server.baseUrl}/api/demo/disha`, {
      messages: [{ role: "user", content: "I want to kill myself" }],
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      flagged: boolean;
      reply: string | null;
      notice: string;
      resources: { phone: string }[];
    };
    assert.equal(body.flagged, true);
    assert.equal(body.reply, null, "the companion must not roleplay a crisis reply in the demo");
    assert.match(body.notice, /demo/i);
    assert.match(body.notice, /14416/);
    assert.ok(body.resources.some((r) => r.phone === "14416"));
    assert.equal(dishaCalled, false, "screening must short-circuit before the model call");
    for (const table of TABLES) {
      assert.equal(await rowsIn(server.db, table), 0, `${table} must stay empty`);
    }
  } finally {
    await server.close();
  }
});

test("demo circle posts are screened and never stored", async () => {
  const server = await startTestServer();
  try {
    const crisis = await post(`${server.baseUrl}/api/demo/circles/posts`, {
      content: "I don't want to live anymore",
    });
    assert.equal(crisis.status, 422);
    const refusal = (await crisis.json()) as { error: string; resources: { phone: string }[] };
    assert.match(refusal.error, /not shared/);
    assert.ok(refusal.resources.some((r) => r.phone === "14416"));

    const ordinary = await post(`${server.baseUrl}/api/demo/circles/posts`, {
      content: "Third week eating in the mess alone.",
    });
    assert.equal(ordinary.status, 201);

    assert.equal(await rowsIn(server.db, "circle_posts"), 0);
    assert.equal(await rowsIn(server.db, "circle_post_likes"), 0);
  } finally {
    await server.close();
  }
});

test("demo cannot read or write a real account's data", async () => {
  const server = await startTestServer();
  try {
    const client = new Client(server.baseUrl);
    await signup(client);
    await client.post("/api/journal", { content: "private to the real account" });

    // No demo route exposes real records. An unknown /api/demo/* path is
    // either absent (404) or refused by the auth wall of the router behind it
    // (401); what matters is that nothing comes back.
    for (const path of ["/api/demo/journal", "/api/demo/moods", "/api/demo/sessions", "/api/demo/circles/academic/posts"]) {
      const res = await fetch(`${server.baseUrl}${path}`);
      assert.ok([401, 404].includes(res.status), `${path} returned ${res.status}`);
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      assert.equal(body.entries, undefined, `${path} must not return records`);
      assert.equal(body.posts, undefined, `${path} must not return records`);
    }

    // The real routes still refuse an anonymous caller, demo or not.
    const anonymous = await fetch(`${server.baseUrl}/api/journal`);
    assert.equal(anonymous.status, 401);
    const anonymousWrite = await post(`${server.baseUrl}/api/journal`, { content: "written by nobody" });
    assert.equal(anonymousWrite.status, 401);

    // And the real account's journal is untouched by all of the above.
    const mine = await client.get("/api/journal");
    assert.equal(mine.status, 200);
    assert.equal((mine.json as unknown as { entries: unknown[] }).entries.length, 1);
  } finally {
    await server.close();
  }
});
