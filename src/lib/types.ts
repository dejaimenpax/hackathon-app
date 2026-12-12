import type { Phase } from "./phase";

export type Category = "evento" | "origen" | "vivido" | "viaje" | "hobby" | "estudios" | "otro";

export interface Fact {
  id: string;
  category: Category;
  label: string;
  year?: number | null;
  detail?: string;
  visible: boolean;
  source?: "usuario" | "claude" | "dataset" | "sintetico";
  /** De dónde salió un dato del borrador: "Inscripción", "LinkedIn" o "GitHub". */
  from?: string;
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
  // Solo en el servidor (nunca se envían tal cual):
  token?: string;
  consentAt?: string | null;
  /** Datos previos encontrados ("Hemos encontrado esto de ti"): nadie los ve hasta que la persona los confirma. */
  draft?: Fact[];
  points?: number;
  /** Ids de las personas con las que ha confirmado un encuentro. */
  met?: string[];
  lastSeen?: number;
  onboarded?: boolean;
  /** Solo en el servidor: lo que rellenó al inscribirse en Luma y lo que se sabe de su LinkedIn y GitHub (simulado). */
  registration?: Registration;
  /** «¿Confirmas que vas?»: sí (confirmed) o «No puedo ir» (dropped: deja de aparecer y libera su pareja). */
  confirmed?: boolean;
  dropped?: boolean;
  /** Apuntado al próximo evento del organizador; visible: que lo vean las personas que ha conocido. */
  nextEvent?: { joined: boolean; visible: boolean };
}

export interface Registration {
  submittedAt: string;
  answers: { q: string; a: string }[];
  linkedin?: {
    url: string; headline: string; location: string;
    education: { school: string; city: string; degree: string; from: number; to: number | null }[];
    experience: { title: string; company: string; city: string; from: number; to: number | null }[];
    volunteering: { role: string; org: string; year: number }[];
    languages: string[];
  };
  github?: { url: string; location: string; repos: { name: string; description: string }[] };
}

/** Lo único que se ve de otra persona antes de la aceptación mutua. */
export interface Card {
  id: string;
  name: string;
  photo: string;
  hint: string;
  badges: string[];
}

export interface Me {
  id: string;
  name: string;
  photo: string;
  facts: Fact[];
  draft: Fact[];
  /** Ha terminado el onboarding. */
  ready: boolean;
  points: number;
  badges: string[];
  meetings: number;
  raffle: boolean;
  prize: string;
}

export interface EventInfo {
  code: string;
  name: string;
  organizer: string;
  date: string;
  venue: string;
  city?: string;
  prize?: string;
  /** Fase del evento (la guarda el servidor). Sin fase = "antes". */
  phase?: Phase;
}

export const CATEGORIES: Record<Category, { emoji: string; title: string; verb: string }> = {
  evento: { emoji: "🎟️", title: "Eventos", verb: "Estuvo en" },
  origen: { emoji: "🏡", title: "Origen", verb: "Es de" },
  vivido: { emoji: "🌍", title: "Ha vivido en", verb: "Vivió en" },
  viaje: { emoji: "✈️", title: "Viajes", verb: "Viajó a" },
  hobby: { emoji: "🎯", title: "Aficiones", verb: "Le gusta" },
  estudios: { emoji: "🎓", title: "Estudios", verb: "" },
  otro: { emoji: "✨", title: "Otros", verb: "" },
};
