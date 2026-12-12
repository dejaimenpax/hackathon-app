export type Category = "evento" | "origen" | "vivido" | "viaje" | "hobby" | "estudios" | "otro";

export interface Fact {
  id: string;
  category: Category;
  label: string;
  year?: number | null;
  detail?: string;
  visible: boolean;
  source?: "usuario" | "claude" | "dataset" | "sintetico";
}

/** De dónde sale un dato: del kit de Nova, generado para la demo, dicho por la persona o extraído por Claude. */
export type Source = "dataset" | "sintetico" | "usuario" | "claude";

/** Qué comparte cada asistente. Lo que está apagado no se usa para emparejar ni se enseña a nadie. */
export interface Consent {
  /** Perfil profesional (LinkedIn): rol, sector, trayectoria, historial y red de contactos. */
  linkedin: boolean;
  /** Datos de la inscripción en Luma: ciudad. */
  luma: boolean;
  /** Respuestas de la conversación con Coincide: qué busca, en qué ayuda, empresas que le interesan. */
  chat: boolean;
  /** Datos personales para coincidencias: sitios, eventos, aficiones. */
  personal: boolean;
  /** Recibir mensajes de quien Coincide te recomienda o de quien ya has saludado. */
  messages: boolean;
  /** Aparecer con mi nombre en el mapa de la sala del organizador. Apagado por defecto. */
  mapName: boolean;
}

/** Mensaje 1 a 1 entre invitados de un evento. */
export interface ChatMessage {
  id: string;
  eventCode: string;
  from: string;
  to: string;
  text: string;
  at: string;
  /** Respuesta interpretada para la demo (la otra persona no está). */
  simulated?: boolean;
  via?: "claude" | "reglas";
}

export interface Job {
  empresaId: string;
  empresa: string;
  puesto: string;
  inicio: string;
  fin: string;
  actual: boolean;
}

/** Perfil profesional. En producción vendría de LinkedIn; en la demo sale del kit. */
export interface Pro {
  kitId?: string;
  rol: string;
  sector: string;
  area: string;
  seniority?: string;
  trayectoria?: string;
  historial: Job[];
  source: Source;
}

/** Lo que busca y lo que ofrece (conversación). Valores canónicos del kit (P10, P22, P23). */
export interface Intent {
  objetivos: string[];
  busca: string;
  puedeAyudar: string[];
  temaMentoria: string;
  contratando: string;
  empresasObjetivo: { id?: string; nombre: string }[];
  sectoresInteres: string[];
  queLeHaceContestar?: string;
  source: Source;
}

export interface Attendee {
  id: string;
  eventCode: string;
  name: string;
  photo: string;
  facts: Fact[];
  seed?: boolean;
  demoMe?: boolean;
  consent?: Consent;
  luma?: { ciudad: string; source?: Source };
  pro?: Pro;
  intent?: Intent;
  /** Pista para encontrarle en la sala, si la ha querido dar. */
  findHint?: string;
  /** Código de 4 cifras para confirmar un encuentro. Solo lo ve su dueño. */
  meetCode?: string;
  points?: number;
}

export type ReasonKind =
  | "empresa_objetivo" | "puente_empresa" | "contrata" | "selecciona" | "mentoria" | "entrevistas"
  | "afinidad" | "clientes" | "socios" | "inversion" | "talento" | "sector" | "ciudad"
  | "camino_calido" | "reconectar" | "coincidieron";

/** Un motivo profesional, con sus puntos fijos y el dato que lo justifica. */
export interface Reason {
  kind: ReasonKind;
  puntos: number;
  /** Para la lista de la sala: necesidades y ofertas, sin cargo ni empresa de la otra persona. */
  corto: string;
  /** Para la ficha: puede nombrar la empresa (solo si las dos personas comparten su LinkedIn). */
  texto: string;
}

export interface SharedFact {
  text: string;
  label: string;
  category: Category;
  strong: boolean;
  score: number;
}

/** Una persona propuesta, con el desglose de su puntuación. */
export interface MatchView {
  id: string;
  score: number;
  proPoints: number;
  personalPoints: number;
  reciprocity: number;
  reasons: Reason[];
  reverse: Reason[];
  shared: SharedFact[];
  met: boolean;
}

/** Recomendación: algún motivo (profesional o en común) y al menos 25 puntos. Proponemos como mucho 12 por persona. */
export const RECO = { min: 25, max: 12 };
export const isRecommended = (m: MatchView) => (m.reasons.length > 0 || m.shared.length > 0) && m.score >= RECO.min;

export interface Why {
  porque: string;
  frase: string;
  via: "claude" | "reglas";
}

export const P10 = [
  "Cambiar de trabajo", "Aprender de gente de mi sector", "Encontrar mentor/a", "Conseguir clientes",
  "Conocer gente en mi ciudad", "Preparar entrevistas con alguien de dentro", "Ganar visibilidad", "Cambiar de sector",
  "Encontrar proveedores o partners", "Encontrar cofundador/a o socios", "Contratar talento", "Levantar inversión",
  "Mudarme de ciudad o país", "Volver al mercado laboral",
] as const;
export const P22 = [
  "Mentoría en mi campo", "Presentar a gente de mi red", "Revisar CV, portfolio o perfil", "Preparar entrevistas",
  "Dar trabajo o encargos", "Invertir o asesorar a startups",
] as const;
export const P23 = ["No", "No decido yo, pero influyo", "Sí, ahora mismo", "Sí, en los próximos 6 meses"] as const;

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
  otro: { emoji: "✨", title: "Otros", verb: "" },
};
