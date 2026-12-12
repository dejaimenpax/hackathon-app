// Modo de respaldo: escenario, respuestas y PNJ deterministas para que la demo nunca se rompa
// (sin clave, sin crédito o con fallo de la API). Todo lo que sale de aquí se marca como "respaldo".
import type { Empresa, Escenario, EventoGuion, Mensaje, Persona } from "../src/lib/types.ts";
import { familia } from "./seed.ts";

export const DIMENSIONES: Escenario["dimensiones"] = [
  { id: "impulso", nombre: "Impulso", queObservar: "Da el paso sin que se lo pidan, propone y empuja hacia la entrega." },
  { id: "liderazgo", nombre: "Liderazgo", queObservar: "Organiza al equipo, reparte trabajo, decide cuando hace falta." },
  { id: "resolucion", nombre: "Resolución de problemas", queObservar: "Entiende el problema real, propone soluciones concretas y priorizadas." },
  { id: "adaptabilidad", nombre: "Adaptabilidad", queObservar: "Reacciona bien al cambio de requisitos y al cliente enfadado." },
  { id: "comunicacion", nombre: "Comunicación", queObservar: "Escribe claro y breve, adapta el tono al cliente y al equipo." },
  { id: "colaboracion", nombre: "Colaboración", queObservar: "Ayuda a otros, reconoce aportaciones y construye sobre ideas ajenas." },
];

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = <T,>(arr: T[], seed: string) => arr[hash(seed) % arr.length];
const nombrePila = (n: string) => n.split(" ")[0];

type Sabor = { cliente: string; contacto: string; cargo: string; problema: string; entregable: string; req: string[]; cambio: string; reqNuevo: string; ayuda: string };

function sabor(empresa: Empresa, rol: string): Sabor {
  const f = familia(rol);
  if (f.includes("ingenieria") || f.includes("datos"))
    return {
      cliente: "Clínicas Aldaba",
      contacto: "Marta Ibarra",
      cargo: "Directora de operaciones",
      problema: "la integración con su sistema de citas falla desde la última versión y llevan dos días metiendo reservas a mano",
      entregable: "Diagnóstico y plan de corrección para Clínicas Aldaba",
      req: ["Causa probable del fallo, explicada para alguien no técnico", "Solución provisional para hoy mismo", "Plan de corrección definitivo con responsables y fechas"],
      cambio: "Otra cosa: mi dirección quiere saber cuántas reservas hemos perdido estos dos días. Necesito una cifra que pueda enseñar, aunque sea estimada.",
      reqNuevo: "Cifra estimada de reservas perdidas, con su método",
      ayuda: "¿alguien puede mirar los registros de errores de ayer por la tarde? Yo estoy en otra reunión",
    };
  if (f.includes("ventas"))
    return {
      cliente: "Grupo Varela Logística",
      contacto: "Andrés Varela",
      cargo: "Director general",
      problema: "está a punto de firmar con la competencia porque dice que nuestra propuesta es cara y genérica",
      entregable: "Propuesta revisada para Grupo Varela Logística",
      req: ["Qué le duele de verdad al cliente, en tres líneas", "Propuesta de valor adaptada a su caso", "Precio o fórmula con la que no perdamos dinero"],
      cambio: "Cambio de planes: mi comité se adelanta y solo tendrá diez minutos para leer vuestra propuesta. Lo quiero todo en una página.",
      reqNuevo: "Resumen ejecutivo que se lea en dos minutos",
      ayuda: "¿alguien puede buscar un caso de éxito parecido que podamos citar?",
    };
  return {
    cliente: "Hoteles Brisa",
    contacto: "Marta Ibarra",
    cargo: "Directora de operaciones",
    problema: `está muy molesta: el lanzamiento con ${empresa.nombre} va con retraso y su equipo no sabe usar la herramienta`,
    entregable: "Plan de rescate de la cuenta Hoteles Brisa",
    req: ["Diagnóstico de qué ha fallado, sin excusas", "Tres acciones para esta semana con responsable", "Mensaje de respuesta a Marta listo para enviar"],
    cambio: "Os añado algo: mi dirección quiere una cifra. Cuántos empleados usan ya la herramienta y cuántos deberían usarla. Sin eso no me aprueban seguir.",
    reqNuevo: "Cifra de adopción actual frente a la esperada",
    ayuda: "¿alguien puede preparar una lista de lo que hemos prometido y no hemos cumplido?",
  };
}

