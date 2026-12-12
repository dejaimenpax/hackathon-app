// Quedadas por tema en los puntos de encuentro. Las usan la pantalla de la sala y el plan de cada persona.
import type { Zone } from "../shared/domain.ts";
import type { RoomTopic } from "../shared/matching/index.ts";

const HALF_HOUR = 30 * 60_000;

/** Quedadas por tema: se reparten entre los puntos de encuentro, a la próxima media hora y escalonadas. */
export function meetups(topics: RoomTopic[], zones: Zone[], now = Date.now()) {
  const spots = zones.filter((z) => z.meetingPoint);
  if (!spots.length) return [];
  const first = Math.ceil((now + 10 * 60_000) / HALF_HOUR) * HALF_HOUR; // al menos 10 minutos para llegar
  return topics.map((t, i) => ({
    label: t.label,
    category: t.category,
    count: t.count,
    zone: { id: spots[i % spots.length].id, name: spots[i % spots.length].name },
    at: new Date(first + Math.floor(i / spots.length) * HALF_HOUR).toISOString(),
  }));
}

