import type { Attendee } from "../../../shared/domain.ts";
import { matchFacts, normalize, type Match } from "../../../shared/matching/index.ts";
import { firstName, fold } from "../../../shared/text.ts";
import type { PlanInput, PlanResult } from "../types.ts";
import { goalTerms } from "./ask.ts";
import { genericOpener, ruleOpener } from "./icebreaker.ts";

// Palabras de relleno en un objetivo ("quiero conocer gente de..."): no sirven para buscar.
const NOISE = new Set(["quiero", "conocer", "alguien", "gente", "personas", "hablar", "busco", "buscar", "sobre", "alguno", "alguna", "mundo", "cosas", "tengan", "tenga"]);

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const topic = (m: Match) => normalize(m.theirs.label);
/** Cuántos términos aparecen en el texto como inicio de palabra ("cro" no vale dentro de "microbiología"). */
const hits = (terms: string[], text: string) => {
  const words = fold(text).split(/[^a-z0-9ñ]+/);
  return terms.filter((t) => words.some((w) => w.startsWith(t))).length;
};

/**
 * Plan sin LLM. Primero quien encaja con el objetivo y luego quien más coincide contigo, procurando que cada
 * conversación vaya de un tema distinto (para no repetir la misma charla cinco veces).
 */
export function rulePlan(me: Attendee, others: Attendee[], { minutes, slots, goal }: PlanInput): PlanResult {
  const terms = goal?.trim() ? goalTerms(goal).filter((t) => !NOISE.has(t)) : [];
  const wantsHiring = !!goal && fold(goal).includes("contrat");
  const pool = others
    .map((a) => {
      const w = a.work;
      // El sector y el área pesan más que la trayectoria: "farma" es quien trabaja en farma, no quien pasó por ahí.
      const fitSector = hits(terms, `${w?.sector ?? ""} ${w?.area ?? ""}`);
      const hiring = wantsHiring && /^s[ií]/i.test(w?.contratando ?? "");
      const fitWork = fitSector * 2 + (hiring ? 4 : 0) + hits(terms, `${w?.rol ?? ""} ${w?.trayectoria ?? ""} ${w?.puede_ayudar ?? ""}`);
      const label = a.facts.find((f) => hits(terms, f.label))?.label;
      const fit = fitWork + (label ? 2 : 0);
      const matches = matchFacts(me.facts, a);
      return { a, matches, fitSector, hiring, fitWork, label, fit, score: matches.reduce((s, m) => s + m.score, 0) };
    })
    .filter((x) => x.fit || x.matches.length);

  const seen = new Set<string>();
  const lead = (x: (typeof pool)[number]) => x.matches.find((m) => !seen.has(topic(m)));
  const value = (x: (typeof pool)[number]) => (x.fit ? 100 + Math.min(x.fit, 6) * 3 : 0) + x.score - (x.matches.length && !lead(x) ? 1.5 : 0);
  const picked: { x: (typeof pool)[number]; m?: Match }[] = [];
  while (picked.length < slots && pool.length) {
    pool.sort((p, q) => value(q) - value(p) || p.a.name.localeCompare(q.a.name));
    const x = pool.shift()!;
    const m = lead(x) ?? x.matches[0];
    if (m) seen.add(topic(m));
    picked.push({ x, m });
  }

  const people = picked.map(({ x, m }) => {
    // Del trabajo solo se dice el sector; si encaja por otra cosa (rol, trayectoria), no se cuenta qué.
    const sector = x.a.work?.sector?.toLowerCase();
    const why = x.hiring ? `está contratando${sector ? ` (${sector})` : ""}`
      : x.fitSector > 0 && sector ? `trabaja en ${sector}`
      : x.label ? `encaja con lo que buscas (${x.label})` : x.fitWork > 0 ? "encaja con lo que buscas" : "";
    const common = m ? lower(m.text) : "";
    const reason = upper([why, common].filter(Boolean).join(" y ")) + ".";
    const name = firstName(x.a.name);
    return { id: x.a.id, reason, opener: m ? ruleOpener(name, m.text) : genericOpener(name) };
  });

  if (!people.length)
    return { brief: "Aún no veo a nadie con quien te compense hablar. Añade más cosas a tu perfil o vuelve en un rato: la sala se va llenando.", people, via: "reglas" };
  const missed = terms.length && !picked.some(({ x }) => x.fit) ? "No he encontrado a nadie que encaje justo con eso, así que te propongo a quien más coincide contigo. " : "";
  const n = people.length;
  const first = picked[0].x.a.name;
  return {
    brief: `${missed}Con ${minutes} minutos te da para ${n === 1 ? "una conversación" : `${n} conversaciones`} sin prisa. Empieza por ${firstName(first)}: ${lower(people[0].reason)}`,
    people,
    via: "reglas",
  };
}
