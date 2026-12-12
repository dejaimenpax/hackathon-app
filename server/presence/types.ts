import type { Presence, PresenceSource } from "../../shared/domain.ts";

/**
 * Puerto de presencia física: quién está ahora en qué zona del evento.
 * Los sensores (pegatinas NFC, QR, balizas BLE, torniquetes…) solo llaman a checkIn;
 * el resto de la app lee list(). Cambiar a Redis o a un servicio de balizas es otra implementación.
 */
export interface PresenceTracker {
  /** Registra (o mueve) a una persona en una zona. Sustituye su presencia anterior. */
  checkIn(eventCode: string, attendeeId: string, zoneId: string, source: PresenceSource): Promise<Presence>;
  /** La persona dice que se va. Devuelve false si no estaba en ninguna zona. */
  checkOut(eventCode: string, attendeeId: string): Promise<boolean>;
  /** Presencias activas (sin caducar) del evento. */
  list(eventCode: string): Promise<Presence[]>;
}
