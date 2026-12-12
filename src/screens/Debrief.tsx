import { useEffect, useState } from "react";
import { api, local } from "../api";
import { TalkChat, type TalkMsg } from "../components/TalkChat";
import { today } from "../lib/day";
import type { Note, Talked } from "../lib/types";

interface State { step: "chat" | "nota"; msgs: TalkMsg[]; note: Note }
const EMPTY: Note = { summary: "", topics: [], steps: [] };
const WHO = { me: "Tú", other: "", both: "Los dos" };

/** Después de hablar con alguien: la IA pregunta de qué y en qué habéis quedado, y la persona revisa la nota. */
export function Debrief({ code, otherId }: { code: string; otherId: string }) {
  const me = local.getMe(code);
  const KEY = `coincide:hablado:${code}:${otherId}`; // no se pierde si se cierra el panel a medias
  const [p, setP] = useState<Talked | null>(null);
  const [s, setS] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const back = `#/e/${code}/perfil`;

  useEffect(() => {
    if (!me) { location.hash = `/e/${code}`; return; }
    api.people(code, me.id).then((r) => {
      const found = r.people.find((x) => x.id === otherId);
      if (!found) { location.hash = `/e/${code}/${otherId}`; return; }
      setP(found);
      let saved: State | null = null;
      try { saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); } catch { /* empieza de cero */ }
      const name = found.name.split(" ")[0];
      setS(saved ? { ...saved, msgs: saved.msgs.map((m) => ({ ...m, fresh: false })) } : {
        step: "chat", note: found.note ?? EMPTY,
        msgs: [{ role: "assistant", fresh: true, content: found.note ? `¿Qué quieres añadir o corregir de tu charla con ${name}?` : `¿De qué has hablado con ${name}? Cuéntamelo como te salga, y dime si habéis quedado en algo.` }],
      });
    }).catch((e) => setError(e.message));
  }, [code, otherId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); }, [KEY, s]);

  if (!me || !p || !s) return <main className="ob" aria-busy={!error}>{error && <p>{error}. <a href={back}>Volver a tu perfil</a></p>}</main>;
  const name = p.name.split(" ")[0];
  const patch = (x: Partial<State>) => setS((c) => c && { ...c, ...x });
  const setNote = (note: Note) => patch({ note });

  async function save() {
    if (!me || !s) return;
    setSaving(true); setError("");
    try { await api.saveNote(code, me.id, otherId, s.note); sessionStorage.removeItem(KEY); setS(null); location.hash = back; }
    catch (e) { setError((e as Error).message); setSaving(false); }
  }

  if (s.step === "chat") return (
    <TalkChat msgs={s.msgs} setMsgs={(f) => setS((c) => c && { ...c, msgs: f(c.msgs) })} canFinish={!!s.note.summary} endLabel="Ver la nota"
      ask={(history) => api.debrief(code, me.id, otherId, { history, note: s.note })}
      onReply={(r) => {
        const had = new Set(s.note.steps.map((x) => x.id));
        patch({ note: r.note });
        return r.note.steps.filter((x) => !had.has(x.id)).map((x) => x.text);
      }}
      left={<a className="text-link" href={back}>Ahora no</a>}
      notice={`Claude, de Anthropic, lee lo que cuentes para escribir tu nota. A ${name} solo le llegan los pasos que le toquen, cuando los guardes.`}
      onFinish={() => patch({ step: "nota" })} />
  );

  return (
    <main className="ob ob-summary pop">
      <h1>Tu charla con {name}</h1>
      <p>El resumen solo lo ves tú. Los pasos que le tocan a {name} también le llegan a su perfil, y puede eliminarlos si no son verdad.</p>
      <label className="note-label" htmlFor="resumen">De qué hablasteis</label>
      <textarea id="resumen" className="note-text" rows={3} value={s.note.summary} onChange={(e) => setNote({ ...s.note, summary: e.target.value })} />
      <h2>Próximos pasos</h2>
      {!s.note.steps.length && <p>No habéis quedado en nada.</p>}
      {s.note.steps.map((x) => (
        <div className="ob-fact" key={x.id}>
          <div>
            <b>{x.text}</b>
            <span className="when">{WHO[x.owner] || name}. Te lo recuerdo el
              <input type="date" className="date" value={x.due} min={today()} aria-label={`Cuándo recordarte: ${x.text}`}
                onChange={(e) => e.target.value && setNote({ ...s.note, steps: s.note.steps.map((y) => (y.id === x.id ? { ...y, due: e.target.value } : y)) })} />
            </span>
            {x.dropped ? <span>{name} lo ha eliminado</span> : x.owner !== "me" && <span className="to-other">A {name} le llega: «{x.theirs || x.text}»</span>}
          </div>
          <button className="del" aria-label={`Borrar ${x.text}`} onClick={() => setNote({ ...s.note, steps: s.note.steps.filter((y) => y.id !== x.id) })}>
            <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg>
          </button>
        </div>
      ))}
      {error && <div className="ob-error" role="alert">{error}</div>}
      <div className="ob-actions">
        <button className="btn" disabled={saving || (!s.note.summary.trim() && !s.note.steps.length)} onClick={save}>{saving ? <span className="spinner" /> : "Guardar"}</button>
        <button className="btn secondary" onClick={() => patch({ step: "chat", msgs: s.msgs.at(-1)?.content === MORE ? s.msgs : [...s.msgs, { role: "assistant", content: MORE, fresh: true }] })}>Contar algo más</button>
      </div>
    </main>
  );
}
const MORE = "Dime, ¿qué falta?";
