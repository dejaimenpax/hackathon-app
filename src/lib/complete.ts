import { normalize } from "./match.ts";
import type { Category, Fact } from "./types";

/** Qué hace completo un perfil, en el orden en que se sugiere; el año cuenta porque une a quien estuvo a la vez. */
interface Facet { id: string; points: number; label: string; more?: string; ask: string; is: (f: Fact) => boolean; want: number; year?: boolean }
const cat = (c: Category) => (f: Fact) => f.category === c;

export const FACETS: Facet[] = [
  { id: "estudios", points: 15, want: 1, is: cat("estudios"), label: "dónde has estudiado", ask: "¿Dónde has estudiado? También cuentan un Erasmus o un intercambio." },
  { id: "trabajo", points: 15, want: 2, is: cat("trabajo"), label: "dónde trabajas y has trabajado", more: "en qué otros sitios has trabajado", ask: "¿Dónde trabajas, y en qué sitios has trabajado antes?" },
  { id: "fun", points: 15, want: 3, is: cat("otro"), label: "fun facts sobre ti", more: "más fun facts sobre ti", ask: "¿Qué cosa tuya sorprende a la gente cuando la cuentas?" },
  { id: "hobby", points: 15, want: 2, is: cat("hobby"), label: "tus hobbies", more: "algún otro hobby", ask: "¿Qué haces en tu tiempo libre? Hobbies, deportes, lo que sea." },
  { id: "tema", points: 10, want: 1, is: cat("tema"), label: "qué temas te interesan", ask: "¿Qué tema te interesa tanto que podrías hablar horas de él?" },
  { id: "evento", points: 10, want: 2, year: true, is: cat("evento"), label: "un concierto o un festival que recuerdes", more: "otro evento que recuerdes", ask: "¿Qué concierto, torneo o festival recuerdas bien? Si te acuerdas del año, mejor." },
  { id: "vivido", points: 10, want: 1, year: true, is: cat("vivido"), label: "en qué ciudades has vivido", ask: "¿En qué sitios has vivido, y en qué años?" },
  { id: "viaje", points: 5, want: 1, year: true, is: cat("viaje"), label: "un viaje que repetirías", ask: "¿Qué viaje volverías a hacer mañana, y cuándo fue?" },
  { id: "origen", points: 5, want: 1, is: cat("origen"), label: "de dónde eres", ask: "¿De dónde eres?" },
];

/** Cuánto lleva cada faceta (0 a 1) y qué le falta. Lo que la persona prefiere no contar ("skipped") no se le vuelve a pedir. Los facts ocultos también cuentan: ocultar no penaliza. */
export function completeness(facts: Fact[], skipped: string[] = []) {
  // Quien vive donde nació no tiene un año que dar.
  const home = new Set(facts.filter(cat("origen")).map((f) => normalize(f.label)));
  const parts = FACETS.map((t) => {
    const mine = facts.filter(t.is);
    // Sin año, un sitio o un evento vale dos tercios.
    const worth = mine.map((f) => (t.year && !f.year && !home.has(normalize(f.label)) ? 2 / 3 : 1)).sort((a, b) => b - a).slice(0, t.want);
    const ratio = worth.reduce((a, b) => a + b, 0) / t.want;
    const noYear = t.year && mine.length >= t.want ? mine.find((f) => !f.year && !home.has(normalize(f.label))) : undefined;
    return { ...t, ratio, missing: ratio >= 1 ? "" : noYear ? `en qué año fue lo de ${noYear.label}` : mine.length && t.more ? t.more : t.label };
  });
  return {
    percent: Math.round(parts.reduce((n, p) => n + p.points * p.ratio, 0)),
    parts,
    missing: parts.filter((p) => p.missing && !skipped.includes(p.id)).sort((a, b) => b.points * (1 - b.ratio) - a.points * (1 - a.ratio)),
  };
}
