// Único punto del cliente que habla con el servidor. Si cambia la API (o pasa a otro backend), se toca aquí.
import type { Attendee, Category, EventInfo, Fact, Presence, PresenceSource, Zone } from "@shared/domain";
import { scrubDeep, type PiiKind } from "@shared/pii";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

const piiListeners = new Set<(kinds: PiiKind[]) => void>();

/** Avisa cuando se ha tapado algún dato personal (aquí, antes de enviarlo, o en el servidor). Devuelve cómo darse de baja. */
export function onPiiRemoved(fn: (kinds: PiiKind[]) => void) {
  piiListeners.add(fn);
  return () => { piiListeners.delete(fn); };
}

// Todo lo que enviamos pasa antes por las reglas de datos personales: el correo, el teléfono o el DNI que alguien
// escriba o dicte no salen del dispositivo. El servidor repite el filtro (con Presidio si está configurado).
const post = async (url: string, body?: unknown, method = "POST") => {
  const clean = body === undefined ? undefined : scrubDeep(body);
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: clean && JSON.stringify(clean.value) });
  const kinds = new Set([...(clean?.found ?? []), ...((res.headers.get("x-coincide-pii")?.split(",") ?? []) as PiiKind[])]);
  if (kinds.size) piiListeners.forEach((fn) => fn([...kinds]));
  return res;
};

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

/** Plan para el tiempo que tengo: con quién hablar, en qué orden y de qué. */
export interface PlanView {
  event: EventRef;
  brief: string;
  via: string;
  minutes: number;
  perTalk: number;
  /** `nearby`: nombre de la zona si los dos habéis fichado en ella. */
  steps: (MatchCard & { reason: string; opener: string; nearby: string | null })[];
  topics: { label: string; category: Category; count: number }[];
  meetup: ScreenView["meetups"][number] | null;
}

/** Nota dictada tras una conversación, ya resumida. */
/** Lo encontrado en el perfil público (Nova Recruiter): facts propuestos y un id para adjuntar el resto al guardar. */
export interface EnrichReply { found: boolean; facts: Fact[]; summary: string; via: string; enrichId: string | null }

export interface NoteSummary { summary: string; points: string[]; followUp: string | null; via: string }

export const api = {
  matches: (code: string, id: string) => fetch(`/api/events/${code}/matches/${id}`).then((r) => j<MatchesResponse>(r)),
  health: () => fetch("/api/health").then((r) => j<{ claude: boolean; nova?: boolean }>(r)),
  event: (code: string) => fetch(`/api/events/${code}`).then((r) => j<{ event: EventInfo; attendees: Attendee[] }>(r)),
  createEvent: (body: Partial<EventInfo>) => post("/api/events", body).then((r) => j<EventInfo>(r)),
  saveMe: (code: string, id: string | undefined, body: { name: string; photo: string; facts: Fact[]; consent?: Attendee["consent"]; enrichId?: string }) =>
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
  plan: (code: string, body: { meId: string; minutes: number; goal?: string; skip?: string[] }) =>
    post(`/api/events/${code}/plan`, body).then((r) => j<PlanView>(r)),
  enrich: (code: string, body: { name: string; hints?: string; consent: true }) =>
    post(`/api/events/${code}/enrich`, body).then((r) => j<{ jobId: string }>(r)),
  enrichStatus: (code: string, jobId: string) =>
    fetch(`/api/events/${code}/enrich/${jobId}`).then((r) => j<{ status: "buscando" | "listo" | "error"; result?: EnrichReply; error?: string }>(r)),
  summarizeNote: (text: string, about?: string) => post("/api/notes", { text, about }).then((r) => j<NoteSummary>(r)),
  icebreaker: (otherName: string, shared: string[]) =>
    post("/api/icebreaker", { otherName, shared }).then((r) => j<{ opener: string; via: string }>(r)),
};
