import { useState } from "react";
import { api, type Note } from "../api";
import type { Attendee } from "../lib/types";
import { useSpeech } from "../lib/speech";
import { demoHelpers, Glyph, Via } from "./ui";

const first = (n: string) => n.split(" ")[0];

/** Notas de ejemplo para presentar (con las ayudas de #/demo). */
const EXAMPLES: Record<string, string> = {
  R037: "Hemos hablado de la serie A de Cendivia y de si a Carla le compensa hacer el MBA. Le paso el contacto de Marta, la socia del fondo que lideró nuestra semilla, que hizo el MBA y se lo puede contar. Le mando el deck de la serie A. Carla me revisa el deck con ojos de fondo y me presenta a una compañera suya que estuvo en venture. Y quedamos en jugar al pádel cuando vaya a Barcelona.",
};
const example = (a: Attendee) => EXAMPLES[a.id] ?? `Hablamos de lo que hace ${first(a.name)} y de lo que busco yo. Le mando un mensaje esta semana y ${first(a.name)} me pasa el contacto de alguien de su equipo.`;

/** Compromisos: quién hace qué. Marcables como hechos si se pasa onToggle. */
export function Commitments({ note, name, onToggle }: { note: Note; name: string; onToggle?: (id: string, done: boolean) => void }) {
  if (!note.compromisos.length) return <p className="row-sub" style={{ margin: 0 }}>No quedasteis en nada concreto.</p>;
  return (
    <ul className="commits">
      {note.compromisos.map((c) => (
        <li key={c.id} className={c.done ? "done" : ""}>
          {onToggle
            ? <button role="checkbox" aria-checked={c.done} className={`tick ${c.done ? "on" : ""}`} onClick={() => onToggle(c.id, !c.done)} aria-label={`${c.done ? "Desmarcar" : "Marcar como hecho"}: ${c.texto}`}>{c.done && <Glyph name="check" size={12} stroke={2.4} />}</button>
            : <span className="tick static" aria-hidden />}
          <span><b>{c.owner === "me" ? "Tú" : name}:</b> {c.texto.charAt(0).toLowerCase() + c.texto.slice(1)}</span>
        </li>
      ))}
    </ul>
  );
}

/** "¿De qué habéis hablado?" justo después de confirmar el encuentro. Voz (dictado del navegador) o texto; se puede saltar. */
export function NoteForm({ code, me, other, initial, onDone }: { code: string; me: Attendee; other: Attendee; initial?: string; onDone: (note: Note | null) => void }) {
  const [text, setText] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const speech = useSpeech((t) => setText((p) => (p.trim() ? `${p.trim()} ${t}` : t)));
  const name = first(other.name);

  async function save() {
    if (!text.trim()) return;
    if (speech.listening) speech.stop();
    setBusy(true);
    setErr(null);
    try { setNote(await api.saveNote(code, me.id, other.id, text)); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  if (note)
    return (
      <div className="note-out pop">
        <div className="tag">Apuntado</div>
        <p className="note-sum">{note.resumen}</p>
        {note.temas.length > 0 && <div className="note-topics">{note.temas.map((t) => <span key={t}>{t}</span>)}</div>}
        <div className="section-header" style={{ margin: "18px 0 8px" }}>Lo que quedasteis en hacer</div>
        <Commitments note={note} name={name} />
        <Via via={note.via} />
        <p className="section-footer" style={{ margin: "12px 0 0" }}>Mañana te lo recordamos con un mensaje para {name} ya redactado.</p>
        <div style={{ marginTop: 18 }}><button className="btn" onClick={() => onDone(note)}>Listo</button></div>
      </div>
    );

  return (
    <div className="note-form">
      <div className="sheet-name" style={{ fontSize: 24, marginTop: 4 }}>¿De qué habéis hablado?</div>
      <p className="subtitle" style={{ margin: "8px 0 14px" }}>Dilo en voz alta o escríbelo, en dos frases. Sacamos los temas y lo que quedasteis en hacer. Es privado: solo lo ves tú.</p>
      <div className="note-field">
        {speech.listening
          ? <div className="note-live" aria-live="polite">{speech.interim || "Te escucho…"}</div>
          : <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Por ejemplo: le paso el contacto de mi socio y ${name} me manda el deck`} aria-label="Nota del encuentro" />}
        {speech.supported && (
          <button type="button" className={`mic ${speech.listening ? "on" : ""}`} disabled={busy}
            onClick={() => (speech.listening ? speech.stop() : speech.start())} aria-label={speech.listening ? "Parar de grabar" : "Dictar la nota"}>
            {speech.listening ? <span className="mic-stop" /> : <Glyph name="mic" size={20} />}
          </button>
        )}
      </div>
      {speech.error && <p className="speech-err" style={{ marginTop: 8 }}>{speech.error}</p>}
      {err && <p className="speech-err" style={{ marginTop: 8 }}>{err}</p>}
      {demoHelpers() && !text && <button type="button" className="link" style={{ marginTop: 8 }} onClick={() => setText(example(other))}>Nota de ejemplo</button>}
      <div style={{ marginTop: 16, display: "grid", gap: 6 }}>
        <button className="btn" disabled={!text.trim() || busy || speech.listening} onClick={save}>{busy ? <span className="spinner" /> : "Guardar nota"}</button>
        <button className="btn plain" onClick={() => onDone(null)} disabled={busy}>Ahora no</button>
      </div>
    </div>
  );
}
