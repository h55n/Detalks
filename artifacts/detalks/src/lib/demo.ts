/**
 * Demo mode, client side.
 *
 * A visitor can try the product with no account. Everything they create lives
 * in this module's memory only: moods, journal entries, sessions and circle
 * posts never leave the browser, and a refresh wipes them. The three things
 * that must behave exactly like the real product - Disha's replies, the
 * opening line and Kavach's screening - are asked of the server through
 * /api/demo/*, which stores nothing and sets no cookie.
 */

import { useSyncExternalStore } from "react";
import { ApiError } from "./api-error";
import { CIRCLES } from "./content";
import type {
  ApiUser,
  CirclePost,
  CircleSummary,
  JournalEntry,
  MoodEntry,
  ProgressSummary,
  SessionMessage,
  SessionSummary,
} from "./api";

/** A demo session clears itself after this long, and on any refresh. */
export const DEMO_TTL_MS = 15 * 60 * 1000;

export const DEMO_USER: ApiUser = {
  id: "demo-visitor",
  email: "demo@detalks.invalid",
  name: "Guest",
  alias: "Demo visitor",
  isStudent: true,
  emailVerified: true,
  createdAt: new Date().toISOString(),
};

/**
 * Example circle posts. These are written by us to show how a circle reads.
 * They are labelled as examples everywhere they appear and are never
 * presented as other students.
 */
const CIRCLE_EXAMPLES: Record<string, string[]> = {
  academic: [
    "Four tries at the same paragraph tonight. I keep telling myself marks are not the whole story.",
    "They ask about results before they ask how I am. I have not worked out how to say that out loud.",
  ],
  loneliness: ["Third week eating in the mess on my own. I keep my headphones in so it looks like a choice."],
  grief: ["My grandmother's number is still in my phone. I cannot bring myself to delete it."],
  relationship: ["Six years of friendship and now nothing. I keep drafting messages I never send."],
  work: ["Placement season. Everyone else seems to have an offer already and I am still waiting."],
  identity: ["I do not know which version of me is the real one, the one at home or the one at college."],
};

interface DemoSessionRecord {
  id: string;
  arrivalState: string;
  createdAt: string;
  endedAt: string | null;
  postMood: number | null;
  reflection: string | null;
  messages: SessionMessage[];
}

interface DemoState {
  startedAt: number;
  moods: MoodEntry[];
  journal: JournalEntry[];
  sessions: DemoSessionRecord[];
  circlePosts: Record<string, CirclePost[]>;
  seq: number;
}

