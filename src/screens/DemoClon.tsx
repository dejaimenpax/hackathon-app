import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { recordarSala } from "../App.tsx";
import { Cargando } from "../components/ui.tsx";
import { navegar } from "../lib/router.ts";

/** /demo?minuto=120 → copia la sesión de ejemplo hasta ese minuto y abre la sala lista para seguir. */
export function DemoClon({ minuto }: { minuto: number }) {
  const [error, setError] = useState<string | null>(null);
  const hecho = useRef(false);
  useEffect(() => {
    if (hecho.current) return;
    hecho.current = true;
    api
      .clonarDemo(minuto)
      .then((s) => {
        recordarSala(s.id);
        navegar(`/sala/${s.id}`, true);
      })
      .catch((e) => setError(e.message));
  }, [minuto]);
  return <div className="mx-auto max-w-xl px-6 py-24">{error ? <p className="text-bad">{error}</p> : <Cargando texto="Preparando la sala de ejemplo…" />}</div>;
}
