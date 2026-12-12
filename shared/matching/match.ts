import type { Attendee, Category, Fact } from "../domain.ts";
import { firstName } from "../text.ts";
import { normalize } from "./normalize.ts";

function art(label: string, prep: "en" | "a"): string {
  const n = normalize(label);
  const fem = /^(final|behobia|feria|semana|noche|copa|vuelta|carrera|bienal|cumbre|conferencia|gala|fiesta)/.test(n);
  const plural = /^(sanfermines|juegos|fallas|mundiales|premios)/.test(n) || /s$/.test(n.split(" ")[0]) && n.split(" ").length === 1;
  const a = plural ? "los" : fem ? "la" : "el";
  if (prep === "a" && a === "el") return `al ${label}`;
  return `${prep} ${a} ${label}`;
}

// Puntuación: mismo sitio/evento y mismo año = 3 (strong) · estudios = 2,5-3 · evento = 2 ·
// lugar misma categoría = 2, cruzada (origen/vivido/viaje) = 1,5 · afición = 1,5 · otro = 1.
const PLACE: Category[] = ["origen", "vivido", "viaje"];

export interface Match {
  mine: Fact;
  theirs: Fact;
  score: number;
  text: string;
  strong: boolean;
}

function placeText(a: Fact, b: Fact, name: string): string {
  const x = b.label;
  const k = `${a.category}/${b.category}`;
  switch (k) {
    case "origen/origen": return `Los dos sois de ${x}`;
    case "vivido/vivido": return `Los dos habéis vivido en ${x}`;
    case "viaje/viaje": return `Los dos habéis viajado a ${x}`;
    case "origen/vivido": return `Tú eres de ${x} y ${name} vivió allí`;
    case "vivido/origen": return `${name} es de ${x}, donde tú viviste`;
    case "origen/viaje": return `${name} ha estado en ${x}, tu tierra`;
    case "viaje/origen": return `${name} es de ${x}, donde estuviste de viaje`;
    case "vivido/viaje": return `${name} viajó a ${x}, donde tú viviste`;
    case "viaje/vivido": return `${name} vivió en ${x}, donde tú estuviste de viaje`;
    default: return `Conexión con ${x}`;
  }
}

export function matchFacts(myFacts: Fact[], other: Attendee): Match[] {
  const name = firstName(other.name);
  const out: Match[] = [];
  const used = new Set<string>();
  for (const a of myFacts) {
    if (!a.visible) continue;
    const ka = normalize(a.label);
    if (!ka) continue;
    for (const b of other.facts) {
      if (!b.visible || used.has(b.id)) continue;
      if (normalize(b.label) !== ka) continue;
      const bothPlace = PLACE.includes(a.category) && PLACE.includes(b.category);
      if (!bothPlace && a.category !== b.category) continue;

      let score = 1;
      let text = "";
      let strong = false;
      if (bothPlace) {
        score = a.category === b.category ? 2 : 1.5;
        text = placeText(a, b, name);
        if (a.category === b.category && a.year && a.year === b.year && a.category !== "origen") {
          text = a.category === "vivido"
            ? `Los dos vivisteis en ${b.label} en ${b.year}`
            : /^camino/i.test(b.label)
              ? `Los dos hicisteis el ${b.label} en ${b.year}`
              : `Los dos estuvisteis en ${b.label} en ${b.year}`;
          score = 3;
          strong = true;
        }
      } else if (a.category === "evento") {
        if (a.year && b.year && a.year === b.year) {
          text = `Los dos estuvisteis ${art(b.label, "en")} ${b.year}`;
          score = 3;
          strong = true;
        } else if (a.year && b.year) {
          text = `Los dos habéis ido ${art(b.label, "a")} (tú en ${a.year}, ${name} en ${b.year})`;
          score = 2;
        } else {
          text = `Los dos habéis ido ${art(b.label, "a")}`;
          score = 2;
        }
      } else if (a.category === "hobby") {
        text = `Compartís afición: ${b.label.toLowerCase()}`;
        score = 1.5;
      } else if (a.category === "estudios") {
        text = a.year && a.year === b.year ? `Los dos hicisteis ${b.label} en ${b.year}` : `Los dos hicisteis ${b.label}`;
        score = a.year && a.year === b.year ? 3 : 2.5;
        strong = true;
      } else {
        text = `Los dos: ${b.label}`;
      }
      used.add(b.id);
      out.push({ mine: a, theirs: b, score, text, strong });
      break;
    }
  }
  return out.sort((x, y) => y.score - x.score);
}
