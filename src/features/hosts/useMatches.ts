import { useCallback, useEffect, useState } from "react";
import { api, type MatchesResponse } from "@/api/client";
import { session } from "@/api/session";
import { CODE } from "./hosts";

export type Matches =
  | { status: "loading" | "error" | "new" } // new: aún no tiene perfil
  | { status: "ready"; data: MatchesResponse };

const DEMO_ID = "demo-sergio";

/** Coincide sin interfaz: pide las coincidencias y cada plataforma las pinta a su manera. */
export function useMatches() {
  const [m, setM] = useState<Matches>({ status: "loading" });
  const load = useCallback(async () => {
    const id = session.getMe(CODE)?.id ?? (session.loggedOut(CODE) ? null : DEMO_ID);
    if (!id) return setM({ status: "new" });
    try {
      setM({ status: "ready", data: await api.matches(CODE, id).catch((e) => { if (id === DEMO_ID) throw e; return api.matches(CODE, DEMO_ID); }) });
    } catch { setM({ status: "error" }); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { m, load };
}
