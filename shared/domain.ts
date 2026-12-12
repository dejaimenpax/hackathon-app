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
  source?: "usuario" | "claude" | "dataset" | "sintetico";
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
