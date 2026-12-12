import type { Card, Category, EventInfo, Fact, Me, Registration } from "./lib/types";
import type { Contact, ContactKind, Phase } from "./lib/phase";

export class AuthError extends Error {}

async function j<T>(res: Response): Promise<T> {
  if (res.status === 401) throw new AuthError((await res.json().catch(() => ({}))).error ?? "Sesión no válida");
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

// Mi sesión por evento (id + token secreto) se recuerda en este dispositivo.
export interface Session { id: string; token: string }
const KEY = (code: string) => `coincide:s:${code}`;
const AS = "coincide:as";
const SKIP = (code: string) => `coincide:skip:${code}`;
const TRIAL = (code: string) => `coincide:prueba:${code}`;
const REG = "coincide:luma-inscritos";

export const local = {
  get: (code: string): Session | null => {
    try { return JSON.parse(localStorage.getItem(KEY(code)) ?? "null"); } catch { return null; }
  },
  set: (code: string, s: Session) => localStorage.setItem(KEY(code), JSON.stringify(s)),
  clear: (code: string) => { localStorage.removeItem(KEY(code)); localStorage.removeItem(SKIP(code)); },
  /** Perfil de demo con el que entra este dispositivo (simula la identidad que daría Luma). "" = persona nueva. */
  getAs: () => localStorage.getItem(AS),
  setAs: (id: string) => localStorage.setItem(AS, id),
  /** Personas que he pasado con "Ver otra persona". */
  skips: (code: string): string[] => { try { return JSON.parse(localStorage.getItem(SKIP(code)) ?? "[]"); } catch { return []; } },
  setSkips: (code: string, ids: string[]) => localStorage.setItem(SKIP(code), JSON.stringify(ids)),
  /** Lo marcado en la prueba de Luma: solo en este navegador hasta apuntarse y dar permiso. */
  trial: (code: string): Fact[] => { try { return JSON.parse(localStorage.getItem(TRIAL(code)) ?? "[]"); } catch { return []; } },
  setTrial: (code: string, facts: Fact[]) => localStorage.setItem(TRIAL(code), JSON.stringify(facts)),
  clearTrial: (code: string) => localStorage.removeItem(TRIAL(code)),
  /** Maqueta de Luma: perfiles de demo con formulario (Pablo, Irene) que ya enviaron la inscripción en este navegador. */
  isRegistered: (id: string) => (JSON.parse(localStorage.getItem(REG) ?? "[]") as string[]).includes(id),
  setRegistered: (id: string) => localStorage.setItem(REG, JSON.stringify([...new Set([...JSON.parse(localStorage.getItem(REG) ?? "[]"), id])])),
  clearRegistered: () => localStorage.removeItem(REG),
};

const json = (method: string, body?: unknown, token?: string): RequestInit => ({
  method,
  headers: { "content-type": "application/json", ...(token ? { "x-token": token } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export interface Outgoing { id: string; to: Card; simulated: boolean; status: "pending" | "accepted" | "closed" }
export interface Inbox {
  me: Me;
  phase: Phase;
  reminder: { confirmed: boolean; dropped: boolean; atLeast: number; pair: string | null } | null;
  cancelled: string[];
  incoming: { id: string; from: Card }[];
  outgoing: Outgoing[];
  links: { id: string; partner: Card; met: boolean; last: string; shared: string; before: boolean }[];
}
export interface ContactState { mine: Contact | null; theirs: Contact | null; theirsShared: boolean }
export interface NextEvent { event: { name: string; date: string; venue: string; simulated: boolean }; joined: boolean; visible: boolean; going: { id: string; name: string; photo: string }[] }
export interface Report { registered: number; confirmed: number; dropped: number; pairsBefore: number; meetings: number; contacts: number; next: number }
export interface LinkView {
  id: string;
  phase: Phase;
  contact: ContactState;
  partner: { id: string; name: string; photo: string; badges: string[] };
  simulated: boolean;
  shared: { text: string; category: Category; strong: boolean; detail: string | null }[];
  messages: { mine: boolean; text: string; at: number; simulated: boolean }[];
  meet?: { done: boolean; role: "show" | "enter"; code: string | null; demo: boolean; attemptsLeft: number };
}
export interface Stats { attendees: number; withMatch: number; pairs: number; top: { label: string; n: number }[]; meetings: number; raffle: number; prize: string; phase: Phase; report: Report }

const E = (code: string) => `/api/events/${code}`;

export const api = {
  health: () => fetch("/api/health").then((r) => j<{ claude: boolean }>(r)),
  event: (code: string) => fetch(E(code)).then((r) => j<{ event: EventInfo; count: number; demo: { id: string; name: string; photo: string; registered?: boolean }[] }>(r)),
  createEvent: (body: Partial<EventInfo>) => fetch("/api/events", json("POST", body)).then((r) => j<EventInfo>(r)),
  suggestions: (code: string) => fetch(`${E(code)}/suggestions`).then((r) => j<Partial<Record<Category, string[]>>>(r)),
  stats: (code: string) => fetch(`${E(code)}/stats`).then((r) => j<Stats>(r)),
  setPrize: (code: string, prize: string) => fetch(`${E(code)}/prize`, json("PUT", { prize })).then((r) => j<{ prize: string }>(r)),
  registration: (code: string, id: string) =>
    fetch(`${E(code)}/demo/${id}/registration`).then((r) => j<{ name: string; photo: string; registration: Registration }>(r)),
  setPhase: (code: string, phase: Phase) => fetch(`${E(code)}/phase`, json("PUT", { phase })).then((r) => j<{ phase: Phase }>(r)),
  room: (code: string) => fetch(`${E(code)}/room`).then((r) => j<{ count: number; groups: { category: Category; label: string; n: number }[] }>(r)),
  preview: (code: string, facts: Fact[]) => fetch(`${E(code)}/preview`, json("POST", { facts })).then((r) => j<{ atLeast: number }>(r)),
  resetDemo: () => fetch("/api/reset-demo", json("POST")).then((r) => j<{ ok: true }>(r)),
  /** "Acepto y empiezo". */
  start: (code: string, as?: string, draft?: Fact[]) =>
    fetch(`${E(code)}/session`, json("POST", { consent: true, as: as || undefined, draft: draft?.length ? draft : undefined })).then((r) => j<Session>(r)),
};

/** Llamadas que necesitan mi token. */
export function authed(code: string, token: string) {
  const get = <T,>(p: string) => fetch(`${E(code)}${p}`, { headers: { "x-token": token } }).then((r) => j<T>(r));
  const send = <T,>(method: string, p: string, body?: unknown) => fetch(`${E(code)}${p}`, json(method, body, token)).then((r) => j<T>(r));
  return {
    me: () => get<Me>("/me"),
    update: (body: { name?: string; photo?: string; facts?: Fact[] }) => send<Me>("PATCH", "/me", body),
    confirmDraft: (keep: string[]) => send<Me>("POST", "/me/draft", { keep }),
    deleteMe: () => send<{ ok: true }>("DELETE", "/me"),
    proposal: (skip: string[]) => get<{ person: Card | null; left: number }>(`/proposal?skip=${encodeURIComponent(skip.join(","))}`),
    inbox: () => get<Inbox>("/inbox"),
    request: (to: string) => send<{ id: string; simulated?: boolean }>("POST", "/requests", { to }),
    respond: (id: string, accept: boolean) => send<{ status: string }>("POST", `/requests/${id}/respond`, { accept }),
    link: (id: string) => get<LinkView>(`/links/${id}`),
    message: (id: string, text: string) => send<{ ok: true }>("POST", `/links/${id}/messages`, { text }),
    meet: (id: string) => send<{ ok: true }>("POST", `/links/${id}/meet`),
    verify: (id: string, code: string) => send<{ ok: true; points: number }>("POST", `/links/${id}/meet/verify`, { code }),
    shareContact: (id: string, kind: ContactKind, value: string) => send<ContactState>("PUT", `/links/${id}/contact`, { kind, value }),
    unshareContact: (id: string) => send<{ ok: true }>("DELETE", `/links/${id}/contact`),
    confirm: (going: boolean) => send<{ confirmed: boolean; dropped: boolean }>("POST", "/me/confirm", { going }),
    next: () => get<NextEvent>("/next"),
    joinNext: (join: boolean, visible: boolean) => send<{ joined: boolean; visible: boolean }>("POST", "/next", { join, visible }),
    icebreaker: (id: string) => send<{ opener: string; via: string }>("POST", `/links/${id}/icebreaker`),
    extract: (text: string, pdf?: string) => send<{ facts: Fact[]; via: string }>("POST", "/extract", { text, pdf }),
    ask: (history: { role: "user" | "assistant"; content: string }[]) =>
      send<{ reply: string; people: Card[]; via: string }>("POST", "/ask", { history }),
  };
}
export type Api = ReturnType<typeof authed>;
