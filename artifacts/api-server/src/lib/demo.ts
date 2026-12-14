/**
 * Demo mode: a visitor can try DeTalks without an account.
 *
 * The demo is deliberately stateless. Nothing is written to the database, no
 * session cookie is issued and no real table is read, so a demo visitor can
 * never touch, pollute or appear in real user data, a real circle or a
 * moderation queue. The only thing a demo request costs is the model call
 * behind Disha's reply, so demo traffic is capped per client address.
 *
 * Those caps live in process memory. On a serverless deploy every warm
 * instance keeps its own, which stops one visitor looping the demo; it is a
 * cost guard, not a distributed abuse defence.
 */

/** How many messages a visitor can send Disha in one demo conversation. */
export const DEMO_MAX_USER_TURNS = 6;
/** Demo messages are short on purpose: a taster, not a free session. */
export const DEMO_MAX_MESSAGE_CHARS = 500;
/** Hard ceiling on the transcript the client may send back. */
export const DEMO_MAX_TRANSCRIPT_TURNS = 20;

export type RateLimiter = (key: string) => boolean;

export function createMemoryRateLimit(limit: number, windowMs: number): RateLimiter {
  const windows = new Map<string, { count: number; resetAt: number }>();
  return (key: string) => {
    const now = Date.now();
    // Opportunistic sweep so a busy instance does not grow without bound.
    if (windows.size > 2000) {
      for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
    }
    const current = windows.get(key);
    if (!current || current.resetAt <= now) {
      windows.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (current.count >= limit) return false;
    current.count += 1;
    return true;
  };
}
