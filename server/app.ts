import express from "express";
import path from "node:path";
import type { AiProvider } from "./ai/index.ts";
import type { Config } from "./config.ts";
import type { ProfileEnricher } from "./enrich/index.ts";
import { piiFilter, type PiiGuard } from "./pii/index.ts";
import type { PresenceTracker } from "./presence/index.ts";
import { assistantRouter } from "./routes/assistant.ts";
import { createPendingWork, enrichRouter } from "./routes/enrich.ts";
import { eventsRouter } from "./routes/events.ts";
import { focusRouter } from "./routes/focus.ts";
import { presenceRouter } from "./routes/presence.ts";
import { systemRouter } from "./routes/system.ts";
import type { Store } from "./store/types.ts";

export interface Deps { config: Config; store: Store; ai: AiProvider; presence: PresenceTracker; enricher: ProfileEnricher; pii: PiiGuard }

/** Monta la app Express a partir de sus dependencias. Sin efectos secundarios: no escucha ningún puerto. */
export function createApp({ config, store, ai, presence, enricher, pii }: Deps) {
  const app = express();
  app.use(express.json({ limit: "4mb" }));
  // Antes que cualquier router: los datos personales se tapan antes de llegar a rutas, store, Claude o Nova.
  app.use("/api", piiFilter(pii));

  const pending = createPendingWork();
  app.use("/api", systemRouter({ store, ai, enricher, pii }));
  app.use("/api", eventsRouter({ store, ai, pending }));
  app.use("/api", assistantRouter({ ai }));
  app.use("/api", presenceRouter({ store, presence }));
  app.use("/api", focusRouter({ store, ai, presence }));
  app.use("/api", enrichRouter({ store, enricher, pending }));

  if (config.production) {
    app.use(express.static(config.paths.dist));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(config.paths.dist, "index.html")));
  }
  return app;
}
