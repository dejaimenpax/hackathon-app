// Estado de cada sala en el servidor: reloj comprimido, guion de eventos, orquestador de turnos
// y difusión por SSE. Como el estado vive aquí y no en el navegador, abrir la sala a varios
// candidatos humanos reales solo exige identificar a cada uno al conectarse (siguiente paso).
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Response } from "express";
import type { Empresa, EventoGuion, EventoSSE, Mensaje, Participante, Persona, SalaPublica } from "../src/lib/types.ts";
import { MODELOS, mensajeStream } from "./claude.ts";
import { crearEscenario } from "./escenario.ts";
import { generarInforme } from "./informe.ts";
import { hash, respuestaAgenteRespaldo, respuestaNpcRespaldo } from "./respaldo.ts";
import { empresaPorId, norm, persona } from "./seed.ts";

const DURACION_REAL_MIN = Number(process.env.DURACION_REAL_MIN || 9); // 3 h simuladas en ~9 min
const MAX_MENSAJES_AGENTES = Number(process.env.MAX_MENSAJES_AGENTES || 36);
const MAX_MENSAJES_PNJ = 8;
const SILENCIO_MS = 35_000;
const MAX_PROACTIVOS = 5;
const DEMO_PATH = new URL("./data/demo-sesion.json", import.meta.url);

type Disparo = { mensaje: Mensaje; max: number; profundidad: number; proactivo?: boolean };

type Sala = SalaPublica & {
  inicioReal: number;
  pausadaEn: number | null;
  clientes: Set<Response>;
  cola: Disparo[];
  ocupada: boolean;
  msgsAgentes: number;
  msgsPnj: number;
  proactivos: number;
  ultimoMensajeReal: number;
  sinPublicoDesde: number | null;
};

const salas = new Map<string, Sala>();

export const horaSim = (min: number) => {
  const t = 9 * 60 + Math.floor(min);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

function publica(s: Sala): SalaPublica {
  const { inicioReal, pausadaEn, clientes, cola, ocupada, msgsAgentes, msgsPnj, proactivos, ultimoMensajeReal, sinPublicoDesde, ...pub } = s;
  return { ...pub, minuto: minutoActual(s) };
}

function minutoActual(s: Sala) {
  if (s.estado !== "en_curso") return s.minuto;
  return Math.min(180, (Date.now() - s.inicioReal) / s.msPorMinuto);
}

function emitir(s: Sala, ev: EventoSSE) {
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const c of s.clientes) c.write(data);
}
const emitirEstado = (s: Sala) => emitir(s, { tipo: "estado", sala: publica(s) });

export function obtener(id: string) {
  return salas.get(id);
}
export const salaPublica = (id: string) => {
  const s = salas.get(id);
  return s ? publica(s) : null;
};

function nueva(base: Omit<SalaPublica, "id"> & { id?: string }): Sala {
  const s: Sala = {
    ...base,
    id: base.id ?? randomUUID().slice(0, 8),
    inicioReal: Date.now() - base.minuto * base.msPorMinuto,
    pausadaEn: null,
    clientes: new Set(),
    cola: [],
    ocupada: false,
    msgsAgentes: base.mensajes.filter((m) => m.autor.tipo === "agente").length,
    msgsPnj: 0,
    proactivos: 0,
    ultimoMensajeReal: Date.now(),
    sinPublicoDesde: null,
  };
  salas.set(s.id, s);
  return s;
}

export async function crearSala(opts: { empresaId: string; rol: string; agentes: string[]; nombreHumano: string; respaldo: boolean }) {
  const empresa = empresaPorId(opts.empresaId) as Empresa;
  const agentes = opts.agentes.filter((id) => empresa.cohorte.includes(id)).slice(0, 4);
  const perfiles = agentes.map(persona);
  const { escenario, uso: usoEscenario } = opts.respaldo
    ? { escenario: (await import("./respaldo.ts")).escenarioRespaldo(empresa, opts.rol), uso: null }
    : await crearEscenario(empresa, opts.rol, perfiles);
  const participantes: Participante[] = [
    { id: "tu", nombre: opts.nombreHumano.trim() || "Tú", tipo: "humano", rol: `Candidato/a a ${opts.rol}` },
    ...perfiles.map((p) => ({ id: p.id, nombre: p.nombre, tipo: "agente" as const, rol: p.rol })),
  ];
  const s = nueva({
    empresa: { id: empresa.id, nombre: empresa.nombre, descripcion: empresa.descripcion, tamano: empresa.tamano },
    rol: opts.rol,
    escenario,
    participantes,
    estado: "pausada",
    minuto: 0,
    msPorMinuto: (DURACION_REAL_MIN * 60_000) / 180,
    eventosLanzados: [],
    mensajes: [],
    borrador: "",
    entregadoMin: null,
    informe: null,
    respaldo: opts.respaldo || escenario.generadoPor === "respaldo",
    uso: { llamadas: 0, respaldo: 0, tokensEntrada: 0, tokensSalida: 0, tokensCache: 0, costeUsd: 0 },
    esDemo: false,
  });
  if (usoEscenario) sumarUso(s, usoEscenario);
  return publica(s);
}

