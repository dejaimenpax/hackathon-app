import { useEffect, useState } from "react";
import type { Attendee } from "@shared/domain";
import { api } from "@/api/client";
import { session } from "@/api/session";

/**
 * Quién soy en este evento: mi perfil guardado en el dispositivo o, en la demo, el del presentador.
 * Misma regla que EventScreen. undefined = cargando, null = sin perfil.
 */
export function useMe(code: string) {
  const [me, setMe] = useState<Attendee | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.event(code).then(({ attendees }) => {
      const saved = session.getMe(code);
      const found = saved && attendees.find((a) => a.id === saved.id);
      if (found) return setMe(found);
      const demo = !session.loggedOut(code) ? attendees.find((a) => a.demoMe) : undefined;
      if (demo) session.setMe(code, demo);
      setMe(demo ?? null);
    }).catch((e) => setError((e as Error).message));
  }, [code]);
  return { me, error };
}
