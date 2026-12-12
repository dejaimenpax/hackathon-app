import express from "express";
import path from "node:path";
import type { AiProvider } from "./ai/index.ts";
import type { Config } from "./config.ts";
import { assistantRouter } from "./routes/assistant.ts";
import { eventsRouter } from "./routes/events.ts";
import { systemRouter } from "./routes/system.ts";
import type { Store } from "./store/types.ts";

export interface Deps { config: Config; store: Store; ai: AiProvider }

/** Monta la app Express a partir de sus dependencias. Sin efectos secundarios: no escucha ningún puerto. */
export function createApp({ config, store, ai }: Deps) {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  app.use("/api", systemRouter({ store, ai }));
  app.use("/api", eventsRouter({ store, ai }));
  app.use("/api", assistantRouter({ ai }));

  if (config.production) {
    app.use(express.static(config.paths.dist));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(config.paths.dist, "index.html")));
  }
  return app;
}
