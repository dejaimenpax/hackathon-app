// Formato común de "personas con las que coincides", listo para pintar en cualquier cliente o plataforma.
import type { Attendee, Category } from "../shared/domain.ts";
import { rankAttendees } from "../shared/matching/index.ts";
import { publicView } from "./privacy.ts";

export interface MatchCard {
  id: string;
  name: string;
  photo: string;
  common: { text: string; category: Category; detail?: string }[];
}

/** Las personas de `others` con las que `me` tiene algo en común, ordenadas. Pasa por publicView. */
export function matchCards(me: Attendee, others: Attendee[]): MatchCard[] {
  return rankAttendees(me.facts, others.filter((a) => a.id !== me.id).map(publicView))
    .filter((r) => r.matches.length)
    .map(({ attendee: a, matches }) => ({
      id: a.id, name: a.name, photo: a.photo,
      common: matches.map((m) => ({ text: m.text, category: m.theirs.category, detail: m.theirs.detail })),
    }));
}
