import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Attendee, EventInfo } from "@shared/domain";
import { matchFacts, rankAttendees, type Match } from "@shared/matching";
import { firstName } from "@shared/text";
import { api } from "@/api/client";
import { session } from "@/api/session";
import { assistantEnabled, embedded, leaveApp } from "@/integrations/embed";
import { AskSheet, type ChatMsg } from "@/features/assistant/AskSheet";
import { Onboarding } from "@/features/onboarding/Onboarding";
import { ZoneStrip } from "@/features/zones";
import { Avatar, CatIcon, Logo, Nav, Sheet, Venn } from "@/ui/components";
import { FactsList } from "./FactsList";
import { PersonSheet } from "./PersonSheet";

export function EventScreen({ code, person }: { code: string; person?: string }) {
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Attendee | null>(() => session.getMe(code));
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"match" | "all">("match");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<{ a: Attendee; matches: Match[] } | null>(null);
  const [menu, setMenu] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);

  const load = useCallback(() => {
    api.event(code).then((r) => {
      setEvent(r.event);
      setAttendees(r.attendees);
      // Modo demo: si el evento trae un perfil de presentador, entramos directamente con él.
      setMe((cur) => {
        const found = cur && r.attendees.find((a) => a.id === cur.id);
        if (found) return found;
        if (cur) session.clearMe(code); // perfil viejo que ya no está en el servidor
        const demo = r.attendees.find((a) => a.demoMe);
        if (demo && (!session.loggedOut(code) || cur)) { session.setMe(code, demo); return demo; }
        return null;
      });
    }).catch((e) => setError(e.message));
  }, [code]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // la sala se llena en directo
    return () => clearInterval(t);
  }, [load]);

  // Enlace directo a una persona (#/e/:code/:id), p. ej. desde el bloque de otra plataforma.
  const pending = useRef(person);
  useEffect(() => {
    const a = pending.current && me && attendees.find((x) => x.id === pending.current);
    if (!a) return;
    pending.current = undefined;
    setOpen({ a, matches: matchFacts(me.facts, a) });
  }, [attendees, me]);

  const others = useMemo(() => attendees.filter((a) => a.id !== me?.id), [attendees, me]);
  const ranked = useMemo(() => (me ? rankAttendees(me.facts, others) : []), [me, others]);
  const withMatch = ranked.filter((r) => r.matches.length > 0);
  const list = (tab === "match" ? withMatch : ranked).filter((r) => r.attendee.name.toLowerCase().includes(q.toLowerCase()));

  if (error) return <p className="subtitle center" style={{ marginTop: 80 }}>{error}. <a href="#/">Volver</a></p>;
  if (!event) return <div style={{ display: "grid", placeItems: "center", height: "60vh", color: "var(--label2)" }}><span className="spinner" /></div>;

  if (!me || editing)
    return (
      <Onboarding
        event={event}
        attendees={others}
        existing={editing ? me : null}
        onCancel={editing ? () => setEditing(false) : leaveApp}
        onDone={(saved) => { session.setMe(code, saved); setMe(saved); setEditing(false); load(); }}
      />
    );

  const strongCount = withMatch.filter((r) => r.matches.some((m) => m.strong)).length;

  return (
    <>
      <Nav
        left={embedded ? null : <a className="brand" href="#/" style={{ textDecoration: "none", color: "inherit" }}><Logo size={30} /></a>}
        title={event.name}
        right={<button onClick={() => setMenu(true)} aria-label="Mi perfil" style={{ display: "inline-block" }}><Avatar src={me.photo} name={me.name} size={34} /></button>}
      />
      <div className="eyebrow">{[event.date, event.venue].filter(Boolean).join(" · ")}</div>
      <div className="large-title">{event.name}</div>
      <div style={{ height: 14 }} />

      <div className="hero-card pop">
        <Venn />
        <div className="tag">Hola, {firstName(me.name)}</div>
        <h2>{withMatch.length ? `${withMatch.length} personas coinciden contigo` : "Aún nadie coincide contigo"}</h2>
        <p>
          {withMatch.length
            ? strongCount ? `Con ${strongCount} coincidiste en el mismo sitio y el mismo año. Empieza por ahí.` : "Búscalas en la sala por su foto y salúdalas."
            : "Añade más facts o vuelve en un rato: la sala se va llenando."}
        </p>
      </div>

      <div style={{ padding: "0 24px" }}>
        <a className="btn secondary" href={`#/e/${code}/plan`}>¿Poco tiempo? Te digo con quién hablar</a>
      </div>

      <ZoneStrip code={code} meId={me.id} />
      <div style={{ height: 22 }} />

      <div className="segmented">
        <button className={tab === "match" ? "on" : ""} onClick={() => setTab("match")}>Coincidís ({withMatch.length})</button>
        <button className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>Todos ({others.length})</button>
      </div>
      <div className="search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
        <input placeholder="Buscar por nombre" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="people">
        {list.map(({ attendee: a, matches }, i) => (
          <button key={a.id} className="person pop" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} onClick={() => setOpen({ a, matches })}>
            <Avatar src={a.photo} name={a.name} size={64} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="person-name">
                {a.name}
                {matches.length > 0 && <span className="person-count">{matches.length} EN COMÚN</span>}
              </div>
              {matches.slice(0, 3).map((m) => (
                <div key={m.theirs.id} className={`match-line ${m.strong ? "strong" : ""}`}>
                  <CatIcon cat={m.theirs.category} size={15} /><span>{m.text}{m.theirs.detail && <span className="detail">{m.theirs.detail}</span>}</span>
                </div>
              ))}
              {matches.length === 0 && (
                <div className="muted-facts">{a.facts.slice(0, 3).map((f) => f.label).join(" · ")}</div>
              )}
              {matches.length > 3 && <div className="muted-facts">y {matches.length - 3} más</div>}
            </div>
          </button>
        ))}
        {list.length === 0 && <p className="subtitle center">Nadie por aquí todavía.</p>}
      </div>

      <div style={{ height: 90 }} />
      {assistantEnabled() && !askOpen && !open && !menu && (
        <button className="fab" onClick={() => setAskOpen(true)}>
          <Logo size={24} stroke="#fff" accent="#fff" /> Pregúntale a Coincide
        </button>
      )}
      {askOpen && (
        <AskSheet code={code} me={me} attendees={others} msgs={chat} setMsgs={setChat}
          onOpenPerson={(a) => setOpen({ a, matches: matchFacts(me.facts, a) })} onClose={() => setAskOpen(false)} />
      )}
      {open && <PersonSheet a={open.a} matches={open.matches} onClose={() => setOpen(null)} />}
      {menu && (
        <Sheet onClose={() => setMenu(false)}>
          <div className="center" style={{ padding: "20px 20px 4px" }}>
            <div style={{ display: "inline-block" }}><Avatar src={me.photo} name={me.name} size={88} /></div>
            <div className="sheet-name" style={{ fontSize: 26 }}>{me.name}</div>
            <div className="row-sub">{me.facts.filter((f) => f.visible).length} facts visibles · {me.facts.filter((f) => !f.visible).length} ocultos</div>
          </div>
          <FactsList facts={me.facts.filter((f) => f.visible)} />
          <div style={{ padding: "20px 20px 0", display: "grid", gap: 10 }}>
            <button className="btn" onClick={() => { setMenu(false); setEditing(true); }}>Editar mis facts</button>
            <button className="btn plain" onClick={() => { session.clearMe(code); setMe(null); setMenu(false); }}>Salir de este dispositivo</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
