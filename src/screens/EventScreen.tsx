import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, local } from "../api";
import { rankAttendees, type Match } from "../lib/match";
import { CATEGORIES, type Attendee, type Category, type EventInfo, type Finding, type PeopleResponse, type Talked } from "../lib/types";
import { Avatar, CatIcon, Logo, Nav, Sheet, Venn, useToast } from "../components/ui";
import { Onboarding } from "./Onboarding";
import { AskSheet, type ChatMsg } from "../components/AskSheet";
import { matchFacts as mf } from "../lib/match";
import { dayName, dayOf } from "../lib/day";
import { FindNotices, useFind } from "../components/Find";
import { Meet } from "../components/Meet";
import { Points } from "../components/Points";
import { Reminders, TalkNote } from "../components/Talked";
import { CLOSE_MSG, getPlugin } from "../lib/plugin";

// Dentro de otra plataforma, salir significa cerrar el panel, no ir a la portada de Coincide.
const embedded = window.parent !== window;
const leave = () => { if (embedded) window.parent.postMessage(CLOSE_MSG, location.origin); else location.hash = "/"; };
const chatOn = () => !embedded || getPlugin(new URLSearchParams(location.search).get("embed") ?? "").chat;

export function EventScreen({ code, person }: { code: string; person?: string }) {
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Attendee | null>(() => local.getMe(code));
  const [people, setPeople] = useState<PeopleResponse | null>(null);
  const [tab, setTab] = useState<"match" | "all">("match");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<{ a: Attendee; matches: Match[] } | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);

  const load = useCallback(() => {
    api.event(code).then((r) => {
      setEvent(r.event);
      setAttendees(r.attendees);
      // Modo demo: si el evento trae un perfil de presentador, entramos directamente con él.
      setMe((cur) => {
        const found = cur && r.attendees.find((a) => a.id === cur.id);
        if (found) return local.sync(code, found);
        if (cur) local.clearMe(code); // perfil viejo que ya no está en el servidor
        const demo = r.attendees.find((a) => a.demoMe);
        if (demo && (!local.loggedOut(code) || cur)) { local.setMe(code, demo); return demo; }
        return null;
      });
    }).catch((e) => setError(e.message));
  }, [code]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // la sala se llena en directo
    return () => clearInterval(t);
  }, [load]);

  const meId = me?.id;
  useEffect(() => { if (meId) api.people(code, meId).then(setPeople).catch(() => {}); }, [code, meId, attendees]);
  const [finding] = useFind(code, meId);
  const talked = (id: string) => people?.people.find((p) => p.id === id);

  // Enlace directo a una persona (#/e/:code/:id), p. ej. desde el bloque de otra plataforma.
  const pending = useRef(person);
  useEffect(() => {
    const a = pending.current && me && attendees.find((x) => x.id === pending.current);
    if (!a) return;
    pending.current = undefined;
    setOpen({ a, matches: mf(me.facts, a) });
  }, [attendees, me]);

  const others = useMemo(() => attendees.filter((a) => a.id !== me?.id), [attendees, me]);
  const ranked = useMemo(() => (me ? rankAttendees(me.facts, others) : []), [me, others]);
  const withMatch = ranked.filter((r) => r.matches.length > 0);
  const list = (tab === "match" ? withMatch : ranked).filter((r) => r.attendee.name.toLowerCase().includes(q.toLowerCase()));

  if (error) return <p className="subtitle center" style={{ marginTop: 80 }}>{error}. <a href="#/">Volver</a></p>;
  if (!event) return <div style={{ display: "grid", placeItems: "center", height: "60vh", color: "var(--label2)" }}><span className="spinner" /></div>;

  if (!me)
    return (
      <Onboarding
        event={event}
        attendees={others}
        existing={null}
        onCancel={leave}
        onDone={(saved) => { local.setMe(code, saved); setMe(saved); load(); }}
      />
    );

  const strongCount = withMatch.filter((r) => r.matches.some((m) => m.strong)).length;

  return (
    <>
      <Nav
        left={embedded ? null : <a className="brand" href="#/" style={{ textDecoration: "none", color: "inherit" }}><Logo size={30} /></a>}
        title={event.name}
        right={<a className="me-link" href={`#/e/${code}/perfil`} aria-label="Tu perfil">{people && <span><Points id={`${code}/${me.id}`} value={people.points} hold={!!open} /> puntos</span>}<Avatar src={me.photo} name={me.name} size={34} /></a>}
      />
      <div className="eyebrow">{[event.date, event.venue].filter(Boolean).join(" · ")}</div>
      <div className="large-title">{event.name}</div>
      <div style={{ height: 14 }} />

      {people && <Reminders code={code} meId={me.id} items={people.reminders} onChange={setPeople} />}
      <FindNotices code={code} list={finding} />
      <div className="hero-card pop">
        <Venn />
        <div className="tag">Hola, {me.name.split(" ")[0]}</div>
        <h2>{withMatch.length ? `${withMatch.length} personas coinciden contigo` : "Aún nadie coincide contigo"}</h2>
        <p>
          {withMatch.length
            ? strongCount ? `Con ${strongCount} coincidiste en el mismo sitio y el mismo año. Empieza por ahí.` : "Búscalas en la sala por su foto y salúdalas."
            : "Añade más facts o vuelve en un rato: la sala se va llenando."}
        </p>
      </div>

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
                {talked(a.id) ? <span className="person-count">HABLADO</span> : matches.length > 0 && <span className="person-count">{matches.length} EN COMÚN</span>}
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
      {chatOn() && !askOpen && !open && (
        <button className="fab" onClick={() => setAskOpen(true)}>
          <Logo size={24} stroke="#fff" accent="#fff" /> Pregúntale a Coincide
        </button>
      )}
      {askOpen && (
        <AskSheet code={code} me={me} attendees={others} msgs={chat} setMsgs={setChat}
          onOpenPerson={(a) => setOpen({ a, matches: mf(me.facts, a) })} onClose={() => setAskOpen(false)} />
      )}
      {open && <PersonSheet code={code} me={me} points={people?.points ?? 0} a={open.a} matches={open.matches} talked={talked(open.a.id)} finding={finding.find((f) => f.person.id === open.a.id)} onPeople={setPeople} onClose={() => setOpen(null)} />}
    </>
  );
}

