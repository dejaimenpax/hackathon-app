import { useEffect, useState } from "react";
import { isHost, type HostId } from "@/features/hosts";

// Router mínimo por hash: #/  ·  #/e/:code[/:personId]  ·  #/{luma|eventbrite|meetup}[/onboarding|/organizador]
export type Route =
  | { name: "landing" }
  | { name: "event"; code: string; person?: string }
  | { name: "host"; host: HostId; view: "event" | "onboarding" | "organizador" };

export function parseRoute(path: string): Route {
  const [, hostId, view] = path.split("/");
  if (isHost(hostId)) return { name: "host", host: hostId, view: view === "onboarding" || view === "organizador" ? view : "event" };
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
