import type { Attendee } from "../../../shared/domain.ts";
import { matchFacts } from "../../../shared/matching/index.ts";
import { firstName, fold } from "../../../shared/text.ts";
import type { AskResult } from "../types.ts";

// Sin clave: búsqueda por palabras clave + sinónimos sobre los datos de trabajo.
const SYN: Record<string, string[]> = {
  farma: ["farmac", "pharma", "msl", "medical", "laborator", "biotec", "biosimilar", "ensayo", "cro", "clinic"],
  salud: ["salud", "hospital", "medic", "clinic", "sanit"],
  tecnologia: ["tecnolog", "software", "desarroll", "ingenier", "datos", "cto", "startup"],
  finanzas: ["banca", "banco", "finanz", "fintech", "inversion", "private equity", "fondo"],
  legal: ["abogad", "despacho", "legal", "compliance", "derecho"],
  marketing: ["marketing", "comunicacion", "marca"],
  ventas: ["ventas", "comercial", "account", "sdr", "bdr"],
  construccion: ["construc", "obra", "arquitect", "ingenieria"],
  contratando: ["contrat", "busca gente", "equipo"],
};

/** Palabras que buscar en los datos de trabajo para una petición en lenguaje natural. */
export function goalTerms(q: string): string[] {
  const nq = fold(q);
  const terms: string[] = [];
  for (const [k, list] of Object.entries(SYN)) if (nq.includes(k) || list.some((t) => nq.includes(t))) terms.push(...list);
  return terms.length ? terms : nq.split(/\W+/).filter((w) => w.length > 4);
}

export function ruleAsk(me: Attendee, others: Attendee[], q: string): AskResult {
  const nq = fold(q);
  const terms = goalTerms(q);
  const scored = others
    .map((a) => {
      const w = a.work;
      const txt = fold(w ? `${w.sector} ${w.area} ${w.rol} ${w.trayectoria} ${nq.includes("contrat") ? w.contratando : ""}` : "");
      const fit = terms.filter((t) => txt.includes(t)).length;
      const matches = matchFacts(me.facts, a);
      return { a, fit, matches };
    })
    .filter((x) => x.fit > 0)
    .sort((x, y) => y.matches.length - x.matches.length || y.fit - x.fit)
    .slice(0, 3);
  if (!scored.length)
    return { reply: "No he encontrado a nadie que encaje con eso en este evento. Prueba a decírmelo de otra forma.", people: [], via: "reglas" };
  const top = scored[0];
  const first = firstName(top.a.name);
  return {
    reply: top.matches.length
      ? `He encontrado ${scored.length === 1 ? "a una persona" : `a ${scored.length} personas`}. Empieza por ${first}: tenéis ${top.matches.length} ${top.matches.length === 1 ? "cosa" : "cosas"} en común.`
      : `He encontrado ${scored.length === 1 ? "a una persona" : `a ${scored.length} personas`} que encajan.`,
    people: scored.map(({ a, matches }) => ({
      id: a.id,
      reason: `${a.work?.sector ? `Trabaja en ${a.work.sector.toLowerCase()}` : "Encaja con lo que buscas"}${matches.length ? ` y ${matches[0].text.charAt(0).toLowerCase()}${matches[0].text.slice(1)}` : ""}.`,
    })),
    via: "reglas",
  };
}
