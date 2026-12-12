import { useState } from "react";
import type { Attendee } from "@shared/domain";
import type { Match } from "@shared/matching";
import { firstName } from "@shared/text";
import { api } from "@/api/client";
import { Avatar, CatIcon, Sheet, useToast } from "@/ui/components";
import { FactsList } from "./FactsList";

/** Ficha de una persona: foto grande, lo que compartís y frase para romper el hielo. */
export function PersonSheet({ a, matches, onClose }: { a: Attendee; matches: Match[]; onClose: () => void }) {
  const [opener, setOpener] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useToast();
  const first = firstName(a.name);

  async function getOpener() {
    setLoading(true);
    try {
      const r = await api.icebreaker(first, matches.map((m) => m.text));
      setOpener(r.opener);
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Sheet onClose={onClose}>
      <div className="center" style={{ padding: "22px 20px 4px" }}>
        <div style={{ display: "inline-block", padding: 6, borderRadius: "50%", border: "1px solid var(--line2)" }}>
          <Avatar src={a.photo} name={a.name} size={128} />
        </div>
        <div className="sheet-name">{a.name}</div>
        <div className="row-sub">Busca su cara en la sala</div>
      </div>

      {matches.length > 0 && (
        <>
          <div className="section-header">Lo que compartís</div>
          <div className="group">
            {matches.map((m) => (
              <div className="row" key={m.theirs.id}>
                <div className={`row-emoji ${m.strong ? "accent" : ""}`}><CatIcon cat={m.theirs.category} /></div>
                <div className="row-main"><div className="row-title" style={{ fontWeight: m.strong ? 500 : 400 }}>{m.text}</div>{m.theirs.detail && <div className="row-sub">{m.theirs.detail}</div>}</div>
              </div>
            ))}
          </div>
          <div className="section-header">Para romper el hielo</div>
          {opener ? (
            <div className="opener pop">“{opener}”</div>
          ) : (
            <div style={{ padding: "0 20px" }}>
              <button className="btn secondary" onClick={getOpener} disabled={loading}>
                {loading ? <span className="spinner" /> : `¿Cómo saludo a ${first}?`}
              </button>
            </div>
          )}
        </>
      )}

      <FactsList facts={a.facts} exclude={new Set(matches.map((m) => m.theirs.id))} />
      <div style={{ padding: "18px 20px 0" }}>
        <button className="btn plain" onClick={onClose}>Cerrar</button>
      </div>
      {toast}
    </Sheet>
  );
}
