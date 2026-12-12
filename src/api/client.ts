// Único punto del cliente que habla con el servidor. Si cambia la API (o pasa a otro backend), se toca aquí.
import type { Attendee, Category, EventInfo, Fact, Presence, PresenceSource, Zone } from "@shared/domain";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

const post = (url: string, body?: unknown, method = "POST") =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

type Turn = { role: "user" | "assistant"; content: string };

export interface AskReply { reply: string; people: { id: string; reason: string }[]; via: string }
export interface OnboardReply { reply: string; facts: Fact[]; done: boolean; via: string }

/** Una persona con la que coincides, lista para pintar (mismo formato en /matches y en las zonas). */
export interface MatchCard { id: string; name: string; photo: string; common: { text: string; category: Category; detail?: string }[] }

/** Respuesta de la API headless: las coincidencias de una persona, listas para pintar en cualquier plataforma. */
export interface MatchesResponse {
  event: { code: string; name: string };
  attendee: { id: string; name: string; photo: string };
  total: number;
  people: MatchCard[];
}

type EventRef = { code: string; name: string };

export interface ZonesResponse { event: EventRef; zones: (Zone & { count: number })[]; myZone: string | null }

/** Una zona vista por mí. `people` solo llega si he fichado aquí; `matching` es cuántos coinciden conmigo. */
export interface ZoneView {
  event: EventRef;
  zone: Zone;
  total: number;
  matching: number;
  people: MatchCard[];
  me: { id: string; name: string; photo: string; presence: Presence | null } | null;
}

/** Pantalla de la sala: solo números y temas, nunca nombres. */
export interface ScreenView {
  event: EventRef;
  present: number;
  pairs: number;
  zones: { id: string; name: string; count: number }[];
  topics: { label: string; category: Category; count: number }[];
  meetups: { label: string; category: Category; count: number; zone: { id: string; name: string }; at: string }[];
}

export const api = {
  matches: (code: string, id: string) => fetch(`/api/events/${code}/matches/${id}`).then((r) => j<MatchesResponse>(r)),
  health: () => fetch("/api/health").then((r) => j<{ claude: boolean }>(r)),
  event: (code: string) => fetch(`/api/events/${code}`).then((r) => j<{ event: EventInfo; attendees: Attendee[] }>(r)),
  createEvent: (body: Partial<EventInfo>) => post("/api/events", body).then((r) => j<EventInfo>(r)),
  saveMe: (code: string, id: string | undefined, body: { name: string; photo: string; facts: Fact[]; consent?: Attendee["consent"] }) =>
    post(`/api/events/${code}/attendees${id ? "/" + id : ""}`, body, "PUT").then((r) => j<Attendee>(r)),
  extract: (text: string, known: string[]) =>
    post("/api/extract", { text, known }).then((r) => j<{ facts: Fact[]; via: string }>(r)),
  ask: (code: string, meId: string, history: Turn[]) =>
    post(`/api/events/${code}/ask`, { meId, history }).then((r) => j<AskReply>(r)),
  onboard: (code: string, body: { name: string; history: Turn[]; facts: Fact[] }) =>
    post(`/api/events/${code}/onboard`, body).then((r) => j<OnboardReply>(r)),
  restoreDemoMe: (code: string) => fetch(`/api/events/${code}/restore-demo-me`, { method: "POST" }).then((r) => j<Attendee>(r)),
  zones: (code: string, me?: string) =>
    fetch(`/api/events/${code}/zones${me ? `?me=${encodeURIComponent(me)}` : ""}`).then((r) => j<ZonesResponse>(r)),
  zone: (code: string, zoneId: string, me?: string) =>
    fetch(`/api/events/${code}/zones/${zoneId}${me ? `?me=${encodeURIComponent(me)}` : ""}`).then((r) => j<ZoneView>(r)),
  checkIn: (code: string, body: { attendeeId: string; zoneId: string; source: Exclude<PresenceSource, "demo"> }) =>
    post(`/api/events/${code}/presence`, body).then((r) => j<Presence>(r)),
  checkOut: (code: string, attendeeId: string) =>
    fetch(`/api/events/${code}/presence/${attendeeId}`, { method: "DELETE" }).then((r) => j<{ ok: boolean }>(r)),
  screen: (code: string) => fetch(`/api/events/${code}/screen`).then((r) => j<ScreenView>(r)),
  icebreaker: (otherName: string, shared: string[]) =>
    post("/api/icebreaker", { otherName, shared }).then((r) => j<{ opener: string; via: string }>(r)),
};