export function FactsList({ facts, exclude }: { facts: Attendee["facts"]; exclude?: Set<string> }) {
  const rest = facts.filter((f) => !exclude?.has(f.id));
  const cats = (Object.keys(CATEGORIES) as Category[]).filter((c) => rest.some((f) => f.category === c));
  return (
    <>
      {cats.map((c) => (
        <div key={c}>
          <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
          <div className="group">
            {rest.filter((f) => f.category === c).map((f) => (
              <div className="row" key={f.id}><div className="row-main"><div className="row-title">{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}{f.fun && <span className="fun-tag">Fun fact</span>}</div>{f.detail && <div className="row-sub">{f.detail}</div>}</div></div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function PersonSheet({ code, me, points, a, matches, talked, finding, onPeople, onClose }: {
  code: string; me: Attendee; points: number; a: Attendee; matches: Match[]; talked?: Talked; finding?: Finding; onPeople: (r: PeopleResponse) => void; onClose: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [opener, setOpener] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useToast();
  const first = a.name.split(" ")[0];

  async function search() {
    setLoading(true);
    try { await api.findStart(code, me.id, a.id); location.hash = `/e/${code}/buscar/${a.id}`; }
    catch (e) { setToast((e as Error).message); setLoading(false); }
  }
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

  if (asking) return <Sheet onClose={onClose}><Meet code={code} me={me} other={a} points={points} onPeople={onPeople} onClose={() => setAsking(false)} /></Sheet>;

  return (
    <Sheet onClose={onClose}>
      <div className="center" style={{ padding: "22px 20px 4px" }}>
        <div style={{ display: "inline-block", padding: 6, borderRadius: "50%", border: "1px solid var(--line2)" }}>
          <Avatar src={a.photo} name={a.name} size={128} />
        </div>
        <div className="sheet-name">{a.name}</div>
        <div className="row-sub">{talked ? `Hablasteis ${dayName(dayOf(talked.at)).replace(/^(\d)/, "el $1")}` : "Busca su cara en la sala"}</div>
      </div>

      {talked ? (
        <div className="sheet-note"><TalkNote code={code} meId={me.id} p={talked} onChange={onPeople} /></div>
      ) : (
        <div className="find-cta">
          {finding && finding.status !== "expired" ? <a className="btn" href={`#/e/${code}/buscar/${a.id}`}>{finding.status === "accepted" ? `Encontrar a ${first}` : finding.sent ? `Esperando a ${first}` : `${first} te está buscando`}</a>
            : matches.length > 0 && !a.noFind && <><button className="btn" disabled={loading} onClick={search}>Buscar a {first}</button><p>Le llega un aviso. Si acepta, os decís dónde estáis.</p></>}
          {a.noFind && <p>{first} prefiere que no le busquen. Si os cruzáis, salúdale.</p>}
          <button className="btn secondary" onClick={() => setAsking(true)}>Ya hemos hablado</button>
        </div>
      )}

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
