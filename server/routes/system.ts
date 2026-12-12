import { Router } from "express";
import type { AiProvider } from "../ai/index.ts";
import type { Store } from "../store/types.ts";

/** Salud y utilidades de demo: /api/health, /api/reset-demo. */
export function systemRouter({ store, ai }: { store: Store; ai: AiProvider }) {
  const r = Router();
  r.get("/health", (_req, res) => res.json({ ok: true, claude: ai.name === "claude" }));
  r.post("/reset-demo", async (_req, res) => {
    await store.reset();
    res.json({ ok: true });
  });
  return r;
}
