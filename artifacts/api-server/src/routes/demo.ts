import { Router, type IRouter } from "express";
import { z } from "zod";
import { dishaOpening, type ChatTurn, type DishaResponder } from "../lib/disha";
import { CRISIS_POST_REFUSAL, CRISIS_RESOURCES, kavachScan } from "../lib/kavach";
import type { SafetyScanner } from "../lib/model-safety";
import {
  DEMO_MAX_MESSAGE_CHARS,
  DEMO_MAX_TRANSCRIPT_TURNS,
  DEMO_MAX_USER_TURNS,
  createMemoryRateLimit,
} from "../lib/demo";

/**
 * The only server surface demo mode has. Every route here is stateless: it
 * reads no table, writes no table and sets no cookie. Replies and screening
 * come from the same Disha responder and the same Kavach scanner the real app
 * uses, so what a visitor sees in the demo is what the product actually does.
 */

export interface DemoDeps {
  disha: DishaResponder;
  scan: SafetyScanner;
}

const turnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
});

const transcriptSchema = z.object({
  messages: z.array(turnSchema).min(1).max(DEMO_MAX_TRANSCRIPT_TURNS),
});

const startSchema = z.object({
  arrivalState: z.string().trim().min(1).max(120),
});

const postSchema = z.object({
  content: z.string().trim().min(1).max(1000),
});

/**
 * What a visitor sees when their own words trip Kavach during the demo.
 *
 * Demo mode does not stage or fake a crisis detection: there is no scripted
 * "watch Kavach catch this" moment and no invented flag. This text is only
 * ever used for words a real person actually typed, and it says plainly that
 * the companion is not running here.
 */
export const DEMO_CRISIS_NOTICE =
  "This is a demo, so Disha is not answering here. What you just wrote deserves a real person, " +
  "not a prototype. Please call Tele-MANAS 14416 (free, 24/7) or 112 if you are in danger right now.";

export function createDemoRouter({ disha, scan }: DemoDeps): IRouter {
  const router: IRouter = Router();

  // Cost guards, per client address. Generous enough for a real try-out.
  const allowDisha = createMemoryRateLimit(40, 60 * 60 * 1000);
  const allowPost = createMemoryRateLimit(20, 60 * 60 * 1000);

  const keyFor = (ip: string | undefined) => ip ?? "unknown";

  // Opening line for a demo conversation: same copy the real session uses.
  router.post("/demo/session", (req, res) => {
    const parsed = startSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Pick how you are arriving today" });
      return;
    }
    res.status(201).json({ opening: dishaOpening(parsed.data.arrivalState) });
  });

  // One Disha reply. The client owns the transcript, so nothing is stored.
  router.post("/demo/disha", async (req, res) => {
    const parsed = transcriptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Send a short conversation for Disha to reply to" });
      return;
    }
    const { messages } = parsed.data;
    const last = messages[messages.length - 1];
    if (last.role !== "user") {
      res.status(400).json({ error: "The last message has to be yours" });
      return;
    }
    if (last.content.length > DEMO_MAX_MESSAGE_CHARS) {
      res.status(400).json({ error: `Demo messages are capped at ${DEMO_MAX_MESSAGE_CHARS} characters.` });
      return;
    }
    const userTurns = messages.filter((m) => m.role === "user").length;
    if (userTurns > DEMO_MAX_USER_TURNS) {
      res.status(429).json({
        error: "That is the whole demo conversation. Create an account to keep talking with Disha.",
      });
      return;
    }
    if (!allowDisha(keyFor(req.ip))) {
      res.status(429).json({ error: "The demo has answered a lot from this network. Try again in an hour." });
      return;
    }

    try {
      const { flagged } = await scan(last.content);
      if (flagged) {
        res.json({ flagged: true, reply: null, notice: DEMO_CRISIS_NOTICE, resources: CRISIS_RESOURCES });
        return;
      }
      const history: ChatTurn[] = messages.map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.content,
      }));
      const reply = await disha(history);
      // The real session refuses to pass generated crisis text through as an
      // ordinary companion reply; the demo holds the same line.
      if (kavachScan(reply).flagged) {
        res.json({ flagged: true, reply: null, notice: DEMO_CRISIS_NOTICE, resources: CRISIS_RESOURCES });
        return;
      }
      res.json({ flagged: false, reply });
    } catch {
      res.status(503).json({ error: "Disha is unavailable right now. Try again in a moment." });
    }
  });

  // Screening for a demo circle post. The post itself never leaves the
  // visitor's browser, so there is nothing to store and nothing to moderate.
  router.post("/demo/circles/posts", async (req, res) => {
    const parsed = postSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Write something before posting" });
      return;
    }
    if (!allowPost(keyFor(req.ip))) {
      res.status(429).json({ error: "That is a lot of posting for a demo. Try again in an hour." });
      return;
    }
    try {
      if ((await scan(parsed.data.content)).flagged) {
        res.status(422).json({ error: CRISIS_POST_REFUSAL, flagged: true, resources: CRISIS_RESOURCES });
        return;
      }
      res.status(201).json({ ok: true });
    } catch {
      res.status(503).json({ error: "Kavach is unavailable right now. Try again in a moment." });
    }
  });

  return router;
}
