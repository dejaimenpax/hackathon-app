import { useCallback, useEffect, useState } from "react";
import type { Attendee } from "@shared/domain";
import { api } from "@/api/client";
import { session } from "@/api/session";
import { CODE } from "./constants";

/** Asistentes de la sala y quién soy yo (perfil guardado o, si no, el del presentador de la demo). */
export function useRoom() {
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState(false);
  const [me, setMe] = useState<Attendee | null>(null);
  const load = useCallback(() => {
    api.event(CODE).then(({ attendees }) => {
      setError(false);
      setAttendees(attendees);
      const saved = session.getMe(CODE);
      setMe(attendees.find((a) => a.id === saved?.id) ?? (session.loggedOut(CODE) ? null : attendees.find((a) => a.demoMe) ?? null));
    }).catch(() => setError(true));
  }, []);
  useEffect(load, [load]);
  return { attendees, me, error, load };
}
