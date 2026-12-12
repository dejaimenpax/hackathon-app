import { useEffect, useRef, useState } from "react";
import { api } from "@/api/client";
import { session } from "@/api/session";
import { Typewriter } from "@/ui/Typewriter";
import { CatIcon, Logo, Switch } from "@/ui/components";
import { useDictation } from "@/ui/useDictation";
import type { Attendee, Fact } from "@shared/domain";
import { CODE, type Host } from "./hosts";
import { Frame } from "./shared";

interface Msg { role: "user" | "assistant"; content: string; voice?: boolean; added?: string[]; fresh?: boolean }
interface State { step: "permiso" | "chat" | "resumen"; shareBack: boolean; msgs: Msg[]; facts: Fact[] }

// Se conserva al cambiar de vista en la maqueta, hasta guardar o empezar de nuevo.
const KEY = "coincide:onboarding";
const EMPTY: State = { step: "permiso", shareBack: false, msgs: [], facts: [] };
const saved = (): State => {
  try {
    const s: State = { ...EMPTY, ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") };
    return { ...s, msgs: s.msgs.map((m) => ({ ...m, fresh: false })) };
  } catch { return EMPTY; }
};
const tag = (f: Fact) => (f.year ? `${f.label} ${f.year}` : f.label);

export function Onboarding({ host }: { host: Host }) {
  const [s, setS] = useState<State>(saved);
  const [me, setMe] = useState<Attendee | null>(null);
  const [loadError, setLoadError] = useState(false);
  const patch = (p: Partial<State>) => setS((x) => ({ ...x, ...p }));

  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  // La persona ya está inscrita en la plataforma: de ahí sale su nombre.
  useEffect(() => {
    api.event(CODE).then(({ attendees }) => setMe(attendees.find((a) => a.demoMe) ?? null)).catch(() => setLoadError(true));
  }, []);

  if (loadError) return <Frame host={host} view="onboarding"><main className="ob"><p>No se ha podido cargar tu inscripción. Recarga la página.</p></main></Frame>;
  if (!me) return <Frame host={host} view="onboarding"><main className="ob" aria-busy="true" /></Frame>;
  const first = me.name.split(" ")[0];

  const start = () => patch({
    step: "chat",
    msgs: [{ role: "assistant", fresh: true, content: host.hello(first) }],
    facts: [],
  });

  return (
    <Frame host={host} view="onboarding">
      {s.step === "permiso" && <Consent host={host} me={me} shareBack={s.shareBack} onShare={(shareBack) => patch({ shareBack })} onAccept={start} />}
      {s.step === "chat" && <Chat name={me.name} s={s} setS={setS} onFinish={() => patch({ step: "resumen" })} onReset={() => setS(EMPTY)} />}
      {s.step === "resumen" && <Summary host={host} me={me} s={s} patch={patch} onReset={() => setS(EMPTY)} />}
    </Frame>
  );
}

/* ---------- 1. Permiso ---------- */

function Consent({ host, me, shareBack, onShare, onAccept }: { host: Host; me: Attendee; shareBack: boolean; onShare: (v: boolean) => void; onAccept: () => void }) {
  const [restored, setRestored] = useState(false);
  return (
    <main className="ob ob-consent pop">
      <div className="ob-link" aria-hidden><span className={`wm wm-${host.id}`}>{host.wordmark}</span><i /><Logo size={46} /></div>
      <h1>{me.name.split(" ")[0]}, ya tienes plaza. Ahora, ¿con quién coincides?</h1>
      <p>El organizador usa Coincide para que los invitados se conozcan por lo que tienen en común. Necesitamos tu permiso para empezar.</p>

      <div className="ob-perms">
        <section>
          <h2>{host.name} comparte con Coincide</h2>
          <p>{host.shares} Es necesario para crear tu perfil.</p>
        </section>
        <section className="ob-opt">
          <div>
            <h2>Coincide comparte con {host.name}</h2>
            <p>Lo que cuentes aquí, para no repetirlo en tus próximos eventos. Es opcional.</p>
          </div>
          <Switch on={shareBack} onChange={onShare} label={`Coincide comparte mi perfil con ${host.name}`} />
        </section>
      </div>

      <button className="btn" onClick={onAccept}>Permitir y empezar</button>
      <a className="btn plain" href={`#/${host.id}`}>Ahora no</a>
      <p className="ob-small">Vas a hablar con una IA: Claude, de Anthropic, lee tus respuestas para crear el perfil. Si hablas por el micrófono, tu navegador convierte el audio en texto y Coincide no guarda la grabación. Nadie de la sala ve nada hasta que tú lo apruebes al final.</p>
      <button className="ob-restore" disabled={restored} onClick={() => api.restoreDemoMe(CODE).then((a) => { session.setMe(CODE, a); setRestored(true); }).catch(() => {})}>
        {restored ? "Perfil de demo restaurado" : "Maqueta: restaurar el perfil de demo"}
      </button>
    </main>
  );
}

/* ---------- 2. Chat ---------- */

function Chat({ name, s, setS, onFinish, onReset }: { name: string; s: State; setS: (f: (x: State) => State) => void; onFinish: () => void; onReset: () => void }) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const alive = useRef(true);
  const mic = useDictation((t) => send(t, true));
  // Si la última palabra es de la persona, falta la respuesta (falló o cambió de vista).
  const waiting = s.msgs.at(-1)?.role === "user";

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const toBottom = () => { requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })); };
  useEffect(toBottom, [s.msgs.length, busy, error, ending, mic.listening, mic.text]);
  useEffect(() => { // el campo crece con el texto
    const el = box.current;
    if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 140)}px`; }
  }, [input, mic.listening]);

  async function ask(msgs: Msg[]) {
    setBusy(true); setError("");
    try {
      const r = await api.onboard(CODE, { name, history: msgs.map(({ role, content }) => ({ role, content })), facts: s.facts });
      if (!alive.current) return;
      const had = new Set(s.facts.map((f) => f.id));
      if (r.done) setEnding(true);
      setS((x) => ({ ...x, facts: r.facts, msgs: [...msgs, { role: "assistant", content: r.reply, fresh: true, added: r.facts.filter((f) => !had.has(f.id)).map(tag) }] }));
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  function send(text: string, voice = false) {
    const content = text.trim();
    if (!content || busy || waiting || ending) return;
    mic.clearError();
    if (!voice) setInput("");
    const msgs: Msg[] = [...s.msgs.map((m) => ({ ...m, fresh: false })), { role: "user", content, voice }];
    setS((x) => ({ ...x, msgs }));
    ask(msgs);
  }

  const locked = busy || waiting;
  const mmss = `${Math.floor(mic.seconds / 60)}:${String(mic.seconds % 60).padStart(2, "0")}`;

  return (
    <main className="ob ob-chat">
      <div className="ob-head">
        <span className="brand" style={{ fontSize: 17 }}><Logo size={26} /> Coincide</span>
        <div>
          <button onClick={onReset}>Reiniciar</button>
          {s.facts.length > 0 && !ending && <button onClick={onFinish}>Terminar ya</button>}
        </div>
      </div>

      <div className="ob-scroll" ref={scroller} aria-live="polite">
        {s.msgs.map((m, i) => m.role === "user" ? (
          <div key={i} className="msg-user">{m.voice && <span className="ob-voice"><MicIcon size={14} /> Nota de voz</span>}{m.content}</div>
        ) : (
          <div key={i} className="msg-ai">
            {m.added && m.added.length > 0 && <div className="ob-added">Apuntado: {m.added.join(", ")}</div>}
            <p><Typewriter text={m.content} animate={!!m.fresh} onDone={toBottom} /></p>
          </div>
        ))}
        {busy && <div className="dots" role="status" aria-label="Escribiendo"><i /><i /><i /></div>}
        {mic.listening && mic.text && <div className="msg-user ob-live">{mic.text}</div>}
        {!busy && waiting && <div className="ob-error">{error || "Falta la respuesta a tu último mensaje."} <button onClick={() => ask(s.msgs)}>Reintentar</button></div>}
      </div>

      {mic.error && <div className="ob-error ob-mic-error" role="alert">{mic.error}</div>}

      {ending ? (
        <div className="ob-end pop"><button className="btn" onClick={onFinish}>Ver mi perfil</button></div>
      ) : mic.listening ? (
        <div className="ob-rec">
          <button className="ob-cancel" onClick={mic.cancel}>Cancelar</button>
          <span><i /> {mmss}</span>
          <button className="ask-send on" onClick={mic.send} aria-label="Enviar nota de voz"><SendIcon /></button>
        </div>
      ) : (
        <form className="ask-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <textarea ref={box} rows={1} value={input} aria-label="Tu respuesta" placeholder="Escribe o pulsa el micro" onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); } }} />
          {input.trim()
            ? <button type="submit" className="ask-send on" disabled={locked} aria-label="Enviar"><SendIcon /></button>
            : <button type="button" className="ask-send on" disabled={locked} onClick={mic.start} aria-label="Grabar una nota de voz"><MicIcon size={19} /></button>}
        </form>
      )}
    </main>
  );
}

/* ---------- 3. Resumen ---------- */

function Summary({ host, me, s, patch, onReset }: { host: Host; me: Attendee; s: State; patch: (p: Partial<State>) => void; onReset: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fun = s.facts.filter((f) => f.fun);
  const rest = s.facts.filter((f) => !f.fun);
  const toggle = (id: string) => patch({ facts: s.facts.map((f) => (f.id === id ? { ...f, visible: !f.visible } : f)) });
  const remove = (id: string) => patch({ facts: s.facts.filter((f) => f.id !== id) });

  async function save() {
    setSaving(true); setError("");
    try {
      const mine = await api.saveMe(CODE, me.id, { name: me.name, photo: me.photo, facts: s.facts, consent: { coincide: true, host: host.id, shareBack: s.shareBack, at: new Date().toISOString() } });
      session.setMe(CODE, mine);
      sessionStorage.removeItem(KEY); // se sale de la pantalla: la próxima vez empieza de cero
      location.hash = `#/${host.id}`;
    } catch (e) { setError((e as Error).message); setSaving(false); }
  }

  const row = (f: Fact) => (
    <div className={`ob-fact ${f.visible ? "" : "off"}`} key={f.id}>
      <CatIcon cat={f.category} size={20} />
      <div><b>{tag(f)}</b>{f.detail && <span>{f.detail}</span>}</div>
      <button className="del" onClick={() => remove(f.id)} aria-label={`Borrar ${f.label}`}>
        <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg>
      </button>
      <Switch on={f.visible} onChange={() => toggle(f.id)} label={`Mostrar ${f.label}`} />
    </div>
  );

  return (
    <main className="ob ob-summary pop">
      <h1>Esto es lo que he entendido de ti</h1>
      <p>Apaga lo que no quieras enseñar o bórralo. Los asistentes solo verán lo que dejes encendido.</p>
      {fun.length > 0 && <><h2>{fun.length === 1 ? "Tu fun fact" : "Tus fun facts"}</h2><div className="ob-fun">{fun.map(row)}</div></>}
      {rest.length > 0 && <><h2>{fun.length ? "Y además" : "Tu perfil"}</h2><div>{rest.map(row)}</div></>}
      {!s.facts.length && <p>No hay nada en tu perfil todavía. Vuelve al chat y cuéntame algo.</p>}
      {error && <div className="ob-error" role="alert">{error}</div>}
      <div className="ob-actions">
        <button className="btn" disabled={saving || !s.facts.length} onClick={save}>{saving ? <span className="spinner" /> : "Guardar y ver con quién coincido"}</button>
        <button className="btn secondary" onClick={() => patch({ step: "chat" })}>Contar algo más</button>
        <button className="btn plain" onClick={onReset}>Reiniciar</button>
      </div>
    </main>
  );
}

const SendIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>;
const MicIcon = ({ size }: { size: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>;
