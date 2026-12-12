import { useCallback, useEffect, useState } from "react";
import { api, local, type After, type AfterMeeting, type Channel, type Note } from "../api";
import type { Attendee } from "../lib/types";
import { Avatar, Chevron, demoHelpers, Glyph, Nav, Sheet, Switch, useToast, Via } from "../components/ui";
import { Commitments, NoteForm } from "../components/Note";
import { useMe, when } from "./Profile";

const first = (n: string) => n.split(" ")[0];
const day = (iso: string) => new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
const seen = (iso: string) => (new Date(iso).toDateString() === new Date(Date.now() - 864e5).toDateString() ? `ayer, ${when(iso, false)}` : when(iso));
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const Spinner = () => <div style={{ display: "grid", placeItems: "center", height: "60vh", color: "var(--ink2)" }}><span className="spinner" /></div>;

/** Al día siguiente: qué hablasteis, lo pendiente y un seguimiento ya redactado para cada encuentro. */
export function AfterScreen({ code }: { code: string }) {
  const { me, setMe } = useMe(code);
  const [data, setData] = useState<After | null>(null);
  const [noteFor, setNoteFor] = useState<Attendee | null>(null);
  const [toast, setToast] = useToast();
  const meId = me?.id;
  const load = useCallback(() => { if (meId) api.after(code, meId).then(setData).catch(() => {}); }, [code, meId]);
  useEffect(load, [load]);

  if (!me || !data) return <Spinner />;
  const n = data.meetings.length;
  const today = data.meetings.some((m) => isToday(m.at));
  const pending = data.meetings.reduce((s, m) => s + (m.note?.compromisos.filter((c) => !c.done).length ?? 0), 0);
  const together = data.meetings.flatMap((m) => m.together.map((e) => ({ e, who: m.other })));
  const events = [...new Map(together.map((t) => [t.e.id, t.e])).values()].sort((x, y) => x.date.localeCompare(y.date));
  const toNova = data.meetings.filter((m) => m.sent.length > 0);
  const members = toNova.filter((m) => m.novaMember).length, guests = toNova.length - members;

  async function nextDay() {
    const r = await api.nextDay(code, false);
    if (me && r.demoMe.id === me.id) { local.setMe(code, { ...me, ...r.demoMe }); setMe({ ...me, ...r.demoMe }); }
    load();
  }

  return (
    <>
      <Nav left={<a className="nav-btn" href={`#/e/${code}/perfil`}><Chevron /> Perfil</a>} title="Al día siguiente" />
      <div className="eyebrow">{[data.event.name, data.event.date].filter(Boolean).join(" · ")}</div>
      <div className="large-title">
        {n === 0 ? "Aún no has confirmado ningún encuentro" : `${today ? "Hoy has conocido" : "Ayer conociste"} a ${n} ${n === 1 ? "persona" : "personas"}`}
      </div>
      <p className="subtitle">
        {n ? `Lo que hablasteis, lo que quedasteis en hacer y un mensaje para cada una, ya redactado.${pending ? ` Te quedan ${pending} ${pending === 1 ? "compromiso" : "compromisos"} por cumplir.` : ""}` : "Cuando confirmes un encuentro en la sala, aquí tendrás lo que hablasteis y el seguimiento."}
        {today && demoHelpers() && <> <button className="link" onClick={nextDay}>Demo: pasar al día siguiente</button></>}
      </p>
      <p className="after-stat">En el kit de Nova, de 121 relaciones que nacieron en un evento, 85 llevan más de seis meses sin contacto. Lo que no se cierra al día siguiente se enfría.</p>

      {data.meetings.map((m) => (
        <MeetingCard key={m.other.id} code={code} me={me} m={m} reload={load} toast={setToast} onAddNote={() => setNoteFor(m.other)} />
      ))}
      {n === 0 && <div style={{ padding: "0 24px" }}><a className="btn secondary" href={`#/e/${code}`}>Ir a la sala</a></div>}

      {events.length > 0 && (
        <>
          <div className="section-header">Volvéis a coincidir</div>
          <div className="group">
            {events.map((e) => (
              <div className="row" key={e.id}>
                <div className="row-emoji"><Glyph name="ticket" /></div>
                <div className="row-main">
                  <div className="row-title">{together.filter((t) => t.e.id === e.id).map((t) => first(t.who.name)).join(" y ")} también {together.filter((t) => t.e.id === e.id).length > 1 ? "van" : "va"} a {e.name}</div>
                  <div className="row-sub">{day(e.date)} · {e.city} <span className="sim">evento simulado</span></div>
                </div>
              </div>
            ))}
          </div>
          <p className="section-footer">Eventos futuros de Luma simulados para la demo. Un buen momento para cerrar lo pendiente en persona.</p>
        </>
      )}

      {n > 0 && (
        <div className="nova-line">
          <span>
            {toNova.length
              ? members
                ? `${members === 1 ? `${first(toNova.find((m) => m.novaMember)!.other.name)} ya tiene` : `${members} personas ya tienen`} encuentro y seguimiento: puedes proponerlo como presentación de Gravity en Nova.${guests ? ` ${guests} no ${guests === 1 ? "es miembro" : "son miembros"}: invítales a Nova.` : ""}`
                : `Quien conociste no es miembro de Nova: invítale.`
              : "Cuando envíes un seguimiento, podrás proponerlo como presentación de Gravity en Nova."}
          </span>
          {toNova.length > 0 && <button className="btn small secondary" onClick={() => setToast("Demo: no hay integración con Nova")}>{members ? "Proponer en Nova" : "Invitar a Nova"}</button>}
        </div>
      )}

      {noteFor && (
        <Sheet onClose={() => { setNoteFor(null); load(); }}>
          <div style={{ padding: "18px 24px 0" }}>
            <NoteForm code={code} me={me} other={noteFor} onDone={() => { setNoteFor(null); load(); }} />
          </div>
        </Sheet>
      )}
      {toast}
    </>
  );
}

