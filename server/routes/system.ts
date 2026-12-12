import { Router } from "express";
import type { AiProvider } from "../ai/index.ts";
import type { ProfileEnricher } from "../enrich/index.ts";
import type { PiiGuard } from "../pii/index.ts";
import type { Store } from "../store/types.ts";

/** Salud y utilidades de demo: /api/health, /api/reset-demo. */
export function systemRouter({ store, ai, enricher, pii }: { store: Store; ai: AiProvider; enricher: ProfileEnricher; pii: PiiGuard }) {
  const r = Router();
  r.get("/health", (_req, res) => res.json({ ok: true, claude: ai.name === "claude", nova: enricher.enabled, pii: pii.name }));
  r.post("/reset-demo", async (_req, res) => {
    await store.reset();
    res.json({ ok: true });
  });
  return r;
}
