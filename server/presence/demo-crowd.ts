import type { Presence, Zone } from "../../shared/domain.ts";
import type { Store } from "../store/types.ts";
import type { PresenceTracker } from "./types.ts";

/** Hash FNV-1a: reparte a la gente de forma estable sin guardar estado. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Gente simulada para la demo: los asistentes del seed (`seed: true`) "se mueven" entre zonas
 * cada `slotMs` de forma determinista, y algunos no están en ninguna. Las presencias reales
 * (de quien ficha de verdad) siempre ganan. Nunca simula a personas reales.
 */
export function withDemoCrowd(real: PresenceTracker, { store, slotMs, now = () => Date.now() }: { store: Store; slotMs: number; now?: () => number }): PresenceTracker {
  async function simulated(eventCode: string): Promise<Presence[]> {
    const ev = await store.getEvent(eventCode);
    const zones: Zone[] = ev?.zones ?? [];
    if (!zones.length) return [];
    const slot = Math.floor(now() / slotMs);
    const since = new Date(slot * slotMs).toISOString();
    const expiresAt = new Date((slot + 1) * slotMs).toISOString();
    const out: Presence[] = [];
    for (const a of await store.listAttendees(eventCode)) {
      if (!a.seed) continue;
      const i = hash(`${a.id}:${slot}`) % (zones.length + 2); // los 2 últimos huecos = no está en ninguna zona
      if (i < zones.length) out.push({ attendeeId: a.id, zoneId: zones[i].id, source: "demo", since, expiresAt });
    }
    return out;
  }

  return {
    checkIn: (...args) => real.checkIn(...args),
    checkOut: (...args) => real.checkOut(...args),
    async list(eventCode) {
      const live = await real.list(eventCode);
      const ids = new Set(live.map((p) => p.attendeeId));
      return [...live, ...(await simulated(eventCode)).filter((p) => !ids.has(p.attendeeId))];
    },
  };
}
