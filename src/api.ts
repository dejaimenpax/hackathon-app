import { useEffect, useRef, useState } from "react";
import type { Empresa, EventoGuion, EventoSSE, Persona, SalaPublica, Stats } from "./lib/types.ts";

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.error ?? `Error ${r.status}`);
  }
  return r.json();
}

export type EmpresaResumen = Pick<Empresa, "id" | "nombre" | "descripcion" | "area" | "tamano" | "paresPosibles"> & { aspirantes: number; relaciones: number };
export type DetalleEmpresa = { empresa: Empresa; personas: Persona[]; roles: string[]; rol: string; sugeridos: string[] };
export type Negocio = {
  fuente: string;
  definicionCohorte: string;
  stats: Stats;
  empresas: { id: string; nombre: string; descripcion: string; aspirantes: number; relaciones: number; paresPosibles: number }[];
  citas: { id: string; nombre: string; rol: string; contratando: string; frustracion: string; herramientaIdeal: string }[];
};
export type EstadoApi = { claude: boolean; modelos: { sala: string; escenario: string; informe: string }; uso: { llamadas: number; costeUsd: number } };

export const api = {
  estado: () => pedir<EstadoApi>("/api/estado"),
  empresas: () => pedir<EmpresaResumen[]>("/api/empresas"),
  empresa: (id: string, rol?: string) => pedir<DetalleEmpresa>(`/api/empresas/${id}${rol ? `?rol=${encodeURIComponent(rol)}` : ""}`),
  negocio: () => pedir<Negocio>("/api/negocio"),
  crearSala: (body: { empresaId: string; rol: string; agentes: string[]; nombreHumano: string; respaldo: boolean }) =>
    pedir<SalaPublica>("/api/salas", { method: "POST", body: JSON.stringify(body) }),
  sala: (id: string) => pedir<SalaPublica & { relacionesAntes: number }>(`/api/salas/${id}`),
  accion: (id: string, a: "iniciar" | "pausar" | "avanzar" | "entregar" | "cerrar" | "guardar-demo") => pedir(`/api/salas/${id}/${a}`, { method: "POST" }),
  mensaje: (id: string, texto: string) => pedir(`/api/salas/${id}/mensajes`, { method: "POST", body: JSON.stringify({ texto }) }),
  borrador: (id: string, texto: string) => pedir(`/api/salas/${id}/borrador`, { method: "PUT", body: JSON.stringify({ texto }) }),
  clonarDemo: (minuto: number) => pedir<SalaPublica>(`/api/demo/clonar?minuto=${minuto}`, { method: "POST" }),
};

/** Estado de la sala en vivo: snapshot inicial + eventos SSE del servidor. */
export function useSala(id: string | null, onEvento?: (ev: EventoGuion, de: string) => void) {
  const [sala, setSala] = useState<SalaPublica | null>(null);
  const [escribiendo, setEscribiendo] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [conectado, setConectado] = useState(false);
  const cb = useRef(onEvento);
  cb.current = onEvento;

  useEffect(() => {
    if (!id) return;
    setError(null);
    // Modo captura (?captura=1): una sola lectura, sin SSE, para que Chrome headless pueda terminar.
    if (new URLSearchParams(location.search).has("captura")) {
      api.sala(id).then(setSala, (e) => setError(e.message));
      return;
    }
    const es = new EventSource(`/api/salas/${id}/eventos`);
    es.onopen = () => setConectado(true);
    es.onerror = () => {
      setConectado(false);
      api.sala(id).catch((e) => {
        setError(e.message);
        es.close();
      });
    };
    es.onmessage = (m) => {
      const ev = JSON.parse(m.data) as EventoSSE;
      switch (ev.tipo) {
        case "estado":
          setSala(ev.sala);
          break;
        case "mensaje":
          setSala((s) => (s && !s.mensajes.some((x) => x.id === ev.mensaje.id) ? { ...s, mensajes: [...s.mensajes, ev.mensaje] } : s));
          break;
        case "delta":
          setSala((s) => (s ? { ...s, mensajes: s.mensajes.map((x) => (x.id === ev.id ? { ...x, texto: x.texto + ev.texto } : x)) } : s));
          break;
        case "fin_mensaje":
          setSala((s) =>
            s
              ? {
                  ...s,
                  mensajes: s.mensajes.some((x) => x.id === ev.mensaje.id)
                    ? s.mensajes.map((x) => (x.id === ev.mensaje.id ? ev.mensaje : x))
                    : [...s.mensajes, ev.mensaje],
                }
              : s,
          );
          break;
        case "escribiendo":
          setEscribiendo(ev.nombres);
          break;
        case "reloj":
          setSala((s) => (s ? { ...s, minuto: ev.minuto, estado: ev.estado } : s));
          break;
        case "borrador":
          setSala((s) => (s ? { ...s, borrador: ev.texto } : s));
          break;
        case "evento":
          setSala((s) => (s ? { ...s, eventosLanzados: s.eventosLanzados.includes(ev.evento.id) ? s.eventosLanzados : [...s.eventosLanzados, ev.evento.id] } : s));
          cb.current?.(ev.evento, ev.de);
          break;
      }
    };
    return () => es.close();
  }, [id]);

  return { sala, escribiendo, error, conectado };
}

/** Minuto simulado interpolado en el cliente entre los avisos del servidor. */
export function useMinuto(sala: SalaPublica | null) {
  const [now, setNow] = useState(Date.now());
  const ref = useRef({ base: 0, at: Date.now() });
  useEffect(() => {
    if (sala) ref.current = { base: sala.minuto, at: Date.now() };
  }, [sala?.minuto, sala?.estado]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!sala) return 0;
  if (sala.estado !== "en_curso") return sala.minuto;
  return Math.min(180, ref.current.base + (now - ref.current.at) / sala.msPorMinuto);
}

export const horaSim = (min: number) => {
  const t = 9 * 60 + Math.floor(min);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
