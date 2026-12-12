import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Card, Company, Conversation, EventInfo, Person, Relation, Stats } from "../src/lib/types.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEED = path.join(here, "data", "seed.json");
const STATE = path.join(here, "data", "state.json");

interface Seed {
  seedVersion: number;
  stats: Stats;
  events: EventInfo[];
  persons: Person[];
  companies: Record<string, Company>;
  relations: Relation[];
}

export const seed: Seed = JSON.parse(fs.readFileSync(SEED, "utf8"));

/** Estado de la demo: conversaciones marcadas, mensajes, perfiles creados y textos ya generados. */
interface State {
  seedVersion: number;
  /** clave `${evento}|${yo}` */
  conversations: Record<string, Record<string, Conversation>>;
  customPersons: Person[];
  /** Caché de textos de Claude para que la demo sea instantánea y no gaste dos veces. */
  cache: Record<string, unknown>;
}

function loadState(): State {
  const empty: State = { seedVersion: seed.seedVersion, conversations: {}, customPersons: [], cache: {} };
  if (!fs.existsSync(STATE)) return empty;
  try {
    const s = JSON.parse(fs.readFileSync(STATE, "utf8")) as State;
    return s.seedVersion === seed.seedVersion ? s : empty;
  } catch {
    return empty;
  }
}

export const state = loadState();
export function saveState() {
  fs.writeFileSync(STATE, JSON.stringify(state));
}
/** Vuelve al estado inicial de la demo, pero conserva la caché de textos (ya pagados). */
export function resetDemo() {
  state.conversations = {};
  state.customPersons = [];
  saveState();
}

const personIndex = new Map(seed.persons.map((p) => [p.id, p]));
export function getPerson(id: string): Person | undefined {
  return personIndex.get(id) ?? state.customPersons.find((p) => p.id === id);
}
export function getEvent(id: string) {
  return seed.events.find((e) => e.id === id);
}
export function companyName(id: string) {
  return seed.companies[id]?.nombre ?? id;
}
export function currentCompany(p: Person): string | null {
  const j = p.historial.find((h) => h.actual);
  if (!j) return null;
  return j.empresa_id ? companyName(j.empresa_id) : "Por cuenta propia";
}
export function card(p: Person): Card {
  return {
    id: p.id,
    nombre: p.nombre,
    rol: p.rol,
    area: p.area,
    ciudad: p.ciudad,
    empresaActual: currentCompany(p),
    seniority: p.seniority,
    queLeHaceContestar: p.queLeHaceContestar,
    temaMentoria: p.temaMentoria,
  };
}

/** Asistentes del evento; un perfil creado en la demo se une al evento en el que se creó. */
export function attendees(ev: EventInfo): Person[] {
  const ids = new Set(ev.asistentes);
  const list = ev.asistentes.map((id) => personIndex.get(id)!).filter(Boolean);
  for (const c of state.customPersons) if (!ids.has(c.id)) list.push(c);
  return list;
}

export function conversationsOf(eventId: string, meId: string) {
  const key = `${eventId}|${meId}`;
  return (state.conversations[key] ??= {});
}
