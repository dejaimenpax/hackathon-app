import { useEffect, useRef, useState } from "react";
import type { Attendee } from "@shared/domain";
import { matchFacts } from "@shared/matching";
import { api } from "@/api/client";
import { Avatar, Logo, Sheet } from "@/ui/components";

export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  people?: { id: string; reason: string }[];
  fresh?: boolean; // para animar solo los mensajes nuevos
}

const SUGGESTIONS = [
  "Quiero conocer a alguien de la industria farmacéutica",
  "¿Quién está contratando?",
  "Alguien del mundo de las finanzas",
  "Gente de tecnología con la que tenga cosas en común",
];

/** Texto que aparece palabra a palabra. */
function Typewriter({ text, animate, onDone }: { text: string; animate: boolean; onDone?: () => void }) {
  const words = text.split(" ");
  const [n, setN] = useState(animate ? 0 : words.length);
  useEffect(() => {
    if (!animate) return;
    if (n >= words.length) { onDone?.(); return; }
    const t = setTimeout(() => setN((x) => x + 1), 28);
    return () => clearTimeout(t);
  }, [n, animate]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{words.slice(0, n).join(" ")}</>;
}

function AssistantMsg({ m, me, byId, onOpen, onRendered }: {
  m: ChatMsg; me: Attendee; byId: Map<string, Attendee>; onOpen: (a: Attendee) => void; onRendered: () => void;
}) {
  const [textDone, setTextDone] = useState(!m.fresh);
  useEffect(() => { if (textDone) onRendered(); }, [textDone]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="msg-ai">
      <p><Typewriter text={m.content} animate={!!m.fresh} onDone={() => setTextDone(true)} /></p>
      {textDone && m.people && m.people.length > 0 && (
        <div className="ask-people">
          {m.people.map((p, i) => {
            const a = byId.get(p.id);
            if (!a) return null;
            const n = matchFacts(me.facts, a).length;
            return (
              <button key={p.id} className="ask-person" style={{ animationDelay: `${i * 90}ms` }} onClick={() => onOpen(a)}>
                <Avatar src={a.photo} name={a.name} size={48} />
                <div className="row-main">
                  <div className="ask-person-name">
                    {a.name}
                    {n > 0 && <span className="person-count">{n} EN COMÚN</span>}
                  </div>
                  <div className="row-sub">{p.reason}</div>
                </div>
                <svg width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--ink3)", flex: "none" }}><path d="M1 1l6 6-6 6" /></svg>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AskSheet({ code, me, attendees, msgs, setMsgs, onOpenPerson, onClose }: {
  code: string;
  me: Attendee;
  attendees: Attendee[];
  msgs: ChatMsg[];
  setMsgs: (f: (m: ChatMsg[]) => ChatMsg[]) => void;
  onOpenPerson: (a: Attendee) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const byId = new Map(attendees.map((a) => [a.id, a]));

  const toBottom = () => { requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })); };
  useEffect(toBottom, [msgs.length, thinking]);
  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 350); }, []);

  async function send(text: string) {
    const q = text.trim();
    if (!q || thinking) return;
    setInput("");
    const history = [...msgs.map(({ role, content }) => ({ role, content })), { role: "user" as const, content: q }];
    setMsgs((m) => [...m.map((x) => ({ ...x, fresh: false })), { role: "user", content: q }]);
    setThinking(true);
    try {
      const r = await api.ask(code, me.id, history);
      setMsgs((m) => [...m, { role: "assistant", content: r.reply, people: r.people, fresh: true }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: (e as Error).message, fresh: true }]);
    } finally {
      setThinking(false);
    }
  }

  return (
    <Sheet onClose={onClose}>
      <div className="ask">
        <div className="ask-head">
          <span className="brand" style={{ fontSize: 17 }}><Logo size={26} /> Pregúntale a Coincide</span>
          <button className="ask-close" onClick={onClose} aria-label="Cerrar">
            <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg>
          </button>
        </div>

        <div className="ask-scroll" ref={scroller}>
          {msgs.length === 0 && (
            <div className="ask-empty pop">
              <div className="large-title" style={{ margin: "0 0 10px", fontSize: 32 }}>¿A quién te gustaría conocer?</div>
              <p className="row-sub" style={{ fontSize: 15, margin: "0 0 22px" }}>
                Dime qué buscas y te digo quién de la sala encaja y con quién tienes más en común.
              </p>
              <div className="ask-suggestions">
                {SUGGESTIONS.map((s, i) => (
                  <button key={s} className="ask-suggestion" style={{ animationDelay: `${120 + i * 60}ms` }} onClick={() => send(s)}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) =>
            m.role === "user"
              ? <div key={i} className="msg-user">{m.content}</div>
              : <AssistantMsg key={i} m={m} me={me} byId={byId} onOpen={onOpenPerson} onRendered={toBottom} />,
          )}
          {thinking && <div className="dots"><i /><i /><i /></div>}
        </div>

        <form className="ask-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            placeholder="Busco a alguien que…"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          />
          <button type="submit" className={`ask-send ${input.trim() ? "on" : ""}`} disabled={!input.trim() || thinking} aria-label="Enviar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          </button>
        </form>
      </div>
    </Sheet>
  );
}
