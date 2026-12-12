import { useEffect, useState } from "react";

// Enrutado mínimo con la History API: cada pantalla tiene una URL que se puede abrir directamente.
export function navegar(ruta: string, reemplazar = false) {
  if (reemplazar) history.replaceState(null, "", ruta);
  else history.pushState(null, "", ruta);
  window.dispatchEvent(new PopStateEvent("popstate"));
  if (!reemplazar) window.scrollTo(0, 0);
}

export function useRuta() {
  const [loc, setLoc] = useState(() => ({ path: location.pathname, search: location.search }));
  useEffect(() => {
    const f = () => setLoc({ path: location.pathname, search: location.search });
    window.addEventListener("popstate", f);
    return () => window.removeEventListener("popstate", f);
  }, []);
  const partes = loc.path.split("/").filter(Boolean);
  return { partes, query: new URLSearchParams(loc.search), path: loc.path };
}

export function enlace(ruta: string) {
  return {
    href: ruta,
    onClick: (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.button !== 0) return;
      e.preventDefault();
      navegar(ruta);
    },
  };
}
