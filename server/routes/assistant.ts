import { Router } from "express";
import { dropPiiClauses, hasPlaceholder } from "../../shared/pii.ts";
import type { AiProvider } from "../ai/index.ts";

/** Ayudas de IA que no dependen del evento: /api/extract y /api/icebreaker. */
export function assistantRouter({ ai }: { ai: AiProvider }) {
  const r = Router();

  r.post("/extract", async (req, res) => {
    const { text, known } = req.body as { text: string; known?: string[] };
    // El filtro de datos personales ya los ha tapado; aquí quitamos además esas frases para que no acaben en un fact.
    const clean = dropPiiClauses(text ?? "");
    if (!clean.trim()) return res.json({ facts: [], via: "none" });
    try {
      const out = await ai.extractFacts(clean, known ?? []);
      res.json({ ...out, facts: out.facts.filter((f) => !hasPlaceholder(f.label)) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No se pudo analizar el texto" });
    }
  });

  r.post("/icebreaker", async (req, res) => {
    try {
      res.json(await ai.icebreaker(req.body));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No se pudo generar" });
    }
  });

  return r;
}