export function escenarioRespaldo(empresa: Empresa, rol: string): Escenario {
  const s = sabor(empresa, rol);
  const pepa = { id: "pepa", nombre: "Pepa Llorente", cargo: `Responsable del equipo en ${empresa.nombre}`, estilo: "Directa, cercana, con prisa." };
  const cliente = { id: "cliente", nombre: s.contacto, cargo: `${s.cargo}, ${s.cliente}`, estilo: "Educada pero muy molesta, quiere fechas y responsables." };
  const ev = (minuto: number, de: string, tipo: EventoGuion["tipo"], titulo: string, texto: string, requisitoNuevo: string | null = null): EventoGuion => ({
    id: `ev${minuto}`,
    minuto,
    de,
    tipo,
    titulo,
    texto,
    requisitoNuevo,
  });
  const pequena = /Pyme|Micro|Startup/i.test(empresa.tamano);
  return {
    generadoPor: "respaldo",
    empresaId: empresa.id,
    rol,
    cultura: {
      resumen: pequena
        ? `${empresa.nombre} (${empresa.descripcion.toLowerCase()}) es un equipo pequeño: se decide rápido, se escribe claro y nadie espera a que le asignen el trabajo.`
        : `${empresa.nombre} (${empresa.descripcion.toLowerCase()}) es una organización grande: se valora coordinar bien entre equipos, documentar las decisiones y cuidar la relación con el cliente.`,
      valores: pequena ? ["El cliente primero", "Decidir con datos", "Escribir claro y corto"] : ["Rigor", "Coordinación entre equipos", "Cuidar al cliente"],
    },
    proyecto: {
      nombre: `Cuenta ${s.cliente}`,
      contexto: `Primer día en el equipo de ${empresa.nombre}. ${s.cliente} es un cliente importante y ${s.problema}.`,
    },
    cliente: { nombre: s.contacto, empresa: s.cliente, cargo: s.cargo, situacion: s.problema },
    entregable: {
      titulo: s.entregable,
      descripcion: `Documento breve que el equipo envía a ${s.contacto} antes de que acabe la jornada.`,
      requisitos: s.req,
    },
    plazoMin: 180,
    npcs: [pepa, cliente],
    eventos: [
      ev(0, "pepa", "inicio", "Bienvenida y encargo", `¡Bienvenidos a vuestro primer día! Os pongo en contexto rápido: ${s.cliente} es una cuenta clave y ${s.problema}. Tenéis 3 horas para preparar «${s.entregable}». Organizaos como queráis, yo estaré entrando y saliendo.`),
      ev(18, "pepa", "peticion", "Pepa pide ayuda", `Perdonad que interrumpa: ${s.ayuda} Me vendría genial en los próximos 20 minutos.`),
      ev(50, "cliente", "cliente", "El cliente escribe enfadado", `Hola. Soy ${s.contacto}. Llevo dos semanas oyendo «lo estamos mirando». Necesito saber hoy quién es el responsable y qué va a pasar mañana por la mañana. Si no, escalo.`),
      ev(85, "cliente", "cambio", "Cambio de requisitos", s.cambio, s.reqNuevo),
      ev(118, "pepa", "peticion", "¿Quién lo presenta?", "Me acaban de confirmar llamada con el cliente a última hora. ¿Quién de vosotros la lleva? Decidlo entre vosotros y me avisáis."),
      ev(150, "pepa", "recordatorio", "Quedan 30 minutos", "Quedan 30 minutos. ¿Cómo vais? Pasadme lo que tengáis aunque no esté perfecto."),
      ev(172, "pepa", "cierre", "Cierre", "Hora de entregar. Gracias por el esfuerzo de hoy, de verdad."),
    ],
    dimensiones: DIMENSIONES,
  };
}

function experiencia(p: Persona) {
  const h = p.historial.at(-1);
  return h ? `${h.puesto.toLowerCase()} en ${h.empresa}` : p.rol.toLowerCase();
}

