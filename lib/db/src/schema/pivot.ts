import { pgTable, uuid, text, integer, boolean, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

/**
 * One row per turn of the pivot conversation (27 December document, 6.3).
 * It holds the level, the override, the quote that decided it, the sixteen
 * field extraction record and the six filter checks, so a clinician opens the
 * conversation where the person left it rather than at a summary.
 *
 * No diagnosis, no score and no severity label: the record says what was
 * said, what was asked and what happened next.
 */
export const pivotTurnsTable = pgTable(
  "pivot_turns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: text("conversation_id").notNull(),
    userId: uuid("user_id").references(() => usersTable.id, { onDelete: "cascade" }),
    turn: integer("turn").notNull(),
    level: integer("level").notNull(),
    override: text("override"),
    quote: text("quote"),
    languageMix: text("language_mix").notNull(),
    reply: text("reply").notNull(),
    extraction: jsonb("extraction").notNull(),
    checks: jsonb("checks").notNull(),
    route: jsonb("route").notNull(),
    needsHumanNow: boolean("needs_human_now").notNull().default(false),
    scripted: boolean("scripted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("pivot_turns_conversation_idx").on(t.conversationId, t.createdAt),
    index("pivot_turns_human_idx").on(t.needsHumanNow, t.createdAt),
  ],
);
