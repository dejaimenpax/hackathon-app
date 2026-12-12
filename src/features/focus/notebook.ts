import { useCallback, useState } from "react";
import type { NoteSummary, PlanView } from "@/api/client";

// Cuaderno del evento: plan, con quién has hablado y tus notas. Vive solo en este dispositivo:
// las notas hablan de otras personas y no deben acabar en el servidor ni verlas nadie más.

export interface Talk {
  /** Id de la persona, o `grupo-<fecha>` si fue una conversación en grupo. */
  id: string;
  name: string;
  photo?: string;
  at: string;
  text?: string;
  note?: NoteSummary;
}

export interface Notebook {
  minutes: number;
  goal: string;
  startedAt: string | null;
  plan: PlanView | null;
  talks: Talk[];
  skipped: string[];
}

const EMPTY: Notebook = { minutes: 30, goal: "", startedAt: null, plan: null, talks: [], skipped: [] };
const KEY = (code: string, meId: string) => `coincide:foco:${code}:${meId}`;

function read(code: string, meId: string): Notebook {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY(code, meId)) ?? "{}") }; } catch { return EMPTY; }
}

export function useNotebook(code: string, meId: string) {
  const [nb, setNb] = useState(() => read(code, meId));
  const update = useCallback((f: (n: Notebook) => Notebook) => {
    setNb((cur) => {
      const next = f(cur);
      localStorage.setItem(KEY(code, meId), JSON.stringify(next));
      return next;
    });
  }, [code, meId]);
  const reset = useCallback(() => {
    localStorage.removeItem(KEY(code, meId));
    setNb(EMPTY);
  }, [code, meId]);
  return [nb, update, reset] as const;
}

/** Minutos que quedan del tiempo que dijiste tener (nunca negativo). */
export function minutesLeft(nb: Notebook, now = Date.now()) {
  if (!nb.startedAt) return nb.minutes;
  return Math.max(0, Math.round(nb.minutes - (now - Date.parse(nb.startedAt)) / 60_000));
}

/** Resumen en texto plano para copiar (al correo, a tus notas...). */
export function recapText(eventName: string, talks: Talk[]) {
  const lines = [`Mi resumen de ${eventName}`, ""];
  for (const t of talks) {
    lines.push(`· ${t.name}${t.note ? `: ${t.note.summary}` : ""}`);
    t.note?.points.forEach((p) => lines.push(`   - ${p}`));
    if (t.note?.followUp) lines.push(`   → Pendiente: ${t.note.followUp}`);
    else if (!t.note && t.text) lines.push(`   - ${t.text}`);
  }
  return lines.join("\n");
}