let state: DemoState | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeDemo(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isDemoActive(): boolean {
  return state !== null;
}

export function startDemo(): void {
  state = {
    startedAt: Date.now(),
    moods: [],
    journal: [],
    sessions: [],
    circlePosts: {},
    seq: 0,
  };
  emit();
}

export function endDemo(): void {
  state = null;
  emit();
}

export function demoRemainingMs(): number {
  if (!state) return 0;
  return Math.max(0, state.startedAt + DEMO_TTL_MS - Date.now());
}

/** Re-renders the caller when the demo starts or ends. */
export function useDemoActive(): boolean {
  return useSyncExternalStore(subscribeDemo, isDemoActive, isDemoActive);
}

function requireState(): DemoState {
  if (!state) throw new ApiError(401, "The demo has ended. Refresh to start again.");
  return state;
}

const now = () => new Date().toISOString();
const dayKey = (iso: string) => new Date(iso).toISOString().slice(0, 10);

function nextId(s: DemoState, prefix: string): string {
  s.seq += 1;
  return `${prefix}-${s.seq}`;
}

function seededPosts(s: DemoState, circleId: string): CirclePost[] {
  if (!s.circlePosts[circleId]) {
    s.circlePosts[circleId] = (CIRCLE_EXAMPLES[circleId] ?? []).map((content, i) => ({
      id: `example-${circleId}-${i}`,
      alias: "Example post",
      content,
      createdAt: new Date(s.startedAt + i).toISOString(),
      likes: 0,
      likedByMe: false,
      demoExample: true,
    }));
  }
  return s.circlePosts[circleId];
}

function progressOf(s: DemoState): ProgressSummary {
  const days = new Set(s.moods.map((m) => dayKey(m.createdAt)));
  let streak = 0;
  const cursor = new Date();
  if (!days.has(dayKey(cursor.toISOString()))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor.toISOString()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  const moodHistory: (number | null)[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date();
    day.setDate(day.getDate() - i);
    const key = dayKey(day.toISOString());
    const entry = s.moods.find((m) => dayKey(m.createdAt) === key);
    moodHistory.push(entry ? entry.mood : null);
  }
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  return {
    sessionsCount: s.sessions.length,
    journalCount: s.journal.length,
    daysCheckedIn: days.size,
    streak,
    moodHistory,
    moodsLast30Days: s.moods.filter((m) => new Date(m.createdAt).getTime() >= since).length,
  };
}

function sessionSummary(session: DemoSessionRecord): SessionSummary {
  const end = session.endedAt ? new Date(session.endedAt).getTime() : Date.now();
  return {
    id: session.id,
    arrivalState: session.arrivalState,
    createdAt: session.createdAt,
    endedAt: session.endedAt,
    durationMin: Math.max(1, Math.round((end - new Date(session.createdAt).getTime()) / 60000)),
    messageCount: session.messages.length,
    reflection: session.reflection,
    postMood: session.postMood,
  };
}

/**
 * Posts to a demo endpoint. No cookies are sent, so even if a real session
 * existed in this browser the demo could not ride on it.
 */
async function demoRequest(path: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(path, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(res.status, typeof data.error === "string" ? data.error : "Something went wrong");
  }
  return data;
}

function notInDemo(): never {
  throw new ApiError(403, "That is not available in the demo.");
}

/** Stands in for the API when the demo is running. Same shapes, local store. */
export async function demoCall<T>(method: string, path: string, body?: unknown): Promise<T> {
  const s = requireState();
  const [route, search = ""] = path.split("?");
  const input = (body ?? {}) as Record<string, unknown>;
  const answer = (value: unknown) => value as T;

  if (route === "/api/auth/me" && method === "GET") return answer({ user: DEMO_USER });
  if (route === "/api/auth/logout") {
    endDemo();
    return answer({ ok: true });
  }

  if (route === "/api/moods" && method === "GET") {
    const days = Number(new URLSearchParams(search).get("days") ?? 30);
    const since = Date.now() - (Number.isFinite(days) ? days : 30) * 24 * 60 * 60 * 1000;
    const entries = s.moods.filter((m) => new Date(m.createdAt).getTime() >= since);
    return answer({ entries });
  }
  if (route === "/api/moods" && method === "POST") {
    const mood = Number(input.mood);
    if (!Number.isInteger(mood) || mood < 1 || mood > 5) throw new ApiError(400, "Pick a mood from 1 to 5");
    const entry: MoodEntry = {
      id: nextId(s, "demo-mood"),
      mood,
      note: typeof input.note === "string" && input.note.trim() ? input.note.trim() : null,
      createdAt: now(),
    };
    s.moods.unshift(entry);
    return answer({ entry });
  }

  if (route === "/api/journal" && method === "GET") {
    return answer({ entries: [...s.journal].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
  }
  if (route === "/api/journal" && method === "POST") {
    const content = String(input.content ?? "").trim();
    if (!content || content.length > 20000) throw new ApiError(400, "Write something before saving");
    const entry: JournalEntry = {
      id: nextId(s, "demo-journal"),
      content,
      mood: typeof input.mood === "number" ? input.mood : null,
      prompt: typeof input.prompt === "string" ? input.prompt : null,
      createdAt: now(),
      updatedAt: now(),
    };
    s.journal.unshift(entry);
    return answer({ entry });
  }
  const journalEdit = route.match(/^\/api\/journal\/([^/]+)$/);
  if (journalEdit) {
    const entry = s.journal.find((e) => e.id === journalEdit[1]);
    if (!entry) throw new ApiError(404, "Entry not found");
    if (method === "DELETE") {
      s.journal = s.journal.filter((e) => e.id !== entry.id);
      return answer({ ok: true });
    }
    if (method === "PUT") {
      const content = String(input.content ?? "").trim();
      if (!content || content.length > 20000) throw new ApiError(400, "Write something before saving");
      entry.content = content;
      entry.mood = typeof input.mood === "number" ? input.mood : null;
      entry.prompt = typeof input.prompt === "string" ? input.prompt : null;
      entry.updatedAt = now();
      return answer({ entry });
    }
  }

  if (route === "/api/progress" && method === "GET") return answer(progressOf(s));

  if (route === "/api/sessions" && method === "GET") {
    return answer({ sessions: s.sessions.map(sessionSummary) });
  }
  if (route === "/api/sessions" && method === "POST") {
    const arrivalState = String(input.arrivalState ?? "").trim();
    if (!arrivalState || arrivalState.length > 120) {
      throw new ApiError(400, "Review chat consent, then pick how you are arriving today");
    }
    const { opening } = (await demoRequest("/api/demo/session", { arrivalState })) as { opening: string };
    const session: DemoSessionRecord = {
      id: nextId(s, "demo-session"),
      arrivalState,
      createdAt: now(),
      endedAt: null,
      postMood: null,
      reflection: null,
      messages: [
        {
          id: nextId(s, "demo-message"),
          role: "companion",
          content: opening,
          flagged: false,
          createdAt: now(),
        },
      ],
    };
    s.sessions.unshift(session);
    return answer({ session: { id: session.id }, messages: session.messages });
  }

  const sessionMessages = route.match(/^\/api\/sessions\/([^/]+)\/messages$/);
  if (sessionMessages) {
    const session = s.sessions.find((x) => x.id === sessionMessages[1]);
    if (!session) throw new ApiError(404, "Session not found");
    if (method === "GET") {
      return answer({
        session: { id: session.id, endedAt: session.endedAt, createdAt: session.createdAt },
        messages: session.messages,
      });
    }
    if (method === "POST") {
      if (session.endedAt) throw new ApiError(409, "This session has ended");
      const content = String(input.content ?? "").trim();
      if (!content || content.length > 2000) throw new ApiError(400, "Say something first");
      const userMessage: SessionMessage = {
        id: nextId(s, "demo-message"),
        role: "user",
        content,
        flagged: false,
        createdAt: now(),
      };
      session.messages.push(userMessage);
      const transcript = session.messages.map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.content,
      }));
      const result = (await demoRequest("/api/demo/disha", { messages: transcript })) as {
        flagged: boolean;
        reply: string | null;
        notice?: string;
      };
      const companionMessage: SessionMessage = {
        id: nextId(s, "demo-message"),
        role: "companion",
        content: result.reply ?? result.notice ?? "The demo could not answer that one.",
        flagged: result.flagged,
        createdAt: now(),
      };
      session.messages.push(companionMessage);
      return answer({ userMessage, companionMessage, flagged: result.flagged });
    }
  }

  const sessionEnd = route.match(/^\/api\/sessions\/([^/]+)\/end$/);
  if (sessionEnd && method === "POST") {
    const session = s.sessions.find((x) => x.id === sessionEnd[1]);
    if (!session) throw new ApiError(404, "Session not found");
    session.endedAt = session.endedAt ?? now();
    if (typeof input.postMood === "number") session.postMood = input.postMood;
    if (typeof input.reflection === "string") session.reflection = input.reflection;
    return answer({ session: sessionSummary(session) });
  }

  if (route === "/api/circles" && method === "GET") {
    const circles: CircleSummary[] = CIRCLES.map((circle) => {
      const posts = seededPosts(s, circle.id);
      const latest = posts[0];
      return {
        id: circle.id,
        name: circle.name,
        tag: circle.tag,
        voices: posts.length,
        latest: latest ? { alias: latest.alias, excerpt: latest.content.slice(0, 120) } : null,
        demo: true,
      };
    });
    return answer({ circles });
  }

  const circlePosts = route.match(/^\/api\/circles\/([^/]+)\/posts$/);
  if (circlePosts) {
    const circleId = circlePosts[1];
    const posts = seededPosts(s, circleId);
    if (method === "GET") return answer({ posts });
    if (method === "POST") {
      const content = String(input.content ?? "").trim();
      if (!content || content.length > 1000) throw new ApiError(400, "Write something before posting");
      // Kavach screens it on the server, exactly as the real circle does.
      await demoRequest("/api/demo/circles/posts", { content });
      const post: CirclePost = {
        id: nextId(s, "demo-post"),
        alias: DEMO_USER.alias,
        content,
        createdAt: now(),
        likes: 0,
        likedByMe: false,
        demoExample: false,
      };
      posts.unshift(post);
      return answer({ post });
    }
  }

  const circleLike = route.match(/^\/api\/circles\/posts\/([^/]+)\/like$/);
  if (circleLike && method === "POST") {
    const postId = circleLike[1];
    for (const circle of CIRCLES) {
      const post = seededPosts(s, circle.id).find((p) => p.id === postId);
      if (post) {
        post.likedByMe = !post.likedByMe;
        post.likes += post.likedByMe ? 1 : -1;
        return answer({ likes: post.likes, likedByMe: post.likedByMe });
      }
    }
    throw new ApiError(404, "Post not found");
  }

  return notInDemo();
}
