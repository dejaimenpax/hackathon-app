import { useCallback, useEffect, useState } from "react";
import { api, local, type Profile as ProfileData } from "../api";
import type { Attendee, Consent, EventInfo } from "../lib/types";
import { Avatar, Chevron, Glyph, Nav, Switch, useToast, type GlyphName } from "../components/ui";
import { MyCode } from "../components/Meet";
import { Onboarding } from "./Onboarding";

/** "hoy, 12:40" o "11 dic, 12:40". */
export function when(iso: string, withDay = true) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  if (!withDay) return time;
  const today = new Date().toDateString() === d.toDateString();
  return today ? `hoy, ${time}` : `${d.toLocaleDateString("es-ES", { day: "numeric", month: "short" })}, ${time}`;
}

/** Mi perfil guardado en este dispositivo y el evento. Sin perfil, vuelve a la sala (que abre el onboarding). */
export function useMe(code: string) {
  const [me, setMe] = useState<Attendee | null>(() => local.getMe(code));
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  useEffect(() => {
    if (!me) { location.hash = `/e/${code}`; return; }
    api.event(code, me.id).then((r) => {
      setEvent(r.event);
      setAttendees(r.attendees);
      if (!r.attendees.some((a) => a.id === me.id)) { local.clearMe(code); location.hash = `/e/${code}`; }
    }).catch(() => {});
  }, [code, me]);
  return { me, setMe, event, attendees };
}

const CONSENT: { k: keyof Consent; icon: GlyphName; title: string; sub: (me: Attendee) => string }[] = [
  { k: "linkedin", icon: "work", title: "Tu LinkedIn", sub: () => "A qué te dedicas y dónde has trabajado. En la sala nadie ve tu cargo ni tu empresa." },
  { k: "chat", icon: "chat", title: "Tus respuestas a Coincide", sub: () => "Qué buscas, en qué puedes ayudar y a qué empresas quieres llegar." },
  { k: "personal", icon: "heart", title: "Cosas personales", sub: (me) => `Sitios, eventos y aficiones (${me.facts.filter((f) => f.visible).length}), para tener de qué hablar.` },
  { k: "luma", icon: "ticket", title: "Tu ciudad (Luma)", sub: (me) => me.luma?.ciudad ?? "De tu inscripción en Luma." },
  { k: "messages", icon: "msg", title: "Recibir mensajes", sub: () => "Solo de quien Coincide te recomienda o de quien ya has saludado." },
  { k: "mapName", icon: "people", title: "Tu nombre en el mapa de la sala", sub: (me) => `${me.consent?.mapName ? "El organizador ve tu nombre al pasar por tu punto" : "El organizador te ve como un punto sin nombre"}. Nunca ve tus notas ni tus mensajes.` },
];

