import { useCallback, useEffect, useRef, useState } from "react";
import type { Api, ContactState, LinkView } from "../api";
import { CONTACT_LABEL, type ContactKind } from "../lib/phase";
import { Avatar, CatIcon, Chevron, Nav, useToast } from "../components/ui";
import { enterToSend, MicButton, useDictation } from "./Onboarding";

export function Badges({ list }: { list: string[] }) {
  if (!list.length) return null;
  return <div className="badges">{list.map((b) => <span key={b} className="badge-pill">{b}</span>)}</div>;
}

/** Chat entre dos personas que han aceptado conocerse. Aquí sí se ve todo lo que compartís. */
export function Chat({ client, id, onBack }: { client: Api; id: string; onBack: () => void }) {
  const [link, setLink] = useState<LinkView | null>(null);
  const [text, setText] = useState("");
  const [code, setCode] = useState("");
  const [opener, setOpener] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "ice" | "send" | "meet" | "verify">("");
  const [toast, setToast] = useToast();
  const dict = useDictation(setText);
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(() => client.link(id).then(setLink).catch((e) => setToast(e.message)), [client, id, setToast]);
  useEffect(() => {
    load();
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [link?.messages.length]);

  const run = async (kind: typeof busy, f: () => Promise<unknown>) => {
    setBusy(kind);
    try { await f(); await load(); } catch (e) { setToast((e as Error).message); } finally { setBusy(""); }
  };
  const send = () => { const t = text.trim(); if (t) run("send", async () => { setText(""); await client.message(id, t); }); };

  if (!link) return <div style={{ display: "grid", placeItems: "center", height: "60vh" }}><span className="spinner" /></div>;
  const first = link.partner.name.split(" ")[0];
  const m = link.meet;

  return (
    <>
      <Nav left={<button className="nav-btn" onClick={onBack}><Chevron /> Volver</button>} title={link.partner.name} />
      <div className="chat-head pop">
        <Avatar src={link.partner.photo} name={link.partner.name} size={88} />
        <div className="sheet-name">{link.partner.name}</div>
        <Badges list={link.partner.badges} />
        {link.simulated && <div className="sim-tag">Respuesta simulada · perfil de demo</div>}
      </div>

      <div className="section-header">Lo que compartís</div>
      <div className="group">
        {link.shared.map((s) => (
          <div className="row" key={s.text}>
            <div className={`row-emoji ${s.strong ? "accent" : ""}`}><CatIcon cat={s.category} /></div>
            <div className="row-main"><div className="row-title" style={{ fontWeight: s.strong ? 500 : 400 }}>{s.text}</div>{s.detail && <div className="row-sub">{s.detail}</div>}</div>
          </div>
        ))}
        {!link.shared.length && <div className="row"><div className="row-sub">Aún no compartís nada visible.</div></div>}
      </div>

      <div className="section-header">Para romper el hielo</div>
      {opener ? <div className="opener pop">“{opener}”</div> : (
        <div style={{ padding: "0 24px" }}>
          <button className="btn secondary" disabled={!!busy} onClick={() => run("ice", async () => setOpener((await client.icebreaker(id)).opener))}>
            {busy === "ice" ? <span className="spinner" /> : `¿Cómo saludo a ${first}?`}
          </button>
        </div>
      )}

      <div className="section-header">Mensajes</div>
      <div className="chat-msgs">
        {link.messages.length === 0 && <p className="row-sub">{link.phase === "antes" ? "Decidle cómo os encontraréis el día del evento." : link.phase === "despues" ? "El chat sigue abierto para seguir en contacto." : "Decidle dónde estáis para encontraros en la sala."}</p>}
        {link.messages.map((x) => (
          <div key={x.at} className={x.mine ? "msg-user" : "msg-them"}>
            {x.text}{x.simulated && <small> · simulada</small>}
          </div>
        ))}
        <div ref={end} />
      </div>
      {opener && !text && <button className="chip use-opener" onClick={() => setText(opener)}>Usar el saludo sugerido</button>}

      {link.phase === "antes" && (
        <p className="section-footer">Quedad en veros en el evento. El código de encuentro y los puntos se activan cuando empiece.</p>
      )}
      {link.phase === "despues" && (
        <>
          {m?.done && <p className="section-footer">Encuentro confirmado durante el evento.</p>}
          <ContactBox client={client} id={id} first={first} c={link.contact} onChange={load} />
        </>
      )}
      {link.phase === "durante" && <>
      <div className="section-header">Encuentro</div>
      <div className="meet group">
        {!m || (!m.done && m.attemptsLeft <= 0) ? (
          <div className="meet-body">
            <p className="row-sub">¿Ya estáis juntos? Confirmadlo con un código y ganáis 10 puntos cada uno.</p>
            <button className="btn" disabled={!!busy} onClick={() => run("meet", () => client.meet(id))}>{busy === "meet" ? <span className="spinner" /> : "Ya estamos juntos"}</button>
          </div>
        ) : m.done ? (
          <div className="meet-body center"><div className="meet-done">Encuentro confirmado</div><p className="row-sub">+10 puntos para cada uno.</p></div>
        ) : m.role === "show" ? (
          <div className="meet-body center">
            <p className="row-sub">Enséñale este código a {first}:</p>
            <div className="meet-code" aria-live="polite">{m.code}</div>
          </div>
        ) : (
          <form className="meet-body" onSubmit={(e) => { e.preventDefault(); run("verify", () => client.verify(id, code)); }}>
            <p className="row-sub">Introduce el código que ve {first} en su pantalla.</p>
            {m.demo && <div className="sim-tag">Demo: el código de {first} es <b>{m.code}</b></div>}
            <input className="code-input" inputMode="numeric" autoComplete="one-time-code" aria-label="Código de 4 cifras" maxLength={4}
              placeholder="····" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} />
            <button className="btn" type="submit" disabled={code.length !== 4 || !!busy}>{busy === "verify" ? <span className="spinner" /> : "Confirmar encuentro"}</button>
            <p className="row-sub center">Te quedan {m.attemptsLeft} intentos.</p>
          </form>
        )}
      </div>
      </>}

      <div style={{ height: 96 }} />
      <form className="ask-input chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea rows={1} aria-label={`Mensaje para ${first}`} placeholder={`Escribe a ${first}`} value={text}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => enterToSend(e, send)} />
        <MicButton listening={dict.listening} onClick={dict.toggle} />
        <button type="submit" className={`ask-send ${text.trim() ? "on" : ""}`} disabled={!text.trim() || busy === "send"} aria-label="Enviar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
        </button>
      </form>
      {toast}
    </>
  );
}

