// Tipos compartidos entre el servidor (Express) y la web (React).

export type Persona = {
  id: string;
  nombre: string;
  genero: string;
  edad: string;
  ciudad: string;
  area: string;
  sector: string;
  rol: string;
  seniority: string;
  anos: number;
  formacion: string;
  trayectoria: string;
  situacion: string;
  situacionDetalle: string;
  reto: string;
  objetivos: string[];
  buscaConexiones: string;
  frustracion: string;
  herramientaIdeal: string;
  comodidadNetworking: number;
  puedeAyudar: string[];
  temaMentoria: string;
  queLeHaceContestar: string;
  empresasObjetivo: string[];
  idioma: string;
  contratando: string;
  historial: { puesto: string; empresa: string; inicio: string; fin: string | null; actual: boolean }[];
};

export type Empresa = {
  id: string;
  nombre: string;
  descripcion: string;
  area: string;
  tamano: string;
  ciudad: string;
  tipo: string;
  cohorte: string[];
  relaciones: { a: string; b: string; tipo: string; cercania: string }[];
  paresPosibles: number;
};

export type Stats = {
  personas: number;
  relaciones: number;
  empresasFicticias: number;
  contratanAhora: number;
  contratan6m: number;
  influyen: number;
  contratanConQueja: number;
  contratanConQuejaIds: string[];
  quierenCambiar: number;
  quierenCambiarTrabajo: number;
  prepararEntrevistas: number;
  conEmpresasObjetivo: number;
  empresasConCohorte3: number;
  pagaria: Record<string, number>;
  comodidadBaja: number;
};

export type Fuente = "claude" | "respaldo";

export type Npc = { id: string; nombre: string; cargo: string; estilo: string };

export type TipoEvento = "inicio" | "peticion" | "cliente" | "cambio" | "recordatorio" | "cierre";

export type EventoGuion = {
  id: string;
  minuto: number;
  de: string; // id del PNJ
  tipo: TipoEvento;
  titulo: string; // resumen corto para el aviso
  texto: string; // mensaje completo en el canal
  requisitoNuevo: string | null;
};

export type Escenario = {
  generadoPor: Fuente;
  empresaId: string;
  rol: string;
  cultura: { resumen: string; valores: string[] };
  proyecto: { nombre: string; contexto: string };
  cliente: { nombre: string; empresa: string; cargo: string; situacion: string };
  entregable: { titulo: string; descripcion: string; requisitos: string[] };
  plazoMin: number;
  npcs: Npc[];
  eventos: EventoGuion[];
  dimensiones: { id: string; nombre: string; queObservar: string }[];
};

export type Autor = { tipo: "humano" | "agente" | "npc" | "sistema"; id: string; nombre: string };

export type Mensaje = {
  id: string;
  minuto: number;
  autor: Autor;
  texto: string;
  fuente: Fuente | "humano" | "guion";
  eventoId?: string;
  enCurso?: boolean;
};

export type EstadoSala = "en_curso" | "pausada" | "entregada" | "tiempo_agotado" | "evaluando" | "cerrada";

export type Evidencia = { cita: string; minuto: number | null; verificada: boolean; comentario: string };

export type InformeCandidato = {
  id: string;
  nombre: string;
  puntuaciones: { dimension: string; nota: number; evidencias: Evidencia[] }[];
  fortalezas: string[];
  riesgos: string[];
  recomendacion: "avanzar" | "dudas" | "no_avanzar";
  justificacion: string;
  senales: { mensajes: number; reaccionMediaMin: number | null; eventosRespondidos: number; eventosTotales: number; menciones: number };
};

export type Conexion = {
  conId: string;
  nombre: string;
  porQue: string;
  enComun: string[];
  borradorMensaje: string;
};

export type InformeCohorte = { id: string; nombre: string; comoTrabajaste: string; conexiones: Conexion[] };

export type Informe = {
  generadoPor: Fuente;
  modelo: string | null;
  resumen: string;
  candidatos: InformeCandidato[];
  cohortes: InformeCohorte[];
  cohorteFuente: Fuente;
  relacionesAntes: number;
  creadoEn: string;
};

export type Participante = { id: string; nombre: string; tipo: "humano" | "agente"; rol: string };

export type SalaPublica = {
  id: string;
  empresa: { id: string; nombre: string; descripcion: string; tamano: string };
  rol: string;
  escenario: Escenario;
  participantes: Participante[];
  estado: EstadoSala;
  minuto: number;
  msPorMinuto: number;
  eventosLanzados: string[];
  mensajes: Mensaje[];
  borrador: string;
  entregadoMin: number | null;
  informe: Informe | null;
  respaldo: boolean;
  uso: { llamadas: number; respaldo: number; tokensEntrada: number; tokensSalida: number; tokensCache: number; costeUsd: number };
  esDemo: boolean;
};

export type EventoSSE =
  | { tipo: "estado"; sala: SalaPublica }
  | { tipo: "mensaje"; mensaje: Mensaje }
  | { tipo: "delta"; id: string; texto: string }
  | { tipo: "fin_mensaje"; mensaje: Mensaje }
  | { tipo: "escribiendo"; nombres: string[] }
  | { tipo: "evento"; evento: EventoGuion; de: string }
  | { tipo: "reloj"; minuto: number; estado: EstadoSala }
  | { tipo: "borrador"; texto: string };
