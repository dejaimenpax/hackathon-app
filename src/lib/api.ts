import type { Card, ChatTurn, Conversation, EventInfo, Match, Pitch, Stats, SuggestionsResponse, Via } from "./types";
import { isFallback } from "./router";

const flag = () => (isFallback() ? "?respaldo=1" : "");

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Error ${r.status}`);
  return r.json();
}
// Las sugerencias se piden desde varias pantallas: una sola petición por URL y sesión.
const memo = new Map<string, Promise<unknown>>();
function once<T>(url: string): Promise<T> {
  if (!memo.has(url)) memo.set(url, get<T>(url).catch((e) => { memo.delete(url); throw e; }));
  return memo.get(url) as Promise<T>;
}
export function forgetCache() {
  memo.clear();
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Error ${r.status}`);
  return r.json();
}

export type PersonOption = Card & { objetivos: string[] };
export interface Bootstrap {
  claude: boolean;
  stats: Stats;
  events: (Omit<EventInfo, "asistentes"> & { total: number; demo: PersonOption[] })[];
  custom: PersonOption[];
}
export interface PairResponse {
  event: EventInfo;
  me: SuggestionsResponse["me"];
  match: Match;
  pitch: Pitch | null;
  via: Via;
  conversation: Conversation | null;
}
export interface OrganizerResponse {
  event: Omit<EventInfo, "asistentes">;
  N: number;
  metrics: {
    conSinergiaFuerte: number;
    nombranEmpresa: number;
    quierenEmpresaEnSala: number;
    incomodos: number;
    contratando: number;
    buscanCambio: number;
    hablados: number;
    mensajes: number;
    recordatorios: number;
  };
  companies: { id: string; nombre: string; interesados: number; kit: number; enSala: number }[];
  selected:
    | null
    | {
        id: string;
        nombre: string;
        descripcion: string;
        area: string;
        tamano: string;
        ciudad: string;
        interesadosKit: number;
        fueraDeSala: number;
        enSala: Card[];
        interesados: (Card & { objetivos: string[]; busca: string; situacion: string; puedeAyudar: string[] })[];
      };
}

export const api = {
  bootstrap: () => get<Bootstrap>("/api/bootstrap"),
  people: (ev: string) => get<PersonOption[]>(`/api/events/${ev}/people`),
  suggestions: (ev: string, me: string) => once<SuggestionsResponse>(`/api/events/${ev}/suggestions/${me}${flag()}`),
  pair: (ev: string, me: string, o: string) => get<PairResponse>(`/api/events/${ev}/pair/${me}/${o}${flag()}`),
  conversations: (ev: string, me: string) => get<Record<string, Conversation>>(`/api/events/${ev}/conversations/${me}`),
  saveConversation: (ev: string, me: string, o: string, body: Partial<Conversation>) => post<Conversation>(`/api/events/${ev}/conversations/${me}/${o}`, body),
  followup: (ev: string, me: string, o: string, notas: string) => post<{ mensaje: string; via: Via }>(`/api/events/${ev}/followup/${me}/${o}`, { notas, respaldo: isFallback() }),
  organizer: (ev: string, empresa?: string) => get<OrganizerResponse>(`/api/events/${ev}/organizer${empresa ? `?empresa=${empresa}` : ""}`),
  companies: (ev: string, q: string) => get<{ id: string; nombre: string; descripcion: string }[]>(`/api/companies?ev=${ev}&q=${encodeURIComponent(q)}`),
  createProfile: (body: unknown) => post<{ id: string }>("/api/profile", body),
  reset: () => post<{ ok: boolean }>("/api/reset-demo", {}),
};

/** Ensayo en streaming: llama a onText con el texto acumulado y devuelve la vía al terminar. */
export async function rehearseStream(ev: string, me: string, o: string, history: ChatTurn[], onText: (full: string) => void): Promise<Via> {
  const r = await fetch(`/api/events/${ev}/rehearse/${me}/${o}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ history, respaldo: isFallback() }),
  });
  if (!r.ok || !r.body) throw new Error("No se pudo continuar el ensayo");
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += dec.decode(value, { stream: true });
    onText(full.split("\u001E")[0]);
  }
  const [text, tail] = full.split("\u001E");
  onText(text);
  return tail?.includes("claude") ? "claude" : "respaldo";
}
