import type { Attendee, Category, EventInfo, Fact, Finding, Insights, Note, PeopleResponse, Preview } from "./lib/types";
import { today } from "./lib/day";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

export interface MatchesResponse {
  event: { code: string; name: string };
  attendee: { id: string; name: string; photo: string };
  total: number;
  people: { id: string; name: string; photo: string; talked: boolean; common: { text: string; category: Category; detail?: string }[] }[];
}

const send = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const finding = (code: string, meId: string, rest = "") => `/api/events/${code}/find/${meId}${rest}`;
const people = (code: string, meId: string) => `/api/events/${code}/people/${meId}`;

export const api = {
  people: (code: string, meId: string) => fetch(`${people(code, meId)}?today=${today()}`).then((r) => j<PeopleResponse>(r)),
  meet: (code: string, meId: string, otherId: string, pin: string) =>
    fetch(`${people(code, meId)}/${otherId}`, send("POST", { pin, today: today() })).then((r) => j<PeopleResponse>(r)),
  debrief: (code: string, meId: string, otherId: string, body: { history: { role: "user" | "assistant"; content: string }[]; note: Note }) =>
    fetch(`${people(code, meId)}/${otherId}/debrief`, send("POST", { ...body, today: today() })).then((r) => j<{ reply: string; note: Note; done: boolean }>(r)),
  saveNote: (code: string, meId: string, otherId: string, note: Note) =>
    fetch(`${people(code, meId)}/${otherId}/note`, send("PUT", { note, today: today() })).then((r) => j<PeopleResponse>(r)),
  step: (code: string, meId: string, otherId: string, stepId: string, change: { done?: boolean; snooze?: boolean }) =>
    fetch(`${people(code, meId)}/${otherId}/steps/${stepId}`, send("PATCH", { ...change, today: today() })).then((r) => j<PeopleResponse>(r)),
  dropStep: (code: string, meId: string, otherId: string, stepId: string) =>
    fetch(`${people(code, meId)}/${otherId}/steps/${stepId}?today=${today()}`, { method: "DELETE" }).then((r) => j<PeopleResponse>(r)),
  demoPin: (code: string, id: string) => fetch(`/api/events/${code}/demo-pin/${id}`).then((r) => j<{ pin: string }>(r)),
  demoClearPeople: (code: string, meId: string) => fetch(`${people(code, meId)}?today=${today()}`, { method: "DELETE" }).then((r) => j<PeopleResponse>(r)),
  find: (code: string, meId: string) => fetch(finding(code, meId)).then((r) => j<Finding[]>(r)),
  findStart: (code: string, meId: string, otherId: string) => fetch(finding(code, meId, `/${otherId}`), send("POST", {})).then((r) => j<Finding[]>(r)),
  findAnswer: (code: string, meId: string, otherId: string, accept: boolean) => fetch(finding(code, meId, `/${otherId}/answer`), send("POST", { accept })).then((r) => j<Finding[]>(r)),
  findSay: (code: string, meId: string, otherId: string, text: string) => fetch(finding(code, meId, `/${otherId}/messages`), send("POST", { text })).then((r) => j<Finding[]>(r)),
  findTogether: (code: string, meId: string, otherId: string, on: boolean) => fetch(finding(code, meId, `/${otherId}/together`), send("POST", { on })).then((r) => j<Finding[]>(r)),
  findStop: (code: string, meId: string, otherId: string) => fetch(finding(code, meId, `/${otherId}`), { method: "DELETE" }).then((r) => j<Finding[]>(r)),
  demoFind: (code: string, meId: string) => fetch(`/api/events/${code}/demo-find/${meId}`, { method: "POST" }).then((r) => j<Finding[]>(r)),
  insights: (code: string) => fetch(`/api/events/${code}/insights`).then((r) => j<Insights>(r)),
  preview: (code: string) => fetch(`/api/events/${code}/preview`).then((r) => j<Preview>(r)),
  previewMatch: (code: string, keys: string[]) => fetch(`/api/events/${code}/preview`, send("POST", { keys })).then((r) => j<{ atLeast: number; twice: number }>(r)),
  scene: (code: string) => fetch(`/api/events/${code}/scene`).then((r) => j<{ active: string | null }>(r)),
  enterScene: (code: string, id: string) => fetch(`/api/events/${code}/scene/${id}`, send("POST", { today: today() })).then((r) => j<{ me: Attendee; active: string | null }>(r)),
  matches: (code: string, id: string) => fetch(`/api/events/${code}/matches/${id}`).then((r) => j<MatchesResponse>(r)),
  health: () => fetch("/api/health").then((r) => j<{ claude: boolean }>(r)),
  event: (code: string) => fetch(`/api/events/${code}`).then((r) => j<{ event: EventInfo; attendees: Attendee[] }>(r)),
  createEvent: (body: Partial<EventInfo>) =>
    fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => j<EventInfo>(r)),
  saveMe: (code: string, id: string | undefined, body: { name: string; photo: string; facts: Fact[]; noFind?: boolean; consent?: Attendee["consent"] }) =>
    fetch(`/api/events/${code}/attendees${id ? "/" + id : ""}`, {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }).then((r) => j<Attendee>(r)),
  extract: (text: string, known: string[]) =>
    fetch("/api/extract", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, known }) })
      .then((r) => j<{ facts: Fact[]; via: string }>(r)),
  ask: (code: string, meId: string, history: { role: "user" | "assistant"; content: string }[]) =>
    fetch(`/api/events/${code}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meId, history }) })
      .then((r) => j<{ reply: string; people: { id: string; reason: string }[]; via: string }>(r)),
  onboard: (code: string, body: { name: string; history: { role: "user" | "assistant"; content: string }[]; facts: Fact[]; skipped?: string[]; off?: string[]; edit?: boolean | "fill" }) =>
    fetch(`/api/events/${code}/onboard`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then((r) => j<{ reply: string; facts: Fact[]; skipped: string[]; closing: boolean; done: boolean; via: string }>(r)),
  restoreDemoMe: (code: string) => fetch(`/api/events/${code}/restore-demo-me`, { method: "POST" }).then((r) => j<Attendee>(r)),
  icebreaker: (otherName: string, shared: string[]) =>
    fetch("/api/icebreaker", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ otherName, shared }) })
      .then((r) => j<{ opener: string; via: string }>(r)),
};

// Mi perfil por evento se recuerda en este dispositivo.
const KEY = (code: string) => `coincide:me:${code}`;
export const local = {
  /** Pone al día tu copia con lo que hay en el servidor. Los facts ocultos no viajan: se conservan los de aquí. */
  sync: (code: string, pub: Attendee): Attendee => {
    const ids = new Set(pub.facts.map((f) => f.id));
    const hidden = (local.getMe(code)?.facts ?? []).filter((f) => !f.visible && !ids.has(f.id));
    const me = { ...pub, facts: [...pub.facts, ...hidden] };
    local.setMe(code, me);
    return me;
  },
  getMe: (code: string): Attendee | null => {
    try { return JSON.parse(localStorage.getItem(KEY(code)) ?? "null"); } catch { return null; }
  },
  setMe: (code: string, me: Attendee) => {
    localStorage.setItem(KEY(code), JSON.stringify(me));
    localStorage.removeItem(KEY(code) + ":out");
  },
  clearMe: (code: string) => {
    localStorage.removeItem(KEY(code));
    localStorage.setItem(KEY(code) + ":out", "1");
  },
  /** Al enseñar un escenario, tu copia (con los facts ocultos) se aparta y luego vuelve. */
  stash: (code: string) => { const v = localStorage.getItem(KEY(code)); if (v && !localStorage.getItem(KEY(code) + ":mio")) localStorage.setItem(KEY(code) + ":mio", v); },
  unstash: (code: string, pub: Attendee) => {
    const v = localStorage.getItem(KEY(code) + ":mio");
    localStorage.removeItem(KEY(code) + ":mio");
    if (v) localStorage.setItem(KEY(code), v); else localStorage.removeItem(KEY(code));
    local.sync(code, pub);
  },
  /** Lo que prefieres no contar. Se queda en este dispositivo: solo sirve para no volver a preguntarlo. */
  getSkipped: (code: string): string[] => {
    try { return JSON.parse(localStorage.getItem(KEY(code) + ":skip") ?? "[]"); } catch { return []; }
  },
  setSkipped: (code: string, ids: string[]) => localStorage.setItem(KEY(code) + ":skip", JSON.stringify(ids)),
  loggedOut: (code: string) => localStorage.getItem(KEY(code) + ":out") === "1",
};
