// Único punto del cliente que habla con el servidor. Si cambia la API (o pasa a otro backend), se toca aquí.
import type { Attendee, EventInfo, Fact } from "@shared/domain";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

const post = (url: string, body: unknown, method = "POST") =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export interface AskReply { reply: string; people: { id: string; reason: string }[]; via: string }

export const api = {
  health: () => fetch("/api/health").then((r) => j<{ claude: boolean }>(r)),
  event: (code: string) => fetch(`/api/events/${code}`).then((r) => j<{ event: EventInfo; attendees: Attendee[] }>(r)),
  createEvent: (body: Partial<EventInfo>) => post("/api/events", body).then((r) => j<EventInfo>(r)),
  saveMe: (code: string, id: string | undefined, body: { name: string; photo: string; facts: Fact[] }) =>
    post(`/api/events/${code}/attendees${id ? "/" + id : ""}`, body, "PUT").then((r) => j<Attendee>(r)),
  extract: (text: string, known: string[]) =>
    post("/api/extract", { text, known }).then((r) => j<{ facts: Fact[]; via: string }>(r)),
  ask: (code: string, meId: string, history: { role: "user" | "assistant"; content: string }[]) =>
    post(`/api/events/${code}/ask`, { meId, history }).then((r) => j<AskReply>(r)),
  icebreaker: (otherName: string, shared: string[]) =>
    post("/api/icebreaker", { otherName, shared }).then((r) => j<{ opener: string; via: string }>(r)),
};