// ---------- Reloj ----------
export function iniciar(id: string) {
  const s = salas.get(id);
  if (!s || s.estado !== "pausada") return;
  s.inicioReal = Date.now() - s.minuto * s.msPorMinuto;
  s.estado = "en_curso";
  s.ultimoMensajeReal = Date.now();
  emitirEstado(s);
  tick(s);
}

export function pausar(id: string) {
  const s = salas.get(id);
  if (!s || s.estado !== "en_curso") return;
  s.minuto = minutoActual(s);
  s.estado = "pausada";
  emitirEstado(s);
}

/** Salta al siguiente evento del guion (control del presentador para la demo). */
export function avanzar(id: string) {
  const s = salas.get(id);
  if (!s || (s.estado !== "en_curso" && s.estado !== "pausada")) return;
  const sig = s.escenario.eventos.find((e) => !s.eventosLanzados.includes(e.id));
  if (!sig) return;
  s.minuto = Math.max(minutoActual(s), sig.minuto);
  s.inicioReal = Date.now() - s.minuto * s.msPorMinuto;
  if (s.estado === "pausada") {
    s.estado = "en_curso";
  }
  tick(s);
  emitirEstado(s);
}

let ultimoMinutoEmitido = new Map<string, number>();
const PAUSA_SIN_PUBLICO_MS = Number(process.env.PAUSA_SIN_PUBLICO_S ?? 60) * 1000; // 0 = nunca
function tick(s: Sala) {
  if (s.estado !== "en_curso") return;
  // Si nadie mira la sala durante un minuto, se pausa sola para no gastar llamadas.
  if (s.clientes.size > 0) s.sinPublicoDesde = null;
  else if (s.sinPublicoDesde == null) s.sinPublicoDesde = Date.now();
  else if (PAUSA_SIN_PUBLICO_MS > 0 && Date.now() - s.sinPublicoDesde > PAUSA_SIN_PUBLICO_MS) {
    s.sinPublicoDesde = null;
    pausar(s.id);
    console.log(`[sala ${s.id}] pausada: nadie conectado`);
    return;
  }
  const m = minutoActual(s);
  for (const ev of s.escenario.eventos) {
    if (!s.eventosLanzados.includes(ev.id) && ev.minuto <= m) lanzarEvento(s, ev);
  }
  if (Math.floor(m) !== ultimoMinutoEmitido.get(s.id)) {
    ultimoMinutoEmitido.set(s.id, Math.floor(m));
    emitir(s, { tipo: "reloj", minuto: m, estado: s.estado });
  }
  if (m >= 180) {
    s.minuto = 180;
    s.estado = "tiempo_agotado";
    sistema(s, "Se ha acabado el tiempo de la simulación.");
    emitirEstado(s);
    return;
  }
  // Si el canal lleva un rato en silencio, un candidato comenta cómo va (con límite).
  if (!s.ocupada && s.cola.length === 0 && Date.now() - s.ultimoMensajeReal > SILENCIO_MS && s.proactivos < MAX_PROACTIVOS) {
    const ultimo = s.mensajes.at(-1);
    if (ultimo) {
      s.proactivos++;
      encolar(s, { mensaje: ultimo, max: 1, profundidad: 1, proactivo: true });
    }
  }
}

setInterval(() => {
  for (const s of salas.values()) tick(s);
}, 500);