function MeetingCard({ code, me, m, reload, toast, onAddNote }: { code: string; me: Attendee; m: AfterMeeting; reload: () => void; toast: (s: string) => void; onAddNote: () => void }) {
  const name = first(m.other.name);
  const [note, setNote] = useState<Note | null>(m.note);
  const [msg, setMsg] = useState(m.followup?.text ?? "");
  const [via, setVia] = useState(m.followup?.via);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState<Channel | null>(null);
  const [rating, setRating] = useState(m.rating);
  useEffect(() => setNote(m.note), [m.note]);

  const write = useCallback(async () => {
    setWriting(true);
    try { const r = await api.followup(code, me.id, m.other.id); setMsg(r.text); setVia(r.via); } catch (e) { toast((e as Error).message); } finally { setWriting(false); }
  }, [code, me.id, m.other.id, toast]);
  // Se redacta al abrir si aún no está en caché (en la demo ya lo está y no se vuelve a pagar).
  useEffect(() => { if (!m.followup) write(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(id: string, done: boolean) {
    if (!note) return;
    setNote({ ...note, compromisos: note.compromisos.map((c) => (c.id === id ? { ...c, done } : c)) });
    try { await api.commitment(code, me.id, m.other.id, id, done); reload(); } catch (e) { toast((e as Error).message); }
  }
  async function send(channel: Channel) {
    if (!msg.trim()) return;
    setBusy(channel);
    try {
      if (channel === "copiado") await navigator.clipboard.writeText(msg).catch(() => {});
      await api.sendFollowup(code, me.id, m.other.id, channel, msg);
      toast(channel === "chat" ? `Enviado a ${name} por el chat` : channel === "copiado" ? "Copiado" : `Demo: no se envía de verdad por ${channel}`);
      reload();
    } catch (e) { toast((e as Error).message); } finally { setBusy(null); }
  }
  async function rate(v: "si" | "algo" | "no") {
    setRating(v);
    await api.rate(code, me.id, m.other.id, v).catch(() => {});
  }
  async function remind(on: boolean) {
    try { await api.remind(code, me.id, m.other.id, on); reload(); toast(on ? "Te lo recordamos en 60 días, una sola vez" : "Recordatorio quitado"); } catch (e) { toast((e as Error).message); }
  }

  const pending = note?.compromisos.filter((c) => !c.done).length ?? 0;
  const sentChat = m.sent.includes("chat"), sentOut = m.sent.find((c) => c === "LinkedIn" || c === "email");
  const remindDay = new Date(Date.now() + 60 * 864e5).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

  return (
    <section className="after-card pop" aria-label={`Encuentro con ${m.other.name}`}>
      <a className="after-head" href={`#/e/${code}/${m.other.id}`} style={{ textDecoration: "none", color: "inherit" }}>
        <Avatar src={m.other.photo} name={m.other.name} size={48} />
        <div style={{ minWidth: 0 }}>
          <div className="person-name">{m.other.name}</div>
          <div className="row-sub">Os visteis {seen(m.at)}</div>
        </div>
      </a>

      <div className="after-block">
        <div className="after-label"><span>Qué hablasteis</span>{note && <Via via={note.via} />}</div>
        {note ? (
          <>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>{note.resumen}</p>
            {note.temas.length > 0 && <div className="note-topics">{note.temas.map((t) => <span key={t}>{t}</span>)}</div>}
          </>
        ) : (
          <div className="between" style={{ alignItems: "center" }}>
            <span className="row-sub" style={{ margin: 0 }}>No tomaste nota.</span>
            <button className="btn small secondary" onClick={onAddNote}><Glyph name="mic" size={14} /> Añadir nota</button>
          </div>
        )}
      </div>

      {note && note.compromisos.length > 0 && (
        <div className="after-block">
          <div className="after-label"><span>Lo que quedasteis en hacer</span><span style={{ letterSpacing: 0, textTransform: "none", fontWeight: 400 }}>{note.compromisos.length - pending} de {note.compromisos.length} hechos</span></div>
          <Commitments note={note} name={name} onToggle={toggle} />
        </div>
      )}

      <div className="after-block">
        <div className="after-label"><span>Mensaje para {name}</span>{via && !writing && <Via via={via} />}</div>
        {writing && !msg ? <div className="dots" aria-label="Redactando"><i /><i /><i /></div> : (
          <div className="followup"><textarea value={msg} onChange={(e) => setMsg(e.target.value)} aria-label={`Mensaje para ${name}`} rows={5} /></div>
        )}
        {m.other.intent?.queLeHaceContestar && <p className="row-sub clamp" style={{ marginTop: 8 }} title={m.other.intent.queLeHaceContestar}>Adaptado a lo que le hace contestar a {name}: {m.other.intent.queLeHaceContestar.charAt(0).toLowerCase() + m.other.intent.queLeHaceContestar.slice(1)}</p>}
        <div className="after-actions">
          {m.canChat && <button className="btn small" disabled={!msg.trim() || !!busy || writing} onClick={() => send("chat")}>{busy === "chat" ? <span className="spinner" /> : <><Glyph name="msg" size={14} /> Enviar por el chat</>}</button>}
          {m.channel && <button className="btn small secondary" disabled={!msg.trim() || !!busy || writing} onClick={() => send(m.channel!)}>Enviar por {m.channel}</button>}
          <button className="btn small secondary" disabled={!msg.trim() || !!busy} onClick={() => send("copiado")}>Copiar</button>
          <button className="link redo" disabled={writing} onClick={write}>{writing ? <span className="spinner" /> : "Redactar de nuevo"}</button>
        </div>
        {m.channel && <p className="row-sub" style={{ marginTop: 6 }}>{name} comparte {m.channel === "LinkedIn" ? "su LinkedIn" : "el email de su inscripción en Luma"}. En la demo, enviar por {m.channel} es simulado.</p>}
        {sentChat && <div className="sent-line"><Glyph name="check" size={14} /> Enviado por el chat de Coincide. <a className="link" href={`#/e/${code}/chat/${m.other.id}`}>Ver conversación</a></div>}
        {sentOut && <div className="sent-line"><Glyph name="check" size={14} /> Marcado como enviado por {sentOut} (simulado).</div>}
      </div>

      <div className="after-block rate">
        <span className="rate-q">¿Te sirvió conocer a {name}?</span>
        <span className="rate-opts" role="radiogroup" aria-label={`¿Te sirvió conocer a ${name}?`}>
          {([["si", "Sí"], ["algo", "Algo"], ["no", "No"]] as const).map(([v, t]) => (
            <button key={v} role="radio" aria-checked={rating === v} className={`chip ${rating === v ? "on" : ""}`} onClick={() => rate(v)}>{t}</button>
          ))}
        </span>
      </div>

      {m.together.length > 0 && (
        <div className="after-block">
          {m.together.slice(0, 1).map((e) => (
            <div className="together" key={e.id}><Glyph name="ticket" /><span>{name} también va a {e.name} <small>· {day(e.date)}, {e.city} · simulado</small></span></div>
          ))}
        </div>
      )}

      {(pending > 0 || m.reminder) && (
        <div className="after-block remind">
          <div>
            <div>Recordármelo en 60 días</div>
            <div className="row-sub">{m.reminder ? `Un solo aviso, el ${day(m.reminder)}, si sigue pendiente.` : `Un solo aviso, el ${remindDay}, si sigue pendiente.`}</div>
          </div>
          <Switch on={!!m.reminder} onChange={remind} label="Recordármelo en 60 días" />
        </div>
      )}
    </section>
  );
}
