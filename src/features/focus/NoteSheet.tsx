import { useState } from "react";
import { api } from "@/api/client";
import { Avatar, MicIcon, Sheet } from "@/ui/components";
import { useDictation } from "@/ui/useDictation";
import type { Talk } from "./notebook";

/**
 * "Ya hemos hablado": una nota rápida, escrita o dictada, que se resume sola.
 * Pensada para hacerla en 20 segundos, justo al despedirte, antes de que se te olvide.
 */
export function NoteSheet({ who, onSave, onClose }: {
  who: { id: string; name: string; photo?: string } | null;
  onSave: (t: Talk) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const mic = useDictation((t) => setText((cur) => `${cur} ${t}`.trim()));
  const name = who?.name ?? "Conversación en grupo";

  async function save(withNote: boolean) {
    const base: Talk = { id: who?.id ?? `grupo-${Date.now()}`, name, photo: who?.photo, at: new Date().toISOString() };
    const body = text.trim();
    if (!withNote || !body) return onSave(base);
    setBusy(true);
    try {
      onSave({ ...base, text: body, note: await api.summarizeNote(body, who?.name) });
    } catch {
      onSave({ ...base, text: body }); // sin resumen, pero la nota no se pierde
    }
  }

  return (
    <Sheet onClose={onClose}>
      <div className="center" style={{ padding: "16px 20px 6px" }}>
        {who && <div style={{ display: "inline-block" }}><Avatar src={who.photo} name={who.name} size={64} /></div>}
        <div className="sheet-name" style={{ fontSize: 24 }}>{name}</div>
        <p className="row-sub" style={{ marginTop: 8 }}>
          ¿Qué te llevas de esta conversación? Dilo como te salga: de qué hablasteis y si quedasteis en algo. Lo resumimos por ti y se queda solo en este móvil.
        </p>
      </div>
      {mic.listening ? (
        <div className="focus-live" aria-live="polite">
          <span className="zone-dot" /> {mic.text || "Te escucho…"}
          <span className="zone-count"> {mic.seconds}s</span>
        </div>
      ) : (
        <textarea className="big" value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 120 }}
          placeholder="Ej.: vivió en Bolonia como yo, organiza un torneo de pádel en junio, quedamos en escribirnos la semana que viene" />
      )}
      {mic.error && <p className="section-footer" role="alert">{mic.error}</p>}
      <div style={{ padding: "16px 20px 0", display: "grid", gap: 10 }}>
        {mic.listening ? (
          <>
            <button className="btn" onClick={mic.send}>Listo</button>
            <button className="btn plain" onClick={mic.cancel}>Cancelar</button>
          </>
        ) : (
          <>
            <button className="btn" disabled={busy || !text.trim()} onClick={() => save(true)}>{busy ? <span className="spinner" /> : "Resumir y guardar"}</button>
            <button className="btn secondary" disabled={busy} onClick={mic.start}><MicIcon size={18} /> Dictar</button>
            <button className="btn plain" disabled={busy} onClick={() => save(false)}>Guardar sin nota</button>
          </>
        )}
      </div>
    </Sheet>
  );
}
