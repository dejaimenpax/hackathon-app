import type { Attendee, Category, EventInfo, Fact } from "./lib/types";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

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
  createEvent: (body: Partial<EventInfo>) =>
    fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => j<EventInfo>(r)),
  saveMe: (code: string, id: string | undefined, body: { name: string; photo: string; facts: Fact[]; consent?: Attendee["consent"] }) =>
    fetch(`/api/events/${code}/attendees${id ? "/" + id : ""}`, {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }).then((r) => j<Attendee>(r)),
  extract: (text: string, known: string[]) =>
    fetch("/api/extract", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, known }) })
      .then((r) => j<{ facts: Fact[]; via: string }>(r)),
  ask: (code: string, meId: string, history: { role: "user" | "assistant"; content: string }[]) =>
    fetch(`/api/events/${code}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meId, history }) })
      .then((r) => j<{ reply: string; people: { id: string; reason: string }[]; via: string }>(r)),
  onboard: (code: string, body: { name: string; history: { role: "user" | "assistant"; content: string }[]; facts: Fact[] }) =>
    fetch(`/api/events/${code}/onboard`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then((r) => j<{ reply: string; facts: Fact[]; done: boolean; via: string }>(r)),
  restoreDemoMe: (code: string) => fetch(`/api/events/${code}/restore-demo-me`, { method: "POST" }).then((r) => j<Attendee>(r)),
  icebreaker: (otherName: string, shared: string[]) =>
    fetch("/api/icebreaker", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ otherName, shared }) })
      .then((r) => j<{ opener: string; via: string }>(r)),
};

// Mi perfil por evento se recuerda en este dispositivo.
const KEY = (code: string) => `coincide:me:${code}`;
export const local = {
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
  loggedOut: (code: string) => localStorage.getItem(KEY(code) + ":out") === "1",
};
