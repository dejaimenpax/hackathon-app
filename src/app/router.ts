import { useEffect, useState } from "react";
import { isHost, type HostId } from "@/features/hosts";

// Router mínimo por hash: #/  ·  #/e/:code[/:personId]  ·  #/e/:code/zona/:zoneId  ·  #/e/:code/pantalla
// ·  #/e/:code/etiquetas  ·  #/e/:code/plan  ·  #/{luma|eventbrite|meetup}[/onboarding|/organizador]
export type Route =
  | { name: "landing" }
  | { name: "event"; code: string; person?: string }
  | { name: "zone"; code: string; zone: string }
  | { name: "screen"; code: string }
  | { name: "tags"; code: string }
  | { name: "plan"; code: string }
  | { name: "host"; host: HostId; view: "event" | "onboarding" | "organizador" };

export function parseRoute(path: string): Route {
  const [, hostId, view] = path.split("/");
  if (isHost(hostId)) return { name: "host", host: hostId, view: view === "onboarding" || view === "organizador" ? view : "event" };
  const z = path.match(/^\/e\/([\w-]+)\/zona\/([\w-]+)/);
  if (z) return { name: "zone", code: z[1], zone: z[2] };
  const s = path.match(/^\/e\/([\w-]+)\/(pantalla|etiquetas|plan)\/?$/);
  if (s) return { name: s[2] === "pantalla" ? "screen" : s[2] === "plan" ? "plan" : "tags", code: s[1] };
  const m = path.match(/^\/e\/([\w-]+)(?:\/([\w-]+))?/);
  return m ? { name: "event", code: m[1], person: m[2] } : { name: "landing" };
}

export function useRoute(): Route {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return parseRoute(hash.replace(/^#/, "") || "/");
}
