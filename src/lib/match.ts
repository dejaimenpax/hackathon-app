import type { Attendee, Category, Fact } from "./types";

// Alias para que "Madrid Open" y "Mutua Madrid Open" cuenten como lo mismo.
const ALIASES: Record<string, string> = {
  "madrid open": "mutua madrid open",
  "open de madrid": "mutua madrid open",
  "mutua madrid open de tenis": "mutua madrid open",
  "torneo de tenis de madrid": "mutua madrid open",
  "mwc": "mobile world congress",
  "mobile world congress barcelona": "mobile world congress",
  "mwc barcelona": "mobile world congress",
  "web summit": "web summit lisboa",
  "web summit lisbon": "web summit lisboa",
  "san fermin": "sanfermines",
  "san fermines": "sanfermines",
  "maraton madrid": "maraton de madrid",
  "rock n roll madrid maraton": "maraton de madrid",
  "london": "londres",
  "uk": "reino unido",
  "inglaterra": "reino unido",
  "united kingdom": "reino unido",
  "new york": "nueva york",
  "nyc": "nueva york",
  "usa": "estados unidos",
  "eeuu": "estados unidos",
  "ee uu": "estados unidos",
  "el camino de santiago": "camino de santiago",
  "padel": "padel",
  "correr": "running",
  "salir a correr": "running",
  "bici de carretera": "ciclismo de carretera",
  "ciclismo": "ciclismo de carretera",
  "f1 barcelona": "gran premio de f1 de barcelona",
  "gp de barcelona": "gran premio de f1 de barcelona",
  "gran premio de espana": "gran premio de f1 de barcelona",
};

export function normalize(label: string): string {
  let s = label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(19|20)\d{2}\b/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/^(el|la|los|las|en|un|una)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return ALIASES[s] ?? s;
}

function art(label: string, prep: "en" | "a"): string {
  const n = normalize(label);
  const fem = /^(final|behobia|feria|semana|noche|copa|vuelta|carrera|bienal|cumbre|conferencia|gala|fiesta)/.test(n);
  const plural = /^(sanfermines|juegos|fallas|mundiales|premios)/.test(n) || /s$/.test(n.split(" ")[0]) && n.split(" ").length === 1;
  const a = plural ? "los" : fem ? "la" : "el";
  if (prep === "a" && a === "el") return `al ${label}`;
  return `${prep} ${a} ${label}`;
}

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
  const name = other.name.split(" ")[0];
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

/** Cuántos asistentes tienen cada fact (por label normalizado). */
export type Room = { counts: Map<string, number>; total: number };

export function roomOf(people: Attendee[]): Room {
  const counts = new Map<string, number>();
  for (const a of people)
    for (const k of new Set(a.facts.filter((f) => f.visible).map((f) => normalize(f.label))))
      counts.set(k, (counts.get(k) ?? 0) + 1);
  return { counts, total: people.length };
}

/** Las coincidencias raras pesan más: tipo IDF sobre los asistentes del evento. */
export function weight(m: Match, room?: Room): number {
  if (!room) return m.score;
  const n = room.counts.get(normalize(m.theirs.label)) ?? 2;
  return m.score * Math.log(1 + room.total / Math.max(n, 1));
}

/** Pista que se enseña antes de la aceptación: sale de mi propio fact, no revela nada más del otro. */
export function hintFor(m: Match): string {
  const { mine, theirs } = m;
  switch (theirs.category) {
    case "evento": return mine.year && mine.year === theirs.year ? "Coincidisteis en un evento" : "Habéis ido a un mismo evento";
    case "hobby": return "Tenéis una afición en común";
    case "viaje": return mine.year && mine.year === theirs.year ? "Hicisteis el mismo viaje el mismo año" : "Habéis hecho un mismo viaje";
    case "estudios": {
      const place = mine.label.match(/\ben\s+(.+)$/i)?.[1];
      return place ? `Compartís algo de ${place}` : "Estudiasteis algo parecido";
    }
    case "otro": return "Tenéis algo en común";
    default: return `Compartís algo de ${mine.label}`;
  }
}

export function rankAttendees(myFacts: Fact[], others: Attendee[], room?: Room) {
  return others
    .map((a) => {
      const matches = matchFacts(myFacts, a).sort((x, y) => weight(y, room) - weight(x, room));
      return { attendee: a, matches, score: matches.reduce((s, m) => s + weight(m, room), 0) };
    })
    .sort((x, y) => y.score - x.score || x.attendee.name.localeCompare(y.attendee.name));
}
