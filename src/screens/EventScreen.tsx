import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, local } from "../api";
import { CATEGORIES, isRecommended, RECO, type Attendee, type Category, type EventInfo, type MatchView, type Why } from "../lib/types";
import { Avatar, CatIcon, Glyph, Logo, Nav, Sheet, useToast, Venn, Via } from "../components/ui";
import { MeetSheet } from "../components/Meet";
import { Onboarding } from "./Onboarding";
import { AskSheet, type ChatMsg } from "../components/AskSheet";
import { CLOSE_MSG, getPlugin } from "../lib/plugin";

// Dentro de Luma, salir significa cerrar el panel, no ir a la portada de Coincide.
const embedded = window.parent !== window;
const leave = () => { if (embedded) window.parent.postMessage(CLOSE_MSG, location.origin); else location.hash = "/"; };
const chatOn = () => !embedded || getPlugin().chat;
const first = (n: string) => n.split(" ")[0];


export function EventScreen({ code, person, meetPin }: { code: string; person?: string; meetPin?: string }) {
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Attendee | null>(() => local.getMe(code));
  const [matches, setMatches] = useState<MatchView[]>([]);
  const [points, setPoints] = useState(0);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"para" | "all">("para");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [askOpen, setAskOpen] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [toast, setToast] = useToast();

  const meId = me?.id;
  const load = useCallback(() => {
    api.event(code, meId).then((r) => {
      setEvent(r.event);
      setAttendees(r.attendees);
      if (meId && !r.attendees.some((a) => a.id === meId)) { local.clearMe(code); setMe(null); } // perfil que ya no está en el servidor
    }).catch((e) => setError(e.message));
    if (meId) api.matches(code, meId).then((r) => { setMatches(r.matches); setPoints(r.points); }).catch(() => {});
  }, [code, meId]);
  // Avisos de mensajes sin leer: sondeo corto, ligero.
  useEffect(() => {
    if (!meId) return;
    const f = () => api.inbox(code, meId).then((r) => setUnread(r.unread)).catch(() => {});
    f();
    const t = setInterval(f, 4000);
    return () => clearInterval(t);
  }, [code, meId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // la sala se llena en directo
    return () => clearInterval(t);
  }, [load]);

  // Enlace directo a una persona (#/e/:code/:id) o confirmación por QR (#/e/:code/encuentro/:id/:pin).
  const pending = useRef(person);
  useEffect(() => {
    const id = pending.current;
    if (!id || !me || !attendees.some((a) => a.id === id)) return;
    pending.current = undefined;
    if (meetPin) {
      api.meet(code, me.id, id, meetPin).then(() => { setToast("Encuentro confirmado. 10 puntos para cada uno"); load(); }).catch((e) => setToast(e.message));
    }
    setOpen(id);
  }, [attendees, me, meetPin, code, load, setToast]);

  const byId = useMemo(() => new Map(attendees.map((a) => [a.id, a])), [attendees]);
  const others = useMemo(() => attendees.filter((a) => a.id !== me?.id), [attendees, me]);
  const forYou = matches.filter(isRecommended).slice(0, RECO.max);
  const metCount = matches.filter((m) => m.met).length;
  const shownIds = tab === "para" ? forYou : matches;
  const list = shownIds.filter((m) => byId.get(m.id)?.name.toLowerCase().includes(q.toLowerCase()));

  if (error) return <p className="subtitle center" style={{ marginTop: 80 }}>{error}. <a href="#/">Volver</a></p>;
  if (!event) return <div style={{ display: "grid", placeItems: "center", height: "60vh", color: "var(--ink2)" }}><span className="spinner" /></div>;

  if (!me || editing)
    return (
      <Onboarding
        event={event}
        attendees={others}
        existing={editing ? me : null}
        onCancel={editing ? () => setEditing(false) : leave}
        onDone={(saved) => { local.setMe(code, saved); setMe(saved); setEditing(false); setTab("para"); }}
      />
    );

  const both = forYou.filter((m) => m.reasons.length && m.shared.length).length;
  const openMatch = open ? matches.find((m) => m.id === open) : undefined;
  const openPerson = open ? byId.get(open) : undefined;

  return (
    <>
      <Nav
        left={embedded ? null : <a className="brand" href="#/" style={{ textDecoration: "none", color: "inherit" }}><Logo size={30} /></a>}
        title={event.name}
        right={
          <span className="nav-actions">
            <a href={`#/e/${code}/mensajes`} className="icon-btn" aria-label={unread ? `Mensajes, ${unread} sin leer` : "Mensajes"}>
              <Glyph name="msg" size={22} />
              {unread > 0 && <span className="badge">{unread}</span>}
            </a>
            <a href={`#/e/${code}/perfil`} aria-label="Tu perfil" className="me-btn">
              {points > 0 && <span className="pts">{points} pts</span>}
              <Avatar src={me.photo} name={me.name} size={34} />
            </a>
          </span>
        }
      />
      <div className="eyebrow">{[event.date, event.venue].filter(Boolean).join(" · ")}</div>
      <div className="large-title">{event.name}</div>
      <div style={{ height: 14 }} />

      <div className="hero-card pop">
        <Venn />
        <div className="tag">Hola, {first(me.name)}</div>
        <h2>{forYou.length ? `${forYou.length} personas de la sala te pueden venir bien` : "Aún no hay nadie para ti"}</h2>
        <p>
          {forYou.length
            ? `De ${matches.length} invitados que usan Coincide. Con ${both} tienes un motivo para hablar y algo en común para saludar.`
            : "Cuéntanos qué buscas o añade cosas tuyas. La sala se va llenando."}
        </p>
        {metCount > 0 && <p className="hero-met"><Glyph name="check" size={14} /> {metCount === 1 ? "1 encuentro confirmado" : `${metCount} encuentros confirmados`} · {points} puntos</p>}
      </div>

      <div className="segmented">
        <button className={tab === "para" ? "on" : ""} onClick={() => setTab("para")}>Para ti ({forYou.length})</button>
        <button className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>Toda la sala ({matches.length})</button>
      </div>
      <div className="search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
        <input placeholder="Buscar por nombre" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="people">
        {list.map((m, i) => {
          const a = byId.get(m.id)!;
          const strong = m.shared.find((s) => s.strong) ?? m.shared[0];
          return (
            <button key={a.id} className="person pop" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} onClick={() => setOpen(a.id)}>
              <Avatar src={a.photo} name={a.name} size={64} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="person-name">
                  {a.name}
                  {m.met ? <span className="person-met"><Glyph name="check" size={12} /> OS HABÉIS VISTO</span> : m.shared.length > 0 && <span className="person-count">{m.shared.length} EN COMÚN</span>}
                </div>
                {m.reasons[0] && <div className="match-line pro"><Glyph name="work" size={15} /><span>{m.reasons[0].corto}</span></div>}
                {strong && <div className={`match-line ${strong.strong ? "strong" : ""}`}><CatIcon cat={strong.category} size={15} /><span>{strong.text}</span></div>}
                {!m.reasons.length && !m.shared.length && <div className="muted-facts">{a.facts.slice(0, 3).map((f) => f.label).join(" · ") || "Aún no comparte nada en común contigo"}</div>}
                {m.reasons.length + m.shared.length > 2 && <div className="muted-facts">y {m.reasons.length + m.shared.length - 2} motivos más</div>}
              </div>
            </button>
          );
        })}
        {list.length === 0 && <p className="subtitle center">Nadie por aquí todavía.</p>}
      </div>

      <div style={{ height: 90 }} />
      {chatOn() && !askOpen && !open && (
        <button className="fab" onClick={() => setAskOpen(true)}>
          <Logo size={24} stroke="#fff" /> Pregúntale a Coincide
        </button>
      )}
      {askOpen && (
        <AskSheet code={code} me={me} attendees={others} msgs={chat} setMsgs={setChat}
          onOpenPerson={(a) => setOpen(a.id)} onClose={() => setAskOpen(false)} />
      )}
      {openPerson && openMatch && (
        <PersonSheet code={code} me={me} a={openPerson} m={openMatch} recommended={forYou.some((x) => x.id === openPerson.id)} onClose={() => setOpen(null)} onMet={load} />
      )}
      {toast}
    </>
  );
}

