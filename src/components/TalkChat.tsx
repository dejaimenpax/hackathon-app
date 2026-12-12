import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDictation } from "../lib/useDictation";
import { Typewriter } from "./AskSheet";

export interface TalkMsg { role: "user" | "assistant"; content: string; voice?: boolean; added?: string[]; fresh?: boolean; closing?: boolean }
type Turn = { role: "user" | "assistant"; content: string };

/** Chat con la IA por texto o voz que termina ella. Lo usan el onboarding y la charla después de hablar con alguien. */
export function TalkChat<R extends { reply: string; done: boolean; closing?: boolean }>({ msgs, setMsgs, ask: request, onReply, onFinish, canFinish, endLabel, left, right, notice, top, canSkip, addedLabel = "Apuntado" }: {
  msgs: TalkMsg[];
  setMsgs: (f: (m: TalkMsg[]) => TalkMsg[]) => void;
  ask: (history: Turn[]) => Promise<R>;
  /** Guarda lo que ha entendido la IA y devuelve lo nuevo, para enseñarlo como apuntado. */
  onReply: (r: R) => string[];
  onFinish: () => void;
  canFinish: boolean;
  endLabel: string;
  left: ReactNode;
  right?: ReactNode;
  /** Fijo entre la cabecera y la charla. */
  top?: ReactNode;
  /** Ofrece no contestar a una pregunta. */
  canSkip?: boolean;
  /** Aviso de privacidad encima del chat. */
  notice?: string;
  /** Cómo se presenta lo que devuelve onReply. */
  addedLabel?: string;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const alive = useRef(true);
  const mic = useDictation((t) => send(t, true));
  // Si la última palabra es de la persona, falta la respuesta (falló o cambió de vista).
  const waiting = msgs.at(-1)?.role === "user";

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const toBottom = () => { requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })); };
  useEffect(toBottom, [msgs.length, busy, error, ending, mic.listening, mic.text]);
  useEffect(() => { // el campo crece con el texto
    const el = box.current;
    if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 140)}px`; }
  }, [input, mic.listening]);

  async function ask(msgs: TalkMsg[]) {
    setBusy(true); setError("");
    try {
      const r = await request(msgs.map(({ role, content }) => ({ role, content })));
      if (!alive.current) return;
      if (r.done) setEnding(true);
      const added = onReply(r);
      setMsgs(() => [...msgs, { role: "assistant", content: r.reply, fresh: true, added, closing: r.closing }]);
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
    const next: TalkMsg[] = [...msgs.map((m) => ({ ...m, fresh: false })), { role: "user", content, voice }];
    setMsgs(() => next);
    ask(next);
  }

  const locked = busy || waiting;
  const last = msgs.at(-1);
  const chip = locked || ending || mic.listening || last?.role !== "assistant" ? null
    : last.closing ? <button className="pop" onClick={onFinish}>Con esto estoy contento</button>
    : canSkip && last.content.includes("?") ? <button className="pop" onClick={() => send("Prefiero no contestar a eso.")}>Prefiero no contestar</button> : null;
  const mmss = `${Math.floor(mic.seconds / 60)}:${String(mic.seconds % 60).padStart(2, "0")}`;

  return (
    <main className="ob ob-chat">
      <div className="ob-head">
        {left}
        <div>
          {right}
          {canFinish && !ending && <button onClick={onFinish}>Terminar ya</button>}
        </div>
      </div>

      {top}
      <div className="ob-scroll" ref={scroller} aria-live="polite">
        {notice && <p className="ob-notice">{notice}</p>}
        {msgs.map((m, i) => m.role === "user" ? (
          <div key={i} className="msg-user">{m.voice && <span className="ob-voice"><MicIcon size={14} /> Nota de voz</span>}{m.content}</div>
        ) : (
          <div key={i} className="msg-ai">
            {m.added && m.added.length > 0 && <div className="ob-added">{addedLabel}: {m.added.join(", ")}</div>}
            <p><Typewriter text={m.content} animate={!!m.fresh} onDone={toBottom} /></p>
          </div>
        ))}
        {busy && <div className="dots" role="status" aria-label="Escribiendo"><i /><i /><i /></div>}
        {mic.listening && mic.text && <div className="msg-user ob-live">{mic.text}</div>}
        {!busy && waiting && <div className="ob-error">{error || "Falta la respuesta a tu último mensaje."} <button onClick={() => ask(msgs)}>Reintentar</button></div>}
      </div>

      {mic.error && <div className="ob-error ob-mic-error" role="alert">{mic.error}</div>}

      {chip && <div className="ob-chips">{chip}</div>}
      {ending ? (
        <div className="ob-end pop"><button className="btn" onClick={onFinish}>{endLabel}</button></div>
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

const SendIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>;
const MicIcon = ({ size }: { size: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>;
