// Modelo de dominio compartido por cliente y servidor. Sin dependencias: solo tipos y constantes.

export type Category = "evento" | "origen" | "vivido" | "viaje" | "hobby" | "estudios" | "otro";

export interface Fact {
  id: string;
  category: Category;
  label: string;
  year?: number | null;
  detail?: string;
  visible: boolean;
  /** Curiosidad que invita a acercarse; la elige Claude en el onboarding. */
  fun?: boolean;
  /** "nova": propuesto a partir del perfil público (Nova Recruiter) y aprobado por la persona. */
  source?: "usuario" | "claude" | "dataset" | "sintetico" | "nova";
}

export interface Attendee {
  id: string;
  eventCode: string;
  name: string;
  photo: string;
  facts: Fact[];
  seed?: boolean;
  demoMe?: boolean;
  /** Solo en el servidor: datos profesionales para el buscador. Nunca se envían al cliente. */
  work?: Record<string, string>;
  /** Permisos aceptados en el onboarding. Tampoco se envían a otros asistentes. */
  consent?: { coincide: true; host: string; shareBack: boolean; at: string };
}

export interface EventInfo {
  code: string;
  name: string;
  organizer: string;
  date: string;
  venue: string;
  city?: string;
  /** Sitios físicos del evento con etiqueta NFC o QR. */
  zones?: Zone[];
}

/** Sitio físico del evento. Su etiqueta (NFC o QR) abre #/e/<evento>/zona/<id>. */
export interface Zone {
  id: string;
  name: string;
  /** Cómo encontrarlo en el local. */
  hint?: string;
  /** Buen sitio para proponer quedadas en la pantalla de la sala. */
  meetingPoint?: boolean;
}

/**
 * De dónde viene una señal de presencia. Cada sensor nuevo (balizas BLE, torniquetes…) es un valor más;
 * "demo" es la gente simulada del evento de demostración.
 */
export type PresenceSource = "nfc" | "qr" | "manual" | "demo";
export const PRESENCE_SOURCES: PresenceSource[] = ["nfc", "qr", "manual", "demo"];

/** Alguien está ahora en una zona. Caduca sola: nadie tiene que acordarse de "salir". */
export interface Presence {
  attendeeId: string;
  zoneId: string;
  source: PresenceSource;
  since: string;
  expiresAt: string;
}

export const CATEGORIES: Record<Category, { emoji: string; title: string; verb: string }> = {
  evento: { emoji: "🎟️", title: "Eventos", verb: "Estuvo en" },
  origen: { emoji: "🏡", title: "Origen", verb: "Es de" },
  vivido: { emoji: "🌍", title: "Ha vivido en", verb: "Vivió en" },
  viaje: { emoji: "✈️", title: "Viajes", verb: "Viajó a" },
  hobby: { emoji: "🎯", title: "Aficiones", verb: "Le gusta" },
  estudios: { emoji: "🎓", title: "Estudios", verb: "" },
  otro: { emoji: "✨", title: "Curiosidades", verb: "" },
};