const KINDS: { kind: ContactKind; placeholder: string; mode: "url" | "text" | "tel" }[] = [
  { kind: "linkedin", placeholder: "linkedin.com/in/tu-perfil", mode: "url" },
  { kind: "instagram", placeholder: "@tu_usuario", mode: "text" },
  { kind: "telefono", placeholder: "+34 600 000 000", mode: "tel" },
];

/** Compartir contacto: cada uno elige qué comparte; el del otro solo llega cuando los dos lo han compartido. */
function ContactBox({ client, id, first, c, onChange }: { client: Api; id: string; first: string; c: ContactState; onChange: () => Promise<unknown> }) {
  const [kind, setKind] = useState<ContactKind>("linkedin");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try { await f(); await onChange(); } catch (e) { setToast((e as Error).message); } finally { setBusy(false); }
  };
  const k = KINDS.find((x) => x.kind === kind)!;
  return (
    <>
      <div className="section-header">Compartir contacto</div>
      <div className="group">
        {c.mine ? (
          <div className="meet-body">
            <p className="row-sub">Compartes tu {c.mine.kind === "telefono" ? "teléfono" : CONTACT_LABEL[c.mine.kind]}: <b>{c.mine.value}</b></p>
            {c.theirs
              ? <p className="row-title">{first} · {CONTACT_LABEL[c.theirs.kind]}: <b>{c.theirs.value}</b>{c.theirs.simulated && <span className="sim-tag" style={{ marginLeft: 8 }}>inventado · demo</span>}</p>
              : <p className="row-sub">Verás el contacto de {first} cuando también comparta el suyo.</p>}
            <button className="btn plain" disabled={busy} onClick={() => run(() => client.unshareContact(id))}>Retirar mi contacto</button>
          </div>
        ) : (
          <form className="meet-body" onSubmit={(e) => { e.preventDefault(); run(async () => { await client.shareContact(id, kind, value); setValue(""); }); }}>
            <p className="row-sub">Elige qué compartes. Verás el de {first} solo cuando los dos lo hayáis compartido.{c.theirsShared ? ` ${first} ya ha compartido el suyo.` : ""}</p>
            <div className="chips" style={{ padding: 0 }}>
              {KINDS.map((x) => (
                <button type="button" key={x.kind} className={`chip ${kind === x.kind ? "on" : ""}`} aria-pressed={kind === x.kind} onClick={() => setKind(x.kind)}>{CONTACT_LABEL[x.kind]}</button>
              ))}
            </div>
            <div className="row" style={{ padding: "0 4px", border: "1px solid var(--line)", borderRadius: 12, minHeight: 46 }}>
              <input aria-label={CONTACT_LABEL[kind]} inputMode={k.mode} placeholder={k.placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
            <button className="btn" type="submit" disabled={!value.trim() || busy}>{busy ? <span className="spinner" /> : "Compartir contacto"}</button>
          </form>
        )}
      </div>
      {toast}
    </>
  );
}
