// Tipos compartidos entre servidor (server/) y web (src/).

export interface Job {
  empresa_id: string;
  puesto: string;
  inicio: string;
  fin: string;
  actual: boolean;
}

export interface Person {
  id: string;
  nombre: string;
  genero: string;
  ciudad: string;
  sector: string;
  area: string;
  rol: string;
  seniority: string;
  anos: number;
  tipoEmpresa: string;
  trayectoria: string;
  cambios: string;
  situacion: string;
  situacionDetalle: string;
  canales: string[];
  reto: string;
  objetivos: string[];
  busca: string;
  frustracion: string;
  comodidad: number;
  puedeAyudar: string[];
  temaMentoria: string;
  contratando: string;
  queLeHaceContestar: string;
  empresasObjetivo: string[];
  historial: Job[];
  /** Perfil creado en la demo (no viene del kit). */
  custom?: boolean;
}

export interface Company {
  id: string;
  nombre: string;
  descripcion: string;
  area: string;
  tamano: string;
  ciudad: string;
}

export interface Relation {
  a: string;
  b: string;
  tipo: string;
  contexto: string;
  desde: number;
  ultimoContacto: string;
  cercania: string;
  confianza: string;
}

export interface EventInfo {
  id: string;
  nombre: string;
  lugar: string;
  fecha: string;
  tipo: string;
  asistentes: string[];
}

export interface Stats {
  personas: number;
  relaciones: number;
  vanAEventos: number;
  relacionesEnEventos: number;
  eventosDebiles: number;
  eventosPedirFavor: number;
  eventosSinContacto6m: number;
  nombranEmpresas: number;
  incomodos: number;
  recibenMensajesIA: number;
  pagarian: number;
}

export type ReasonKind =
  | "empresa_objetivo"
  | "puente_empresa"
  | "contrata"
  | "selecciona"
  | "mentoria"
  | "entrevistas"
  | "afinidad"
  | "clientes"
  | "socios"
  | "inversion"
  | "talento"
  | "ciudad"
  | "camino_calido"
  | "reconectar"
  | "coincidieron";

export interface Reason {
  kind: ReasonKind;
  puntos: number;
  texto: string;
  /** Empresa o persona que hace de puente, para dibujar el enlace. */
  puente?: string;
}

/** Vista pública de una persona del evento (lo que ve otro asistente). */
export interface Card {
  id: string;
  nombre: string;
  rol: string;
  area: string;
  ciudad: string;
  empresaActual: string | null;
  seniority: string;
  queLeHaceContestar: string;
  temaMentoria: string;
}

export interface Match {
  persona: Card;
  score: number;
  reasons: Reason[];
  /** Lo que la otra persona gana hablando contigo (presentación mutua). */
  reverse: Reason[];
}

export type Via = "claude" | "respaldo";

export interface Pitch {
  id: string;
  porque: string;
  frase: string;
  pista: string;
}

export interface SuggestionsResponse {
  event: EventInfo;
  me: Card & { objetivos: string[]; busca: string; empresasObjetivo: { id: string; nombre: string }[] };
  matches: (Match & { pitch: Pitch })[];
  via: Via;
  evaluados: number;
}

export interface Conversation {
  otherId: string;
  hablado: boolean;
  at?: string;
  notas?: string;
  mensaje?: string;
  mensajeVia?: Via;
  recordatorio?: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}
