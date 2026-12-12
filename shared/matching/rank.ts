import type { Attendee, Fact } from "../domain.ts";
import { matchFacts } from "./match.ts";

/** Ordena a los demás asistentes por puntuación total de coincidencias (y por nombre si empatan). */
export function rankAttendees(myFacts: Fact[], others: Attendee[]) {
  return others
    .map((a) => {
      const matches = matchFacts(myFacts, a);
      return { attendee: a, matches, score: matches.reduce((s, m) => s + m.score, 0) };
    })
    .sort((x, y) => y.score - x.score || x.attendee.name.localeCompare(y.attendee.name));
}