function FactsList({ facts, exclude }: { facts: Attendee["facts"]; exclude?: Set<string> }) {
  const rest = facts.filter((f) => !exclude?.has(f.label));
  const cats = (Object.keys(CATEGORIES) as Category[]).filter((c) => rest.some((f) => f.category === c));
  return (
    <>
      {cats.map((c) => (
        <div key={c}>
          <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
          <div className="group">
            {rest.filter((f) => f.category === c).map((f) => (
              <div className="row" key={f.id}><div className="row-main"><div className="row-title">{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}</div>{f.detail && <div className="row-sub">{f.detail}</div>}</div></div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function PersonSheet({ code, me, a, m, recommended, onClose, onMet }: { code: string; me: Attendee; a: Attendee; m: MatchView; recommended: boolean; onClose: () => void; onMet: () => void }) {
  const [why, setWhy] = useState<Why | null>(null);
  const [loading, setLoading] = useState(false);
  const [meet, setMeet] = useState(false);
  const name = first(a.name);
  const hasReason = m.reasons.length > 0 || m.shared.length > 0;

  useEffect(() => {
    if (!hasReason) return;
    let live = true;
    setLoading(true);
    api.why(code, me.id, a.id).then((w) => live && setWhy(w)).catch(() => {}).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [code, me.id, a.id, hasReason]);

  const job = a.pro?.historial.find((h) => h.actual);
  const bothLinkedIn = !!me.consent?.linkedin && !!a.consent?.linkedin && !!a.pro;
  // Mensajes: solo a quien te recomendamos o ya has saludado, y si acepta mensajes (las mismas reglas que el servidor).
  const known = recommended || m.met;
  const writeNote = !known ? null
    : a.consent?.messages === false ? `${name} no recibe mensajes.`
    : me.consent?.messages === false ? "Tienes apagado recibir mensajes. Actívalo en tu perfil para escribir." : null;
  const canWrite = known && !writeNote;

  return (
    <Sheet onClose={onClose}>
      <div className="center" style={{ padding: "22px 20px 4px" }}>
        <div style={{ display: "inline-block", padding: 6, borderRadius: "50%", border: `1px solid ${m.met ? "var(--accent)" : "var(--line2)"}` }}>
          <Avatar src={a.photo} name={a.name} size={128} />
        </div>
        <div className="sheet-name">{a.name}</div>
        {bothLinkedIn && <div className="row-sub">{a.pro!.rol}{job ? ` · ${job.empresa}` : ""}</div>}
      </div>

      <div className="find">
        <Glyph name="pin" size={18} />
        <div>
          <b>Cómo encontrarle</b>
          <span>{a.findHint ? a.findHint : "Busca su cara en la sala: no ha dejado pista."}</span>
        </div>
      </div>

      {hasReason && (
        <>
          <div className="section-header">Por qué os viene bien hablar</div>
          <div className="why pop">
            {loading && !why ? <div className="dots"><i /><i /><i /></div> : why && <><p>{why.porque}</p><Via via={why.via} /></>}
          </div>
          {why && (
            <>
              <div className="section-header">Para saludar</div>
              <div className="opener pop">{why.frase}</div>
            </>
          )}
        </>
      )}

      {m.reasons.length > 0 && (
        <>
          <div className="section-header">Lo que os puede venir bien</div>
          <div className="group">
            {m.reasons.map((r) => (
              <div className="row" key={r.kind + r.texto}>
                <div className="row-emoji"><Glyph name="work" /></div>
                <div className="row-main"><div className="row-title">{r.texto}</div></div>
                <span className="pts-tag">+{r.puntos}</span>
              </div>
            ))}
          </div>
        </>
      )}
      {m.shared.length > 0 && (
        <>
          <div className="section-header">Lo que tenéis en común</div>
          <div className="group">
            {m.shared.map((s) => (
              <div className="row" key={s.text}>
                <div className={`row-emoji ${s.strong ? "accent" : ""}`}><CatIcon cat={s.category} /></div>
                <div className="row-main"><div className="row-title" style={{ fontWeight: s.strong ? 500 : 400 }}>{s.text}</div></div>
                <span className="pts-tag">+{Math.round(s.score * 5)}</span>
              </div>
            ))}
          </div>
        </>
      )}
      {hasReason && (
        <p className="section-footer score-line">
          {m.score} puntos: {m.proPoints} por lo que buscas, {m.personalPoints} por lo que tenéis en común{m.reciprocity ? ` y ${m.reciprocity} porque a ${name} también le viene bien` : ""}.
          {m.reverse[0] && <> A {name} le aporta: {m.reverse[0].corto.charAt(0).toLowerCase() + m.reverse[0].corto.slice(1)}.</>}
        </p>
      )}

      {a.intent && (a.intent.puedeAyudar.length > 0 || a.intent.objetivos.length > 0) && (
        <>
          <div className="section-header">Lo que cuenta {name}</div>
          <div className="group">
            {a.intent.objetivos.length > 0 && <div className="row"><div className="row-main"><div className="row-sub">Busca</div><div className="row-title">{a.intent.objetivos.join(" · ")}</div></div></div>}
            {a.intent.puedeAyudar.length > 0 && <div className="row"><div className="row-main"><div className="row-sub">Puede ayudar con</div><div className="row-title">{a.intent.puedeAyudar.join(" · ")}</div></div></div>}
          </div>
        </>
      )}
      <FactsList facts={a.facts} exclude={new Set(m.shared.map((s) => s.label))} />
      {!a.consent?.linkedin && <p className="section-footer">{name} no comparte su LinkedIn.</p>}

      <div style={{ padding: "22px 20px 0", display: "grid", gap: 10 }}>
        {m.met
          ? <div className="met-done"><Glyph name="check" size={16} /> Os habéis visto. 10 puntos para cada uno.</div>
          : <button className="btn" onClick={() => setMeet(true)}>Confirmar que nos hemos visto</button>}
        {canWrite && <a className="btn secondary" href={`#/e/${code}/chat/${a.id}`}><Glyph name="msg" size={18} /> Escribirle</a>}
        {writeNote && <p className="section-footer center" style={{ margin: 0 }}>{writeNote}</p>}
        <button className="btn plain" onClick={onClose}>Cerrar</button>
      </div>
      {meet && <MeetSheet code={code} me={me} a={a} onClose={() => setMeet(false)} onDone={() => { setMeet(false); onMet(); }} />}
    </Sheet>
  );
}