function lanzarEvento(s: Sala, ev: EventoGuion) {
  s.eventosLanzados.push(ev.id);
  const npc = s.escenario.npcs.find((n) => n.id === ev.de) ?? s.escenario.npcs[0];
  if (ev.requisitoNuevo && !s.escenario.entregable.requisitos.includes(ev.requisitoNuevo)) {
    s.escenario.entregable.requisitos.push(ev.requisitoNuevo);
  }
  const msg = publicar(s, {
    minuto: ev.minuto,
    autor: { tipo: "npc", id: npc.id, nombre: npc.nombre },
    texto: ev.texto,
    fuente: s.escenario.generadoPor,
    eventoId: ev.id,
  });
  emitir(s, { tipo: "evento", evento: ev, de: npc.nombre });
  // Lo pendiente de eventos anteriores ya no tiene sentido: se atiende lo nuevo (y lo que dijo el humano).
  s.cola = s.cola.filter((d) => d.mensaje.autor.tipo === "humano");
  if (ev.requisitoNuevo) emitirEstado(s);
  if (ev.tipo !== "cierre") encolar(s, { mensaje: msg, max: ev.tipo === "inicio" || ev.tipo === "cliente" ? 3 : 2, profundidad: 0 });
}

function publicar(s: Sala, m: Omit<Mensaje, "id">, id?: string): Mensaje {
  const msg: Mensaje = { id: id ?? randomUUID().slice(0, 8), ...m };
  s.mensajes.push(msg);
  s.ultimoMensajeReal = Date.now();
  emitir(s, { tipo: "mensaje", mensaje: msg });
  return msg;
}

function sistema(s: Sala, texto: string) {
  publicar(s, { minuto: minutoActual(s), autor: { tipo: "sistema", id: "sistema", nombre: "Día Uno" }, texto, fuente: "guion" });
}

// ---------- Humano ----------
export function mensajeHumano(id: string, texto: string) {
  const s = salas.get(id);
  if (!s || !["en_curso", "pausada", "entregada", "tiempo_agotado"].includes(s.estado)) return null;
  const yo = s.participantes[0];
  const msg = publicar(s, { minuto: minutoActual(s), autor: { tipo: "humano", id: yo.id, nombre: yo.nombre }, texto: texto.slice(0, 1200), fuente: "humano" });
  if (s.estado === "en_curso") {
    const pregunta = /\?|todos|equipo|alguien|chicos|gente/i.test(texto);
    encolar(s, { mensaje: msg, max: pregunta ? 2 : 1, profundidad: 0 });
  }
  return msg;
}

export function actualizarBorrador(id: string, texto: string) {
  const s = salas.get(id);
  if (!s || s.esDemo) return;
  s.borrador = texto.slice(0, 6000);
  emitir(s, { tipo: "borrador", texto: s.borrador });
}

export function entregar(id: string) {
  const s = salas.get(id);
  if (!s || !["en_curso", "pausada", "tiempo_agotado"].includes(s.estado)) return;
  s.minuto = minutoActual(s);
  s.entregadoMin = s.minuto;
  s.estado = "entregada";
  s.cola = [];
  sistema(s, `${s.participantes[0].nombre} ha entregado «${s.escenario.entregable.titulo}» a las ${horaSim(s.minuto)}.`);
  const pepa = s.escenario.npcs[0];
  publicar(s, {
    minuto: s.minuto,
    autor: { tipo: "npc", id: pepa.id, nombre: pepa.nombre },
    texto: "Recibido. Gracias, equipo: ha sido un primer día intenso. Os escribimos pronto.",
    fuente: "guion",
  });
  emitirEstado(s);
}

export async function cerrar(id: string) {
  const s = salas.get(id);
  if (!s || s.esDemo || s.estado === "evaluando") return;
  if (s.estado === "en_curso") s.minuto = minutoActual(s);
  s.estado = "evaluando";
  s.cola = [];
  emitirEstado(s);
  const { informe, uso } = await generarInforme(publica(s), s.respaldo);
  for (const u of uso) sumarUso(s, u);
  s.informe = informe;
  s.estado = "cerrada";
  emitirEstado(s);
}

function sumarUso(s: Sala, u: { entrada: number; salida: number; cache: number; costeUsd: number } | null) {
  if (!u) {
    s.uso.respaldo++;
    return;
  }
  s.uso.llamadas++;
  s.uso.tokensEntrada += u.entrada;
  s.uso.tokensSalida += u.salida;
  s.uso.tokensCache += u.cache;
  s.uso.costeUsd += u.costeUsd;
}

