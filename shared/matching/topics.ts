import type { Attendee, Category } from "../domain.ts";
import { normalize } from "./normalize.ts";

export interface RoomTopic {
  /** Clave canónica (normalize). */
  key: string;
  /** Label tal como lo escribió la primera persona. */
  label: string;
  category: Category;
  /** Personas distintas que lo comparten. */
  count: number;
}

/**
 * Lo que más se repite en una sala: cada fact visible cuenta una vez por persona.
 * Los sitios se agrupan aunque la categoría difiera (ser de Londres y haber vivido allí es el mismo tema).
 */
export function roomTopics(attendees: Attendee[], min = 2): RoomTopic[] {
  const topics = new Map<string, RoomTopic & { ids: Set<string> }>();
  for (const a of attendees)
    for (const f of a.facts) {
      if (!f.visible) continue;
      const key = normalize(f.label);
      if (!key) continue;
      const t = topics.get(key) ?? { key, label: f.label, category: f.category, count: 0, ids: new Set<string>() };
      t.ids.add(a.id);
      t.count = t.ids.size;
      topics.set(key, t);
    }
  return [...topics.values()]
    .filter((t) => t.count >= min)
    .sort((x, y) => y.count - x.count || x.label.localeCompare(y.label))
    .map(({ ids: _ids, ...t }) => t);
}
