import type { Attendee, ChatMessage, EventInfo, Fact, MatchView, Pro, Why } from "./lib/types";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}
const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export interface OnboardDraft {
  objetivos: string[];
  busca: string;
  puedeAyudar: string[];
  temaMentoria: string;
  contratando: string;
  empresasObjetivo: { id?: string; nombre: string }[];
  sectoresInteres: string[];
  facts: Fact[];
  resumen: string;
}
export interface OnboardOut { draft: OnboardDraft; next: { question: string; why: string } | null; via: "claude" | "reglas" }
export interface Stats {
  registered: number;
  onboarded: number;
  consent: { linkedin: number; luma: number; chat: number; personal: number };
  proposed: number;
  proposedBoth: number;
  proposedPro: number;
  proposedPersonal: number;
  meetings: number;
  peopleMet: number;
  chatShared: number;
  seeking: { label: string; n: number }[];
  offering: { label: string; n: number }[];
  hiring: number;
  conversations: number;
  peopleWriting: number;
}
export interface Profile { points: number; meetings: { other: Attendee; at: string; why: string; via?: string }[] }
export interface Inbox {
  conversations: { other: Attendee; last: ChatMessage; unread: number; typing: boolean }[];
  contacts: { other: Attendee; reason: string; met: boolean }[];
  unread: number;
}
export interface Thread {
  other: Attendee;
  messages: ChatMessage[];
  typing: boolean;
  allowed: { ok: boolean; why?: string };
  met: boolean;
  reason: string | null;
  simulated: boolean;
}

export const api = {
  health: () => fetch("/api/health").then((r) => j<{ claude: boolean; hasKey: boolean; model: string; usage: { usd: number; calls: number } }>(r)),
  claudeOff: (off: boolean) => post("/api/demo/claude", { off }).then((r) => j<{ claude: boolean }>(r)),
  profile: (code: string, meId: string) => fetch(`/api/events/${code}/profile/${meId}`).then((r) => j<Profile>(r)),
  inbox: (code: string, meId: string) => fetch(`/api/events/${code}/inbox/${meId}`).then((r) => j<Inbox>(r)),
  thread: (code: string, meId: string, otherId: string, read = true) =>
    fetch(`/api/events/${code}/chat/${meId}/${otherId}${read ? "?read=1" : ""}`).then((r) => j<Thread>(r)),
  send: (code: string, meId: string, otherId: string, text: string) =>
    post(`/api/events/${code}/chat/${meId}/${otherId}`, { text }).then((r) => j<ChatMessage>(r)),
  event: (code: string, meId?: string) =>
    fetch(`/api/events/${code}${meId ? `?me=${encodeURIComponent(meId)}` : ""}`).then((r) => j<{ event: EventInfo; attendees: Attendee[] }>(r)),
  demoMe: (code: string) => fetch(`/api/events/${code}/demo-me`).then((r) => j<Attendee>(r)),
  saveMe: (code: string, id: string | undefined, body: Partial<Attendee>) =>
    fetch(`/api/events/${code}/attendees${id ? "/" + id : ""}`, {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }).then((r) => j<Attendee>(r)),
  linkedin: (url: string) => post("/api/linkedin", { url }).then((r) => j<{ kitId: string; name: string; ciudad: string; pro: Pro }>(r)),
  onboard: (body: { code: string; name: string; pro: Pro | null; transcript: { q: string; a: string }[]; adaptiveAsked: number }) =>
    post("/api/onboard", body).then((r) => j<OnboardOut>(r)),
  extract: (text: string, known: string[]) => post("/api/extract", { text, known }).then((r) => j<{ facts: Fact[]; via: string }>(r)),
  matches: (code: string, meId: string) =>
    fetch(`/api/events/${code}/matches/${meId}`).then((r) => j<{ matches: MatchView[]; points: number; met: number }>(r)),
  why: (code: string, meId: string, otherId: string) => post(`/api/events/${code}/why`, { meId, otherId }).then((r) => j<Why>(r)),
  meet: (code: string, meId: string, otherId: string, pin: string) =>
    post(`/api/events/${code}/meet`, { meId, otherId, code: pin }).then((r) => j<{ ok: boolean; points: number }>(r)),
  stats: (code: string) => fetch(`/api/events/${code}/stats`).then((r) => j<Stats>(r)),
  ask: (code: string, meId: string, history: { role: "user" | "assistant"; content: string }[]) =>
    post(`/api/events/${code}/ask`, { meId, history }).then((r) => j<{ reply: string; people: { id: string; reason: string }[]; via: string }>(r)),
  reset: () => post("/api/reset-demo", {}).then((r) => j<{ ok: boolean }>(r)),
};

// Mi perfil por evento se recuerda en este dispositivo.
const KEY = (code: string) => `coincide:me:${code}`;
const safe = <T,>(f: () => T, fallback: T): T => { try { return f(); } catch { return fallback; } };
export const local = {
  getMe: (code: string): Attendee | null => safe(() => JSON.parse(localStorage.getItem(KEY(code)) ?? "null"), null),
  setMe: (code: string, me: Attendee) => safe(() => localStorage.setItem(KEY(code), JSON.stringify(me)), undefined),
  clearMe: (code: string) => safe(() => localStorage.removeItem(KEY(code)), undefined),
};
