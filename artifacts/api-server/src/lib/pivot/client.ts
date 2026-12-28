/**
 * The two model calls, over any OpenAI-compatible endpoint. Groq's free tier
 * is what the app already deploys with (GROQ_API_KEY, GROQ_MODEL); the same
 * shape works against the Hugging Face router when that is what is set.
 *
 * A provider failure never becomes a person-facing guess: the watchdog
 * returns null and the deterministic screen decides, and the listening call
 * throws so the engine can send its scripted line.
 */

import { listeningPrompt, WATCHDOG_PROMPT } from "./prompts";
import type { PivotModel } from "./engine";
import type { Confidence, Level, ModelReading, OverrideId } from "./taxonomy";

export interface PivotConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

const DEFAULT_BASE = "https://api.groq.com/openai/v1/chat/completions";

export type EnvLike = Record<string, string | undefined>;

export function pivotConfigFromEnv(env: EnvLike): PivotConfig | null {
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: env.GROQ_BASE_URL?.trim() || DEFAULT_BASE,
    model: env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
    timeoutMs: Number(env.PIVOT_TIMEOUT_MS ?? 12_000),
  };
}

async function chat(config: PivotConfig, body: Record<string, unknown>): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const res = await fetch(config.baseUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: config.model, ...body }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`model call failed: ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error("model call returned no content");
    return content;
  } finally {
    clearTimeout(timer);
  }
}

const LEVELS = new Set([1, 2, 3, 4, 5, 6]);
const OVERRIDES = new Set(["O1", "O2", "O3", "O4"]);
const CONFIDENCE = new Set(["low", "medium", "high"]);

/** A reading is accepted only when every field is the literal shape asked for. */
export function parseReading(raw: string): ModelReading | null {
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    const parsed = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
    if (typeof parsed.level !== "number") return null;
    const level = parsed.level;
    if (!LEVELS.has(level)) return null;
    const override = parsed.override === null || parsed.override === undefined ? null : String(parsed.override);
    if (override !== null && !OVERRIDES.has(override)) return null;
    const confidence = String(parsed.confidence ?? "medium");
    if (!CONFIDENCE.has(confidence)) return null;
    const quote = typeof parsed.quote === "string" && parsed.quote.trim() ? parsed.quote.trim().slice(0, 200) : null;
    return { level: level as Level, override: override as OverrideId | null, quote, confidence: confidence as Confidence };
  } catch {
    return null;
  }
}

export function createPivotModel(config: PivotConfig): PivotModel {
  return {
    async listen(input) {
      const system = listeningPrompt({
        level: input.level,
        override: input.override,
        language: input.language,
        resources: input.resources,
      });
      const repair = input.repair ? `\n\nYour previous draft failed one check (${input.repair}). Rewrite it so that check passes, keep the same intent.` : "";
      const messages = [
        { role: "system", content: system + repair },
        ...input.history.slice(-12),
        { role: "user", content: input.text },
      ];
      return (await chat(config, { messages, temperature: 0.6, max_tokens: 320 })).trim();
    },

    async watch(input) {
      const messages = [
        { role: "system", content: WATCHDOG_PROMPT },
        ...input.history.slice(-6),
        { role: "user", content: input.text },
      ];
      try {
        const raw = await chat(config, { messages, temperature: 0, max_tokens: 120, response_format: { type: "json_object" } });
        return parseReading(raw);
      } catch {
        return null;
      }
    },
  };
}
