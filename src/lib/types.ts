export type Category = "evento" | "origen" | "vivido" | "viaje" | "hobby" | "estudios" | "trabajo" | "tema" | "otro";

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
  /** Código de 4 cifras para confirmar que habéis hablado. Solo lo ve su dueño. */
  pin?: string;
  /** No quiere que le busquen en la sala. */
  noFind?: boolean;
  /** Permisos aceptados en el onboarding. Tampoco se envían a otros asistentes. */
  consent?: { coincide: true; host: string; keep: boolean; share?: Record<string, boolean>; at: string };
}

/** Algo en lo que habéis quedado. owner: quién lo hace, desde el punto de vista de quien escribe la nota. */
export interface Step {
  id: string; text: string; owner: "me" | "other" | "both"; due: string; done: boolean;
  /** El mismo paso escrito para la otra persona. Le llega si le toca a ella o a los dos. */
  theirs?: string;
  /** La otra persona lo ha eliminado de su perfil. */
  dropped?: boolean;
  /** Solo en el servidor: la otra persona lo ha dejado para otro día. */
  theirDue?: string;
}
export interface Note { summary: string; topics: string[]; steps: Step[] }
export interface Meeting { eventCode: string; ids: [string, string]; at: string; notes: Record<string, Note> }
export interface Talked { id: string; name: string; photo: string; at: string; common: string; note: Note | null;
  /** Pasos que ha apuntado la otra persona y te tocan, ya escritos para ti. */
  received: Step[] }
export interface Reminder extends Step { personId: string; name: string; photo: string; late: boolean; received: boolean }
export interface PeopleResponse { pin: string; points: number; people: Talked[]; reminders: Reminder[] }

/** Alguien busca a alguien en el evento. "declined" solo lo sabe el servidor. */
export interface Search { /** Ya se han encontrado; falta que hablen y lo confirmen con el código. */ together?: boolean; eventCode: string; from: string; to: string; at: string; status: "pending" | "accepted" | "declined"; messages: FindMsg[] }
interface FindMsg { from: string; at: string; text: string; simulated?: boolean }
/** Una búsqueda vista desde mi lado. */
export interface Finding { person: { id: string; name: string; photo: string }; common: string; sent: boolean; status: "waiting" | "accepted" | "expired"; typing: boolean; together: boolean; messages: (Omit<FindMsg, "from"> & { mine: boolean })[] }

/** Puntos por persona: confirmar con su código, contar de qué hablasteis y cumplir al menos un paso. */
export const POINTS = { meet: 10, note: 5, step: 5 };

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
  trabajo: { emoji: "🏢", title: "Ha trabajado en", verb: "Ha trabajado en" },
  tema: { emoji: "💬", title: "Hablaría horas de", verb: "Hablaría horas de" },
  otro: { emoji: "✨", title: "Curiosidades", verb: "" },
};

/** Lo que ve quien aún no se ha apuntado: recuentos de temas con 3 personas o más. */
export type PreviewKind = "area" | "gusto" | "vivido" | "evento" | "viaje";
export interface Preview { people: number; topics: { key: string; kind: PreviewKind; label: string; n: number }[] }

/** Lo que ve quien organiza. Todo son recuentos: sin nombres ni identificadores. */
export interface Insights {
  people: number; withMatch: number; pairs: number;
  /** Parejas que ya se conocían antes del evento, y gente que no conocía a nadie. */
  known: number; alone: number;
  talks: number; live: number; simulated: number; fresh: number; met: number;
  /** Encuentros entre gente de grupos distintos del mapa. */
  crossed: number;
  noted: number; steps: number; done: number;
  hours: { at: string; n: number }[];
  /** waiting: de esa gente, quién no ha hablado aún con nadie. */
  topics: { label: string; people: number; waiting: number }[];
  map: { groups: { label: string; n: number; met: number }[]; nodes: { g: number; met: boolean }[]; before: [number, number][]; possible: [number, number][]; now: [number, number][] };
}
