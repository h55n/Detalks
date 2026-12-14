// Local development without Postgres: boots the same Express app against an
// in-memory PGlite database, and serves the built web app from
// artifacts/detalks/dist when it exists. Useful for clicking through the
// product (including demo mode) on a machine with no database.
//
//   pnpm --filter @workspace/api-server run dev:local
//
// Nothing here runs in production; Vercel uses serverless.ts.
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate, type SqlExecutor } from "@workspace/db";
import * as schema from "@workspace/db/schema";
import { createApp } from "./app";

const port = Number(process.env.PORT ?? 8080);

const client = new PGlite();
// PGlite's query() rejects multi-statement strings; exec() handles them.
const executor: SqlExecutor = {
  query: (text, params) => {
    const multi = text.trim().replace(/;+\s*$/, "").includes(";");
    if (multi) return client.exec(text);
    return client.query(text, params as unknown[] | undefined);
  },
};
await migrate(executor);
const db = drizzle(client, { schema });

const app = createApp({ db });

const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "detalks", "dist");
app.use(express.static(webDist));
app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api")) {
    next();
    return;
  }
  res.sendFile(path.join(webDist, "index.html"), (err) => {
    if (err) next(err);
  });
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`DeTalks locally on http://localhost:${port} (in-memory database)`);
});
