import { useCallback, useEffect, useState } from "react";
import { api, local, type MatchesResponse } from "../api";
import type { Finding, Reminder } from "../lib/types";
import { CODE } from "./hosts";

export type Matches =
  | { status: "loading" | "error" | "new" } // new: aún no tiene perfil
  | { status: "ready"; data: MatchesResponse; reminders: Reminder[]; finding: Finding[] };

const DEMO_ID = "demo-sergio";

/** Coincide sin interfaz: pide las coincidencias y cada plataforma las pinta a su manera. */
export function useMatches() {
  const [m, setM] = useState<Matches>({ status: "loading" });
  const load = useCallback(async () => {
    const id = local.getMe(CODE)?.id ?? (local.loggedOut(CODE) ? null : DEMO_ID);
    if (!id) return setM({ status: "new" });
    try {
      const data = await api.matches(CODE, id).catch((e) => { if (id === DEMO_ID) throw e; return api.matches(CODE, DEMO_ID); });
      const reminders = await api.people(CODE, data.attendee.id).then((r) => r.reminders).catch(() => []); // sin ellos, el bloque sigue valiendo
      const finding = await api.find(CODE, data.attendee.id).catch(() => []);
      setM({ status: "ready", data, reminders, finding });
    } catch { setM({ status: "error" }); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Los avisos de quien te busca llegan sin recargar la página.
  const id = m.status === "ready" ? m.data.attendee.id : undefined;
  useEffect(() => {
    if (!id) return;
    const t = setInterval(() => api.find(CODE, id).then((finding) => setM((c) => (c.status === "ready" ? { ...c, finding } : c))).catch(() => {}), 2500);
    return () => clearInterval(t);
  }, [id]);
  const setFinding = (finding: Finding[]) => setM((c) => (c.status === "ready" ? { ...c, finding } : c));
  return { m, load, setFinding };
}
