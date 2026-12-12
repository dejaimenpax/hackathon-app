import type { Attendee, EventInfo } from "../../shared/domain.ts";

/**
 * Puerto de persistencia. Las rutas solo conocen esta interfaz, así que cambiar
 * el JSON por SQLite, Postgres o una API externa es escribir otra implementación.
 * Los asistentes se devuelven completos (con `work`): filtrar es cosa de server/privacy.ts.
 */
export interface Store {
  getEvent(code: string): Promise<EventInfo | undefined>;
  saveEvent(event: EventInfo): Promise<EventInfo>;
  listAttendees(eventCode: string): Promise<Attendee[]>;
  /** Crea o sustituye entero al asistente con ese id dentro del evento. */
  upsertAttendee(attendee: Attendee): Promise<Attendee>;
  /** Vuelve a los datos de demo. */
  reset(): Promise<void>;
}
