// Único punto del cliente que habla con el servidor. Si cambia la API (o pasa a otro backend), se toca aquí.
import type { Attendee, Category, EventInfo, Fact } from "@shared/domain";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

const post = (url: string, body?: unknown, method = "POST") =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

type Turn = { role: "user" | "assistant"; content: string };

export interface AskReply { reply: string; people: { id: string; reason: string }[]; via: string }
export interface OnboardReply { reply: string; facts: Fact[]; done: boolean; via: string }

/** Respuesta de la API headless: las coincidencias de una persona, listas para pintar en cualquier plataforma. */
export interface MatchesResponse {
  event: { code: string; name: string };
  attendee: { id: string; name: string; photo: string };
  total: number;
  people: { id: string; name: string; photo: string; common: { text: string; category: Category; detail?: string }[] }[];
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
  icebreaker: (otherName: string, shared: string[]) =>
    post("/api/icebreaker", { otherName, shared }).then((r) => j<{ opener: string; via: string }>(r)),
};
