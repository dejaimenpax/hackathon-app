import { CATEGORIES, type Attendee, type Category } from "@shared/domain";
import { normalize } from "@shared/matching";

// Lista base de sugerencias por categoría (se mezcla con lo que ya hay en la sala).
export const DEFAULTS: Partial<Record<Category, string[]>> = {
  evento: ["Mutua Madrid Open", "Mad Cool", "Mobile World Congress", "South Summit", "Web Summit Lisboa", "Maratón de Madrid", "Primavera Sound", "Final de la Champions en Madrid", "Sanfermines"],
  hobby: ["Pádel", "Running", "Escalada", "Yoga", "Montañismo", "Surf", "Ciclismo de carretera", "Ajedrez", "Cerámica", "Guitarra"],
  viaje: ["Japón", "Camino de Santiago", "Nueva York", "Islandia", "México", "Tailandia", "Marruecos"],
  vivido: ["Londres", "Reino Unido", "Berlín", "París", "Nueva York", "Barcelona", "Lisboa"],
};

/** Sugerencias: lo más repetido entre los asistentes del evento + la lista base, sin duplicados, máx. 10. */
export function buildSuggestions(attendees: Attendee[]): Partial<Record<Category, string[]>> {
  const out: Partial<Record<Category, string[]>> = {};
  for (const cat of Object.keys(CATEGORIES) as Category[]) {
    const counts = new Map<string, { label: string; n: number }>();
    for (const a of attendees) for (const f of a.facts) if (f.category === cat) {
      const k = normalize(f.label);
      counts.set(k, { label: f.label, n: (counts.get(k)?.n ?? 0) + 1 });
    }
    const popular = [...counts.values()].sort((a, b) => b.n - a.n).map((x) => x.label);
    const merged = [...popular, ...(DEFAULTS[cat] ?? [])];
    out[cat] = merged.filter((l, i) => merged.findIndex((m) => normalize(m) === normalize(l)) === i).slice(0, 10);
  }
  return out;
}
