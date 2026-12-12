// Presidio (data-privacy-stack/presidio): llama a su API de análisis (POST /analyze) y suma las reglas propias.
// Solo se usa el analizador: el reemplazo lo hacemos aquí, así hay un salto de red y no dos.
import { detectPii, mergeSpans, type PiiKind, type PiiSpan } from "../../shared/pii.ts";
import type { PiiGuard } from "./types.ts";

/** Entidades de Presidio -> nuestros tipos. Lo que no esté aquí se marca como OTHER. */
const KIND: Record<string, PiiKind> = {
  EMAIL_ADDRESS: "EMAIL", PHONE_NUMBER: "PHONE", IBAN_CODE: "IBAN", CREDIT_CARD: "CARD", IP_ADDRESS: "IP",
  ES_NIF: "ID_DOC", ES_NIE: "ID_DOC", CRYPTO: "CRYPTO", PERSON: "PERSON", LOCATION: "LOCATION", URL: "URL",
};

interface PresidioHit { entity_type: string; start: number; end: number; score: number }

export interface PresidioOptions { url: string; language: string; entities: string[]; minScore: number; timeoutMs?: number }

export function createPresidioGuard(o: PresidioOptions): PiiGuard {
  const cache = new Map<string, PiiSpan[]>(); // el chat reenvía el historial en cada turno
  let warned = false;

  async function analyze(text: string): Promise<PiiSpan[]> {
    const res = await fetch(`${o.url.replace(/\/$/, "")}/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, language: o.language, entities: o.entities, score_threshold: o.minScore }),
      signal: AbortSignal.timeout(o.timeoutMs ?? 4000),
    });
    if (!res.ok) throw new Error(`Presidio ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const hits = (await res.json()) as PresidioHit[];
    return hits.map((h) => ({ start: h.start, end: h.end, kind: KIND[h.entity_type] ?? "OTHER" }));
  }

  return {
    name: "presidio",
    async scan(text) {
      const hit = cache.get(text);
      if (hit) return hit;
      const rules = detectPii(text);
      let spans: PiiSpan[];
      try {
        spans = mergeSpans([...rules, ...(await analyze(text))]);
        warned = false;
      } catch (e) {
        // Sin Presidio no se deja pasar nada sin revisar: quedan las reglas.
        if (!warned) console.warn(`[pii] Presidio no responde (${(e as Error).message}); uso las reglas`);
        warned = true;
        return rules;
      }
      if (cache.size > 1000) cache.delete(cache.keys().next().value!);
      cache.set(text, spans);
      return spans;
    },
  };
}
