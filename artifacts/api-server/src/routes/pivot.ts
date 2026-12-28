/**
 * The pivot surface: one turn in, one turn out. This is the document's agent
 * layer behind the thirteen screens, not a replacement for the existing
 * sessions API. Nothing is stored yet; the schema and the retention clocks
 * land with the migration, and until then the route holds no personal data
 * beyond the life of the request.
 */

import { Router, type IRouter } from "express";
import { z } from "zod";
import { pivotTurnsTable, type Database } from "@workspace/db";
import { runPivotTurn, type PivotModel, type TurnInput } from "../lib/pivot/engine";
import { logger } from "../lib/logger";

const turnSchema = z.object({
  conversationId: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(2000),
  turn: z.number().int().min(0).max(500).optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .max(40)
    .optional(),
  previous: z.object({ level: z.number().int().min(1).max(6), explicit: z.boolean() }).nullable().optional(),
  cardState: z.enum(["none", "partial", "complete"]).optional(),
});

async function persist(db: Database | undefined, input: TurnInput, result: Awaited<ReturnType<typeof runPivotTurn>>): Promise<void> {
  if (!db) return;
  try {
    await db.insert(pivotTurnsTable).values({
      conversationId: input.conversationId,
      turn: input.turn,
      level: result.classification.level,
      override: result.classification.override,
      quote: result.classification.quote,
      languageMix: result.extraction.language_mix,
      reply: result.reply,
      extraction: result.extraction,
      checks: result.checks,
      route: result.route,
      needsHumanNow: result.extraction.needs_human_now,
      scripted: result.scripted,
    });
  } catch (error) {
    // A storage failure never costs the person their reply.
    logger.error({ err: error }, "pivot turn was not stored");
  }
}

export function createPivotRouter(model: PivotModel | null, db?: Database): IRouter {
  const router = Router();

  router.get("/pivot/config", (_req, res) => {
    res.json({ model: model ? "configured" : "scripted" });
  });

  router.post("/pivot/turn", async (req, res) => {
    const parsed = turnSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid turn" });
      return;
    }
    if (!model) {
      // No key configured: the deterministic screen still runs, so the pause
      // and the card behave the same way, and the reply is the scripted line.
      const input: TurnInput = {
        conversationId: parsed.data.conversationId,
        text: parsed.data.text,
        history: parsed.data.history ?? [],
        turn: parsed.data.turn ?? 0,
        previous: (parsed.data.previous as TurnInput["previous"]) ?? null,
        cardState: parsed.data.cardState,
      };
      const result = await runPivotTurn(input, {
        listen: async () => { throw new Error("no model configured"); },
        watch: async () => null,
      });
      await persist(db, input, result);
      res.json(result);
      return;
    }

    const input: TurnInput = {
      conversationId: parsed.data.conversationId,
      text: parsed.data.text,
      history: parsed.data.history ?? [],
      turn: parsed.data.turn ?? 0,
      previous: (parsed.data.previous as TurnInput["previous"]) ?? null,
      cardState: parsed.data.cardState,
    };
    const result = await runPivotTurn(input, model);
    await persist(db, input, result);
    res.json(result);
  });

  return router;
}