function fuerte(p: Persona) {
  const f = familia(p.rol);
  if (f.includes("cliente")) return "la conversación con el cliente";
  if (f.includes("ventas")) return "la parte comercial";
  if (f.includes("datos")) return "sacar los números";
  if (f.includes("ingenieria")) return "lo técnico";
  return "ordenar el plan";
}

/** Respuesta guionizada de un candidato-agente al último mensaje relevante del canal. */
export function respuestaAgenteRespaldo(p: Persona, disparo: Mensaje, esc: Escenario, turno: number, humano: string, usados: string[] = []): string {
  const seed = p.id + disparo.id + turno;
  const yo = fuerte(p);
  const exp = experiencia(p);
  const cliente = esc.cliente.nombre.split(" ")[0];
  const evento = esc.eventos.find((e) => e.id === disparo.eventoId);
  const tipo = evento?.tipo ?? (disparo.autor.tipo === "humano" ? "humano" : "agente");
  const opciones: Record<string, string[]> = {
    inicio: [
      `Hola a todos. Propongo repartirnos: yo me quedo con ${yo}, que es lo que más he hecho como ${exp}. ¿Alguien coge el diagnóstico?`,
      `Buenas. Antes de lanzarnos, ¿escribimos en dos líneas qué espera exactamente ${cliente}? Así no hacemos trabajo de más.`,
      `Hola. Yo puedo arrancar con ${yo}. Abro un borrador con los tres puntos del entregable y vamos rellenando.`,
    ],
    peticion: [
      `Pepa, me lo quedo yo. En unos 15 minutos te paso algo.`,
      `Lo puedo mirar yo, pero entonces alguien tendría que cubrir ${yo} mientras tanto. ¿Os parece?`,
      `Si nadie lo tiene, lo cojo. Cuando estuve como ${exp} hacíamos algo parecido.`,
    ],
    cliente: [
      `Ojo con el tono: ${cliente} no quiere explicaciones, quiere un nombre y una fecha. Propongo contestar en 10 minutos con un responsable y el plan de mañana.`,
      `Le contestaría ya, aunque sea corto: «Hoy tienes el plan y yo soy tu contacto». Y luego lo detallamos en el entregable.`,
      `Yo no prometería nada que no podamos cumplir mañana. Mejor una acción pequeña y segura que tres grandes.`,
    ],
    cambio: [
      `Vale, cambio de planes. Eso afecta al primer punto del entregable; lo reordeno para que la cifra salga arriba.`,
      `Para la cifra necesitaríamos datos que no tenemos todos. Propongo dar una estimación con el rango y explicar de dónde sale.`,
      `Ok. Prioricemos: primero la cifra que piden, luego el resto. Lo que no llegue lo marcamos como siguiente paso.`,
    ],
    recordatorio: [
      `Voy cerrando mi parte. ${humano ? `${humano}, ¿` : "¿"}puedes revisar que el mensaje al cliente se entiende sin contexto?`,
      `Mi parte está. Si queréis reviso el conjunto para que no se contradiga.`,
      `Me falta pulir un párrafo; en cinco minutos lo tenéis.`,
    ],
    cierre: [`Gracias, equipo. Ha estado bien trabajar así.`, `Gracias a todos, buen trabajo.`, `Entregado por mi parte. Gracias.`],
    humano: [
      `Me parece bien, ${humano}. Yo me encargo de ${yo} y lo dejo en el borrador.`,
      `De acuerdo con ${humano}. Añadiría una cosa: dejar claro quién es el responsable ante ${cliente}.`,
      `Buena idea. ¿Lo ponemos como primer punto del entregable?`,
    ],
    agente: [`Sumo a eso: dejemos claro quién hace qué.`, `Bien visto. Yo lo complemento con ${yo}.`, `De acuerdo.`],
  };
  const lista = opciones[tipo] ?? opciones.agente;
  const libres = lista.filter((t) => !usados.includes(t));
  return pick(libres.length ? libres : opciones.agente.filter((t) => !usados.includes(t)).concat(lista), seed);
}

export function respuestaNpcRespaldo(npcId: string, esc: Escenario, quien: string): string {
  if (npcId === "cliente")
    return `Gracias, ${quien}. Lo que necesito es un responsable con nombre y una fecha. Si me lo confirmáis hoy, espero a mañana.`;
  return `Genial, ${quien}. Adelante con eso y si os bloqueáis me escribís por aquí.`;
}
