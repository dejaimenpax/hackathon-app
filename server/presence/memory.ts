import type { Presence } from "../../shared/domain.ts";
import type { PresenceTracker } from "./types.ts";

/**
 * Presencia en memoria con caducidad. No se guarda en disco a propósito: es un dato efímero
 * y sensible (dónde está alguien), así que al reiniciar el servidor se olvida.
 */
export function createMemoryPresence({ ttlMs, now = () => Date.now() }: { ttlMs: number; now?: () => number }): PresenceTracker {
  const byEvent = new Map<string, Map<string, Presence>>();
  const room = (code: string) => {
    let m = byEvent.get(code);
    if (!m) byEvent.set(code, (m = new Map()));
    return m;
  };
  const alive = (p: Presence) => Date.parse(p.expiresAt) > now();

  return {
    async checkIn(eventCode, attendeeId, zoneId, source) {
      const t = now();
      const p: Presence = { attendeeId, zoneId, source, since: new Date(t).toISOString(), expiresAt: new Date(t + ttlMs).toISOString() };
      room(eventCode).set(attendeeId, p);
      return p;
    },
    async checkOut(eventCode, attendeeId) {
      const m = room(eventCode);
      const was = m.get(attendeeId);
      m.delete(attendeeId);
      return !!was && alive(was);
    },
    async list(eventCode) {
      const m = room(eventCode);
      for (const [id, p] of m) if (!alive(p)) m.delete(id);
      return [...m.values()];
    },
  };
}
