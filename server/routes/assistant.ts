import { Router } from "express";
import type { AiProvider } from "../ai/index.ts";

/** Ayudas de IA que no dependen del evento: /api/extract y /api/icebreaker. */
export function assistantRouter({ ai }: { ai: AiProvider }) {
  const r = Router();

  r.post("/extract", async (req, res) => {
    const { text, known } = req.body as { text: string; known?: string[] };
    if (!text?.trim()) return res.json({ facts: [], via: "none" });
    try {
      res.json(await ai.extractFacts(text, known ?? []));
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
