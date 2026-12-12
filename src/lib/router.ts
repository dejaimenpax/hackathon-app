import { useEffect, useState } from "react";

// Enrutado mínimo con la History API: cada pantalla tiene su URL para abrirla directamente en la demo.
const listeners = new Set<() => void>();

export function navigate(to: string, replace = false) {
  const url = withFlags(to);
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
  listeners.forEach((l) => l());
  window.scrollTo({ top: 0 });
  document.getElementById("app-scroll")?.scrollTo({ top: 0 });
}

/** Mantiene ?respaldo=1 al navegar, para enseñar el modo sin Claude de principio a fin. */
export function withFlags(to: string) {
  if (!isFallback() || to.includes("respaldo=")) return to;
  return to + (to.includes("?") ? "&" : "?") + "respaldo=1";
}

export function isFallback() {
  return new URLSearchParams(location.search).get("respaldo") === "1";
}

export function useLocation() {
  const [, force] = useState(0);
  useEffect(() => {
    const on = () => force((n) => n + 1);
    listeners.add(on);
    window.addEventListener("popstate", on);
    return () => {
      listeners.delete(on);
      window.removeEventListener("popstate", on);
    };
  }, []);
  return { path: location.pathname, query: new URLSearchParams(location.search) };
}

export type Route =
  | { name: "inicio" }
  | { name: "evento"; ev: string }
  | { name: "perfil"; ev: string }
  | { name: "sugerencias"; ev: string; me: string }
  | { name: "ensayo"; ev: string; me: string; other: string }
  | { name: "sala"; ev: string; me: string }
  | { name: "intro"; ev: string; me: string; other: string }
  | { name: "despues"; ev: string; me: string; other?: string }
  | { name: "organizador"; ev: string; empresa?: string };

export function parse(path: string, q: URLSearchParams): Route {
  const s = path.split("/").filter(Boolean).map(decodeURIComponent);
  if (s[0] !== "e" || !s[1]) return { name: "inicio" };
  const ev = s[1];
  if (s.length === 2) return { name: "evento", ev };
  if (s[2] === "organizador") return { name: "organizador", ev, empresa: q.get("empresa") ?? undefined };
  if (s[2] === "perfil") return { name: "perfil", ev };
  if (s[2] !== "p" || !s[3]) return { name: "evento", ev };
  const me = s[3];
  switch (s[4]) {
    case "ensayo":
      if (s[5]) return { name: "ensayo", ev, me, other: s[5] };
      break;
    case "sala":
      return { name: "sala", ev, me };
    case "intro":
      if (s[5]) return { name: "intro", ev, me, other: s[5] };
      break;
    case "despues":
      return { name: "despues", ev, me, other: s[5] };
  }
  return { name: "sugerencias", ev, me };
}

export const href = {
  evento: (ev: string) => `/e/${ev}`,
  perfil: (ev: string) => `/e/${ev}/perfil`,
  sugerencias: (ev: string, me: string) => `/e/${ev}/p/${me}`,
  ensayo: (ev: string, me: string, o: string) => `/e/${ev}/p/${me}/ensayo/${o}`,
  sala: (ev: string, me: string) => `/e/${ev}/p/${me}/sala`,
  intro: (ev: string, me: string, o: string) => `/e/${ev}/p/${me}/intro/${o}`,
  despues: (ev: string, me: string, o?: string) => `/e/${ev}/p/${me}/despues${o ? `/${o}` : ""}`,
  organizador: (ev: string, empresa?: string) => `/e/${ev}/organizador${empresa ? `?empresa=${empresa}` : ""}`,
};
