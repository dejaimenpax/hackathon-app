import type { Fact } from "../../../shared/domain.ts";
import { normalize } from "../../../shared/matching/index.ts";
import type { OnboardResult } from "../types.ts";
import { ruleExtract } from "./extract.ts";

/** Tope de respuestas de la persona en el onboarding; normalmente Claude cierra antes. */
export const MAX_TURNS = 8;

export type Draft = Omit<Fact, "id" | "visible">;
const key = (f: { category: string; label: string }) => `${f.category}/${normalize(f.label)}`;

/** Conserva id y visibilidad de lo que ya estaba y descarta repetidos. */
export function keepIds(prev: Fact[], next: Draft[]): Fact[] {
  const old = new Map(prev.map((f) => [key(f), f]));
  const seen = new Set<string>();
  return next.filter((f) => f.label.trim() && !seen.has(key(f)) && seen.add(key(f))).map((f) => ({
    id: old.get(key(f))?.id ?? crypto.randomUUID(),
    category: f.category,
    label: f.label.trim(),
    year: f.year,
    detail: f.detail || undefined,
    fun: f.fun || undefined,
    visible: old.get(key(f))?.visible ?? true,
    source: "claude",
  }));
}

// Sin clave: guion fijo y extracción por patrones.
const SCRIPT = [
  "Gracias por contármelo. ¿A qué conciertos, torneos o eventos has ido que recuerdes bien?",
  "¿Qué haces cuando no trabajas? Aficiones, deportes, lo que sea.",
  "Última: ¿qué cosa tuya sorprende a la gente cuando la cuentas?",
];

export function ruleOnboard(last: string, turns: number, current: Fact[]): OnboardResult {
  const facts = ruleExtract(last);
  const all: Draft[] = [...current, ...facts];
  if (turns > SCRIPT.length && !facts.length && last.trim()) all.push({ category: "otro", label: last.trim().slice(0, 90), year: null, fun: true });
  const done = turns > SCRIPT.length;
  return { reply: done ? "Con esto ya te conozco un poco. Gracias por contármelo." : SCRIPT[turns - 1], facts: keepIds(current, all), done, via: "reglas" };
}
