import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Inbox, type Thread } from "../api";
import type { ChatMessage } from "../lib/types";
import { Avatar, Chevron, Glyph, Nav, useToast } from "../components/ui";
import { MeetSheet } from "../components/Meet";
import { useMe, when } from "./Profile";

const first = (n: string) => n.split(" ")[0];
const QUICK = ["¿En qué sala estás?", "¿Nos vemos en el café?", "Te veo en 5 minutos"];
const Spinner = () => <div style={{ display: "grid", placeItems: "center", height: "60vh", color: "var(--ink2)" }}><span className="spinner" /></div>;

/** Bandeja: conversaciones con avisos de no leídos y a quién puedes escribir. */
export function InboxScreen({ code }: { code: string }) {
  const { me } = useMe(code);
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const meId = me?.id;
  useEffect(() => {
    if (!meId) return;
    const f = () => api.inbox(code, meId).then(setInbox).catch(() => {});
    f();
    const t = setInterval(f, 3000);
    return () => clearInterval(t);
  }, [code, meId]);
  if (!me || !inbox) return <Spinner />;

  return (
    <>
      <Nav left={<a className="nav-btn" href={`#/e/${code}`}><Chevron /> Sala</a>} title="Mensajes"
        right={<a href={`#/e/${code}/perfil`} aria-label="Tu perfil" className="me-btn"><Avatar src={me.photo} name={me.name} size={34} /></a>} />
      <div className="large-title">Mensajes</div>
      <p className="subtitle">Para quedar en la sala. Solo puedes escribir a quien Coincide te recomienda o a quien ya has saludado, y solo si acepta mensajes.</p>

      {inbox.conversations.length > 0 ? (
        <div className="people">
          {inbox.conversations.map((c) => (
            <a key={c.other.id} className={`person convo ${c.unread ? "unread" : ""}`} href={`#/e/${code}/chat/${c.other.id}`}>
              <Avatar src={c.other.photo} name={c.other.name} size={52} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="person-name"><span>{c.other.name}</span><span className="row-time">{when(c.last.at)}</span></div>
                <div className="convo-line">
                  <span>{c.typing ? "escribiendo…" : `${c.last.from === me.id ? "Tú: " : ""}${c.last.text}`}</span>
                  {c.unread > 0 && <span className="badge static" aria-label={`${c.unread} sin leer`}>{c.unread}</span>}
                </div>
              </div>
            </a>
          ))}
        </div>
      ) : <p className="off-note">Aún no has escrito a nadie.</p>}

      {inbox.contacts.length > 0 && (
        <>
          <div className="section-header">Puedes escribir a</div>
          <div className="group">
            {inbox.contacts.slice(0, 8).map((c) => (
              <a key={c.other.id} className="row link-row" href={`#/e/${code}/chat/${c.other.id}`}>
                <Avatar src={c.other.photo} name={c.other.name} size={40} />
                <div className="row-main"><div className="row-title">{c.other.name}</div><div className="row-sub">{c.reason}</div></div>
                <span className="chev"><Chevron dir="right" /></span>
              </a>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** Conversación 1 a 1. En la demo, la otra persona contesta interpretada (Claude o reglas) y se marca. */
export function ChatScreen({ code, otherId }: { code: string; otherId: string }) {
  const { me } = useMe(code);
  const [t, setT] = useState<Thread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const [meet, setMeet] = useState(false);
  const [toast, setToast] = useToast();
  const scroller = useRef<HTMLDivElement>(null);
  const meId = me?.id;

  const load = useCallback(() => {
    if (!meId) return;
    api.thread(code, meId, otherId).then((r) => { setT(r); setPending((p) => p.filter((x) => !r.messages.some((m) => m.text === x.text && m.from === x.from))); })
      .catch((e) => setError((e as Error).message));
  }, [code, meId, otherId]);
  useEffect(() => {
    load();
    const i = setInterval(load, 1500); // sondeo corto: fiable detrás del proxy de Vite y del iframe de Luma
    return () => clearInterval(i);
  }, [load]);

  const msgs = [...(t?.messages ?? []), ...pending];
  const count = msgs.length + (t?.typing ? 1 : 0);
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }); }, [count]);

  async function send(v = text) {
    const body = v.trim();
    if (!body || !meId || !t?.allowed.ok) return;
    setText("");
    setPending((p) => [...p, { id: `tmp-${Date.now()}`, eventCode: code, from: meId, to: otherId, text: body, at: new Date().toISOString() }]);
    try { await api.send(code, meId, otherId, body); load(); } catch (e) { setPending([]); setToast((e as Error).message); }
  }

  if (error) return <p className="subtitle center" style={{ marginTop: 80 }}>{error}. <a href={`#/e/${code}`}>Volver a la sala</a></p>;
  if (!me || !t) return <Spinner />;
  const name = first(t.other.name);

  return (
    <div className="dm">
      <div className="dm-head">
        <a className="nav-btn" href={`#/e/${code}/mensajes`} aria-label="Mensajes"><Chevron /></a>
        <a className="dm-who" href={`#/e/${code}/${t.other.id}`}>
          <Avatar src={t.other.photo} name={t.other.name} size={40} />
          <div style={{ minWidth: 0 }}>
            <div className="dm-name">{t.other.name}</div>
            <div className="dm-sub">{t.typing ? "escribiendo…" : t.reason ?? "Ver su ficha"}</div>
          </div>
        </a>
      </div>
      <div className="dm-meet">
        {t.met
          ? <span><Glyph name="check" size={14} /> Os habéis visto. 10 puntos para cada uno.</span>
          : <><span>¿Ya os habéis visto?</span><button className="btn small secondary" onClick={() => setMeet(true)}>Confirmar encuentro</button></>}
      </div>

      <div className="dm-scroll" ref={scroller}>
        {t.simulated && <p className="dm-note">Demo: {name} no está aquí. Sus respuestas se simulan con lo que ha compartido en Coincide.</p>}
        {!msgs.length && <p className="dm-note">Escríbele para quedar. {t.other.findHint ? `Pista para encontrarle: ${t.other.findHint.charAt(0).toLowerCase() + t.other.findHint.slice(1)}.` : "No ha dejado pista de dónde está."}</p>}
        {msgs.map((m) => m.from === me.id
          ? <div key={m.id} className={`msg-user ${m.id.startsWith("tmp-") ? "sending" : ""}`}>{m.text}</div>
          : (
            <div key={m.id} className="msg-them-wrap">
              <div className="msg-them">{m.text}</div>
              <div className="msg-meta">{when(m.at, false)}{m.simulated && <> · respuesta simulada{m.via === "claude" ? " con Claude" : ", texto de respaldo"}</>}</div>
            </div>
          ))}
        {t.typing && <div className="msg-them-wrap"><div className="msg-them typing" aria-label={`${name} está escribiendo`}><span className="dots"><i /><i /><i /></span></div></div>}
      </div>

      {t.allowed.ok ? (
        <div className="dm-foot">
          <div className="quick">
            {QUICK.map((q) => <button key={q} className="chip" onClick={() => send(q)}>{q}</button>)}
          </div>
          <div className="ask-input">
            <textarea rows={1} placeholder={`Escribe a ${name}`} value={text} aria-label={`Mensaje para ${name}`}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <button className={`ask-send ${text.trim() ? "on" : ""}`} disabled={!text.trim()} onClick={() => send()} aria-label="Enviar"><Glyph name="send" size={18} stroke={2} /></button>
          </div>
        </div>
      ) : <p className="dm-blocked">{t.allowed.why}</p>}

      {meet && <MeetSheet code={code} me={me} a={t.other} onClose={() => setMeet(false)} onDone={() => { setMeet(false); load(); setToast("Encuentro confirmado. 10 puntos para cada uno"); }} />}
      {toast}
    </div>
  );
}
