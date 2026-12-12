import { useEffect, useState } from "react";

// Router mínimo por hash: #/  ·  #/e/:code[/:personId]  ·  #/luma  ·  #/luma/organizador
export type Route =
  | { name: "landing" }
  | { name: "event"; code: string; person?: string }
  | { name: "luma-event" }
  | { name: "luma-host" };

export function parseRoute(path: string): Route {
  if (path === "/luma") return { name: "luma-event" };
  if (path === "/luma/organizador") return { name: "luma-host" };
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