export function ProfileScreen({ code }: { code: string }) {
  const { me, setMe, event, attendees } = useMe(code);
  const [data, setData] = useState<ProfileData | null>(null);
  const [inbox, setInbox] = useState<{ n: number; unread: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState<keyof Consent | null>(null);
  const [toast, setToast] = useToast();

  const meId = me?.id;
  const load = useCallback(() => {
    if (!meId) return;
    api.profile(code, meId).then(setData).catch(() => {});
    api.inbox(code, meId).then((r) => setInbox({ n: r.conversations.length, unread: r.unread })).catch(() => {});
  }, [code, meId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  if (!me || !event) return <div style={{ display: "grid", placeItems: "center", height: "60vh", color: "var(--ink2)" }}><span className="spinner" /></div>;

  if (editing)
    return (
      <Onboarding event={event} attendees={attendees.filter((a) => a.id !== me.id)} existing={me}
        onCancel={() => setEditing(false)}
        onDone={(saved) => { local.setMe(code, saved); setMe(saved); setEditing(false); }} />
    );

  const consent: Consent = { linkedin: true, luma: true, chat: true, personal: true, messages: true, mapName: false, ...me.consent };
  async function toggle(k: keyof Consent, v: boolean) {
    if (!me) return;
    setSaving(k);
    const next = { ...consent, [k]: v };
    try {
      const saved = await api.saveMe(code, me.id, { ...me, consent: next });
      // El servidor borra lo apagado; este dispositivo lo guarda por si lo vuelves a encender.
      const merged: Attendee = { ...saved, facts: next.personal ? saved.facts : me.facts, pro: saved.pro ?? me.pro, intent: saved.intent ?? me.intent, luma: saved.luma ?? me.luma };
      local.setMe(code, merged);
      setMe(merged);
      setToast(v ? "Compartido" : "Apagado. Ya no se usa ni lo ve nadie");
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setSaving(null);
    }
  }

  const points = data?.points ?? me.points ?? 0;
  const meetings = data?.meetings ?? [];

  return (
    <>
      <Nav left={<a className="nav-btn" href={`#/e/${code}`}><Chevron /> Sala</a>} title="Tu perfil" />
      <div className="center pop" style={{ padding: "4px 24px 0" }}>
        <div style={{ display: "inline-block" }}><Avatar src={me.photo} name={me.name} size={96} /></div>
        <div className="sheet-name" style={{ fontSize: 30 }}>{me.name}</div>
        <div className="row-sub">{event.name}</div>
      </div>

      <div className="points pop">
        <div className="points-n"><b>{points}</b><span>puntos</span></div>
        <div className="points-n"><b>{meetings.length}</b><span>{meetings.length === 1 ? "encuentro confirmado" : "encuentros confirmados"}</span></div>
      </div>
      <p className="section-footer">Sumas 10 puntos cada vez que confirmas un encuentro con el código de la otra persona. Ella también.</p>

      <MyCode code={code} me={me} />

      <div className="section-header">Encuentros confirmados</div>
      {meetings.length ? (
        <div className="group">
          {meetings.map((m) => (
            <a className="row link-row" key={m.other.id} href={`#/e/${code}/${m.other.id}`}>
              <Avatar src={m.other.photo} name={m.other.name} size={44} />
              <div className="row-main">
                <div className="row-title between"><span>{m.other.name}</span><span className="row-time">{when(m.at)}</span></div>
                <div className="row-sub">{m.why}</div>
              </div>
            </a>
          ))}
        </div>
      ) : <p className="off-note">Aún no has confirmado ningún encuentro. Cuando saludes a alguien de tu lista, pídele su código.</p>}

      {meetings.length > 0 && (
        <div className="group" style={{ marginTop: 12 }}>
          <a className="row link-row" href={`#/e/${code}/despues`}>
            <div className="row-emoji"><Glyph name="check" /></div>
            <div className="row-main">
              <div className="row-title">Al día siguiente</div>
              <div className="row-sub">Lo que hablasteis, lo que quedasteis en hacer y un mensaje para cada uno.</div>
            </div>
            <span className="chev"><Chevron dir="right" /></span>
          </a>
        </div>
      )}

      <div className="section-header">Mensajes</div>
      <div className="group">
        <a className="row link-row" href={`#/e/${code}/mensajes`}>
          <div className="row-emoji"><Glyph name="msg" /></div>
          <div className="row-main">
            <div className="row-title">Tus conversaciones</div>
            <div className="row-sub">{inbox ? (inbox.n ? `${inbox.n} ${inbox.n === 1 ? "conversación" : "conversaciones"}${inbox.unread ? ` · ${inbox.unread} sin leer` : ""}` : "Escribe a quien te recomendamos") : "…"}</div>
          </div>
          {inbox?.unread ? <span className="badge static">{inbox.unread}</span> : <span className="chev"><Chevron dir="right" /></span>}
        </a>
      </div>

      <div className="section-header">Lo que compartes</div>
      <div className="group consent">
        {CONSENT.map((r) => (
          <div key={r.k}>
            <div className="row">
              <div className="row-emoji" style={{ opacity: consent[r.k] ? 1 : 0.4 }}><Glyph name={r.icon} /></div>
              <div className="row-main"><div className="row-title">{r.title}</div><div className="row-sub">{r.sub(me)}</div></div>
              {saving === r.k ? <span className="spinner" style={{ marginTop: 6 }} /> : <Switch on={consent[r.k]} onChange={(v) => toggle(r.k, v)} label={r.title} />}
            </div>
          </div>
        ))}
      </div>
      <p className="section-footer">Lo que apagas deja de usarse para recomendarte y nadie lo ve. Tu nombre y tu foto siempre se ven. Nunca enseñamos tu código a nadie.</p>

      <div style={{ padding: "22px 24px 0", display: "grid", gap: 10 }}>
        <button className="btn secondary" onClick={() => setEditing(true)}>Revisar dato por dato</button>
        <button className="btn plain" onClick={() => { local.clearMe(code); location.hash = `/e/${code}`; }}>Salir de este dispositivo</button>
      </div>
      {toast}
    </>
  );
}