// ---------- Orquestador de turnos ----------
function encolar(s: Sala, d: Disparo) {
  s.cola.push(d);
  void procesar(s);
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pila = (n: string) => norm(n.split(" ")[0]);

function elegirHablantes(s: Sala, d: Disparo): string[] {
  const texto = norm(d.mensaje.texto);
  const agentes = s.participantes.filter((p) => p.tipo === "agente" && p.id !== d.mensaje.autor.id);
  const mencionados = agentes.filter((p) => new RegExp(`\\b${pila(p.nombre)}\\b`).test(texto)).map((p) => p.id);
  const recientes = s.mensajes.slice(-3).map((m) => m.autor.id);
  const ranking = agentes
    .filter((p) => !mencionados.includes(p.id))
    .map((p) => {
      const prof = persona(p.id);
      const habladas = s.mensajes.filter((m) => m.autor.id === p.id).length;
      // Más probable si: no ha hablado hace poco, ha hablado poco en total y se siente cómodo tomando la palabra.
      const score =
        (recientes.includes(p.id) ? -3 : 0) - habladas * 0.6 + (prof?.comodidadNetworking ?? 3) * 0.5 + (hash(p.id + d.mensaje.id) % 100) / 30;
      return { id: p.id, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.id);
  return [...mencionados, ...ranking].slice(0, Math.max(d.max, mencionados.length));
}

async function procesar(s: Sala) {
  if (s.ocupada) return;
  s.ocupada = true;
  try {
    while (s.cola.length && (s.estado === "en_curso" || s.estado === "pausada")) {
      const d = s.cola.shift()!;
      // Si el humano se dirige a Pepa o al cliente, contesta el PNJ.
      if (d.mensaje.autor.tipo === "humano" && s.msgsPnj < MAX_MENSAJES_PNJ) {
        const npc = s.escenario.npcs.find((n) => new RegExp(`\\b${pila(n.nombre)}\\b`).test(norm(d.mensaje.texto)));
        if (npc) {
          await espera(900);
          await hablarPnj(s, npc.id, d.mensaje);
        }
      }
      const hablantes = elegirHablantes(s, d);
      for (const [i, pid] of hablantes.entries()) {
        if (s.msgsAgentes >= MAX_MENSAJES_AGENTES || s.estado !== "en_curso") break;
        await espera(i === 0 ? 1200 : 2200);
        const m = await hablarAgente(s, pid, d.mensaje);
        // Una réplica entre candidatos como mucho, para que conversen entre ellos sin disparar el gasto.
        if (m && d.profundidad === 0 && i === 0 && hash(m.id) % 3 === 0) s.cola.push({ mensaje: m, max: 1, profundidad: 1 });
      }
    }
  } finally {
    s.ocupada = false;
  }
}

function transcript(s: Sala, max = 40) {
  return s.mensajes
    .slice(-max)
    .map((m) => {
      const p = s.participantes.find((x) => x.id === m.autor.id);
      const quien = m.autor.tipo === "npc" ? `${m.autor.nombre} (${s.escenario.npcs.find((n) => n.id === m.autor.id)?.cargo ?? ""})` : m.autor.tipo === "sistema" ? "[sistema]" : `${m.autor.nombre}${p ? ` (candidato/a)` : ""}`;
      return `[${horaSim(m.minuto)}] ${quien}: ${m.texto}`;
    })
    .join("\n");
}

function bloqueComun(s: Sala) {
  const e = s.escenario;
  return `Esto es una simulación de "primer día de trabajo" dentro de un proceso de selección de ${s.empresa.nombre} (${s.empresa.descripcion}) para el rol de ${s.rol}. Varios candidatos reales trabajan juntos en el canal #equipo durante 3 horas simuladas (de 09:00 a 12:00). Después la empresa los evaluará por lo que hagan y escriban aquí, y cada candidato recibirá sugerencias para seguir en contacto con los demás.

Cultura de la empresa (inventada para la simulación): ${e.cultura.resumen} Valores: ${e.cultura.valores.join(", ")}.
Proyecto: ${e.proyecto.nombre}. ${e.proyecto.contexto}
Cliente: ${e.cliente.nombre}, ${e.cliente.cargo} de ${e.cliente.empresa}. ${e.cliente.situacion}
Entregable: «${e.entregable.titulo}». ${e.entregable.descripcion}
Personas del canal:
${e.npcs.map((n) => `- ${n.nombre}: ${n.cargo}. Estilo: ${n.estilo}`).join("\n")}
${s.participantes.map((p) => `- ${p.nombre}: candidato/a${p.tipo === "agente" ? ` (hoy trabaja como ${p.rol})` : ""}`).join("\n")}

Cómo se escribe en el canal: mensajes de chat de trabajo en español de España, normalmente 1 o 2 frases y nunca más de 35 palabras. Sin emojis, sin markdown, sin listas, sin firmar. No empieces dando las gracias ni repitas lo que otro ya ha dicho: aporta algo nuevo (una idea, un dato, una decisión, una pregunta o un compromiso). Si de verdad no tienes nada nuevo que aportar, responde solo PASO.
Es una simulación: podéis dar por hecho que tenéis el acceso normal a las herramientas internas (CRM, tickets, paneles de uso, documentación). Si hace falta un dato concreto, puedes aportar uno verosímil y decir de dónde lo sacas. Responde solo con el texto de tu mensaje, sin tu nombre delante ni la hora.`;
}

function bloquePersona(p: Persona) {
  const hist = p.historial.map((h) => `${h.puesto} en ${h.empresa} (${h.inicio}–${h.actual ? "hoy" : h.fin ?? "?"})`).join("; ");
  const caracter =
    p.comodidadNetworking <= 2
      ? "Te cuesta tomar la iniciativa en grupo con desconocidos: escribes poco y con prudencia, pero cuando sabes de algo lo dices."
      : p.comodidadNetworking >= 4
        ? "Te sientes cómodo/a tomando la palabra y proponiendo."
        : "Participas con naturalidad, sin acaparar.";
  const idioma = p.idioma === "en" ? "\nRespondiste el cuestionario en inglés: escribes en español correcto pero sencillo y a veces se te escapa una palabra en inglés." : p.idioma === "ca" ? "\nTu lengua habitual es el catalán, pero en el canal escribes en castellano." : "";
  return `Interpretas a ${p.nombre}, uno de los candidatos. Es una persona real (con nombre cambiado); respeta su perfil:
- Ahora: ${p.rol} (${p.seniority}, ${p.anos} años de experiencia). Sector: ${p.sector}. Vive en ${p.ciudad}.
- Formación: ${p.formacion}
- Trayectoria: ${p.trayectoria}
- Últimos puestos: ${hist}
- Situación: ${p.situacionDetalle}
- Su reto profesional: ${p.reto}
- Así escribe cuando habla de su trabajo (no copies estas frases, imita el tono): «${p.frustracion}»
${caracter}${idioma}

Actúa como actuaría esta persona en su primer día: aporta desde lo que sabe hacer de verdad y no inventes experiencia que no tiene; si algo se le escapa, lo dice o pregunta. No es un candidato perfecto ni complaciente: si no está de acuerdo, lo dice con educación. Puede dirigirse a otros por su nombre y comprometerse con tareas concretas.`;
}

/** Quita nombre u hora que el modelo anteponga, corta en la última frase completa y detecta «PASO». */
function limpiar(t: string, nombre: string) {
  let x = t
    .replace(/^\[?\d{1,2}:\d{2}\]?\s*/, "")
    .replace(new RegExp(`^${nombre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(\\([^)]*\\))?\\s*:\\s*`), "")
    .replace(/\*\*/g, "")
    .trim();
  if (/^PASO\b/i.test(x) || x.length < 2) return "";
  if (!/[.!?»)]$/.test(x)) {
    const fin = Math.max(x.lastIndexOf(". "), x.lastIndexOf("? "), x.lastIndexOf("! "));
    if (fin > 40) x = x.slice(0, fin + 1);
  }
  return x;
}

async function hablarAgente(s: Sala, pid: string, disparo: Mensaje): Promise<Mensaje | null> {
  const p = persona(pid);
  const part = s.participantes.find((x) => x.id === pid)!;
  emitir(s, { tipo: "escribiendo", nombres: [part.nombre] });
  const id = randomUUID().slice(0, 8);
  const minuto = minutoActual(s);
  let empezado = false;
  let callado = false;
  let buffer = "";
  const base: Omit<Mensaje, "id"> = { minuto, autor: { tipo: "agente", id: pid, nombre: part.nombre }, texto: "", fuente: "claude", enCurso: true };
  const r = s.respaldo
    ? null
    : await mensajeStream({
        etiqueta: `agente ${pid}`,
        system: [
          { type: "text", text: bloqueComun(s), cache_control: { type: "ephemeral" } },
          { type: "text", text: bloquePersona(p) },
        ],
        usuario: `Canal #equipo hasta ahora:\n${transcript(s)}\n\nBorrador compartido del entregable:\n${s.borrador.trim() || "(vacío)"}\n\nSon las ${horaSim(minuto)}. Escribe ahora tu siguiente mensaje como ${p.nombre}, reaccionando sobre todo a: «${disparo.texto.slice(0, 300)}» (de ${disparo.autor.nombre}).`,
        maxTokens: 120,
        onDelta: (t) => {
          // Se espera a tener unas letras para no enseñar un «PASO».
          if (callado) return;
          if (!empezado) {
            buffer += t;
            if (buffer.trim().length < 6) return;
            if (/^\s*PASO/i.test(buffer)) {
              callado = true;
              return;
            }
            empezado = true;
            base.minuto = minutoActual(s);
            s.mensajes.push({ id, ...base });
            emitir(s, { tipo: "mensaje", mensaje: { id, ...base } });
            emitir(s, { tipo: "delta", id, texto: buffer });
            return;
          }
          emitir(s, { tipo: "delta", id, texto: t });
        },
      });
  sumarUso(s, r?.uso ?? null);
  let texto = r?.texto ?? "";
  // Limpieza por si el modelo antepone su nombre o la hora.
  texto = limpiar(texto, part.nombre);
  if (r && !texto) {
    // El agente ha pasado turno («PASO»): no publica nada.
    if (s.mensajes.some((m) => m.id === id)) {
      s.mensajes = s.mensajes.filter((m) => m.id !== id);
      emitir(s, { tipo: "estado", sala: publica(s) });
    }
    emitir(s, { tipo: "escribiendo", nombres: [] });
    return null;
  }
  const fuente = texto ? "claude" : "respaldo";
  if (!texto) {
    await espera(1400);
    if (s.estado !== "en_curso") {
      emitir(s, { tipo: "escribiendo", nombres: [] });
      return null;
    }
    base.minuto = minutoActual(s);
    const usados = s.mensajes.map((m) => m.texto);
    texto = respuestaAgenteRespaldo(p, disparo, s.escenario, s.msgsAgentes, s.participantes[0].nombre === "Tú" ? "" : s.participantes[0].nombre.split(" ")[0], usados);
  }
  s.msgsAgentes++;
  const final: Mensaje = { id, ...base, texto, fuente, enCurso: false };
  const idx = s.mensajes.findIndex((m) => m.id === id);
  if (idx >= 0) s.mensajes[idx] = final;
  else s.mensajes.push(final);
  s.ultimoMensajeReal = Date.now();
  emitir(s, { tipo: "fin_mensaje", mensaje: final });
  emitir(s, { tipo: "escribiendo", nombres: [] });
  return final;
}

async function hablarPnj(s: Sala, npcId: string, disparo: Mensaje) {
  const npc = s.escenario.npcs.find((n) => n.id === npcId)!;
  s.msgsPnj++;
  emitir(s, { tipo: "escribiendo", nombres: [npc.nombre] });
  const id = randomUUID().slice(0, 8);
  const minuto = minutoActual(s);
  const base: Omit<Mensaje, "id"> = { minuto, autor: { tipo: "npc", id: npc.id, nombre: npc.nombre }, texto: "", fuente: "claude", enCurso: true };
  let empezado = false;
  const r = s.respaldo
    ? null
    : await mensajeStream({
        etiqueta: `pnj ${npcId}`,
        system: [
          { type: "text", text: bloqueComun(s), cache_control: { type: "ephemeral" } },
          {
            type: "text",
            text: `Interpretas a ${npc.nombre}, ${npc.cargo}. Estilo: ${npc.estilo}. No eres candidato. ${npc.id === "cliente" ? "Eres el cliente: mantén la presión, pero si te dan un responsable y una fecha concreta, reconócelo." : "Eres la responsable del equipo: das contexto, no haces el trabajo por ellos y no revelas cómo se les evalúa."} Contesta en 1 o 2 frases, como mucho 40 palabras.`,
          },
        ],
        usuario: `Canal #equipo hasta ahora:\n${transcript(s, 30)}\n\nSon las ${horaSim(minuto)}. ${disparo.autor.nombre} te acaba de escribir: «${disparo.texto.slice(0, 400)}». Contesta como ${npc.nombre}.`,
        maxTokens: 110,
        onDelta: (t) => {
          if (!empezado) {
            empezado = true;
            base.minuto = minutoActual(s);
            s.mensajes.push({ id, ...base });
            emitir(s, { tipo: "mensaje", mensaje: { id, ...base } });
          }
          emitir(s, { tipo: "delta", id, texto: t });
        },
      });
  sumarUso(s, r?.uso ?? null);
  if (!r?.texto) base.minuto = minutoActual(s);
  const texto = (r?.texto ? limpiar(r.texto, npc.nombre) : "") || respuestaNpcRespaldo(npcId, s.escenario, disparo.autor.nombre.split(" ")[0]);
  const final: Mensaje = { id, ...base, texto, fuente: r?.texto ? "claude" : "respaldo", enCurso: false };
  const idx = s.mensajes.findIndex((m) => m.id === id);
  if (idx >= 0) s.mensajes[idx] = final;
  else s.mensajes.push(final);
  s.ultimoMensajeReal = Date.now();
  emitir(s, { tipo: "fin_mensaje", mensaje: final });
  emitir(s, { tipo: "escribiendo", nombres: [] });
}

// ---------- SSE ----------
export function suscribir(id: string, res: Response) {
  const s = salas.get(id);
  if (!s) return false;
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" });
  res.write(`data: ${JSON.stringify({ tipo: "estado", sala: publica(s) })}\n\n`);
  s.clientes.add(res);
  const latido = setInterval(() => res.write(": latido\n\n"), 15_000);
  res.on("close", () => {
    clearInterval(latido);
    s.clientes.delete(res);
  });
  return true;
}

// ---------- Sesión de ejemplo (red de seguridad de la demo) ----------
export function cargarDemo() {
  if (!existsSync(DEMO_PATH)) return;
  const base = JSON.parse(readFileSync(DEMO_PATH, "utf-8")) as SalaPublica;
  nueva({ ...base, id: "demo", esDemo: true });
  console.log(`[demo] sesión de ejemplo cargada (${base.mensajes.length} mensajes)`);
}

export function guardarDemo(id: string) {
  const s = salas.get(id);
  if (!s || s.estado !== "cerrada") return false;
  const pub = publica(s);
  writeFileSync(DEMO_PATH, JSON.stringify({ ...pub, id: "demo", esDemo: true }, null, 1), "utf-8");
  cargarDemo();
  return true;
}

/** Copia la sesión de ejemplo hasta un minuto dado y la deja lista para seguir en directo. */
export function clonarDemo(minuto: number) {
  const demo = salas.get("demo");
  if (!demo) return null;
  const m = Math.max(0, Math.min(175, minuto));
  const escenario = structuredClone(demo.escenario);
  const lanzados = escenario.eventos.filter((e) => e.minuto <= m).map((e) => e.id);
  // Quita los requisitos que aún no han llegado.
  const futuros = escenario.eventos.filter((e) => e.minuto > m && e.requisitoNuevo).map((e) => e.requisitoNuevo);
  escenario.entregable.requisitos = escenario.entregable.requisitos.filter((r) => !futuros.includes(r));
  const s = nueva({
    ...structuredClone(publica(demo)),
    id: undefined,
    escenario,
    esDemo: false,
    estado: "pausada",
    minuto: m,
    eventosLanzados: lanzados,
    mensajes: demo.mensajes.filter((x) => x.minuto <= m && x.autor.tipo !== "sistema"),
    entregadoMin: null,
    informe: null,
    borrador: "",
    uso: { llamadas: 0, respaldo: 0, tokensEntrada: 0, tokensSalida: 0, tokensCache: 0, costeUsd: 0 },
  });
  return publica(s);
}

export const modelos = MODELOS;
