/**
 * The live turn, when the API has a model configured. The page never depends
 * on it: if the request fails, is slow, or the deployment has no key, the
 * scripted engine answers exactly as it did before.
 */

export interface LiveTurnInput {
  conversationId: string;
  text: string;
  turn: number;
  history: { role: "user" | "assistant"; content: string }[];
  previous: { level: number; explicit: boolean } | null;
  cardState?: "none" | "partial" | "complete";
}

export interface LiveTurnResult {
  reply: string;
  classification: { level: number; override: string | null; quote: string | null; confidence: string; degraded: boolean };
  route: { action: string; pause: boolean; card: boolean; owner: string; deadline: string; ask_three_questions: boolean };
  checks: { id: string; name: string; pass: boolean; detail: string }[];
  extraction: Record<string, unknown>;
  scripted: boolean;
  repaired: boolean;
}

const ENDPOINT = "/api/pivot/turn";

export async function askPivot(input: LiveTurnInput, timeoutMs = 12_000): Promise<LiveTurnResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as LiveTurnResult;
    if (!json || typeof json.reply !== "string" || !json.reply.trim()) return null;
    return json;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
