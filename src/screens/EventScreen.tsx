import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, authed, AuthError, local, type Api, type Inbox, type NextEvent, type Session } from "../api";
import { CATEGORIES, type Card, type Category, type EventInfo, type Fact, type Me } from "../lib/types";
import { Avatar, CatIcon, Logo, Nav, Sheet, Switch, Venn, useToast } from "../components/ui";
import { Onboarding, resizePhoto } from "./Onboarding";
import { Draft, Welcome } from "./Start";
import { Badges, Chat } from "./Chat";
import { AskSheet, type ChatMsg } from "../components/AskSheet";
import { CLOSE_MSG, getPlugin } from "../lib/plugin";

// Dentro de Luma, salir significa cerrar el panel, no ir a la portada de Coincide.
const embedded = window.parent !== window;
const leave = () => { if (embedded) window.parent.postMessage(CLOSE_MSG, location.origin); else location.hash = "/"; };
const chatOn = () => !embedded || getPlugin().chat;
const RAFFLE = 30;

export function EventScreen({ code }: { code: string }) {
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [demo, setDemo] = useState<{ id: string; name: string; photo: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(() => local.get(code));
  const [me, setMe] = useState<Me | null>(null);
  const [mode, setMode] = useState<"improve" | "edit" | null>(null);
  const [starting, setStarting] = useState(false);
  const client = useMemo(() => (session ? authed(code, session.token) : null), [code, session]);

  const logout = useCallback(() => { local.clear(code); setSession(null); setMe(null); setMode(null); }, [code]);
  // Si el servidor no reconoce el token (p. ej. tras reiniciar la demo), se vuelve a la bienvenida.
  const onError = useCallback((e: unknown) => { if (e instanceof AuthError) logout(); }, [logout]);

  useEffect(() => { api.event(code).then((r) => { setEvent(r.event); setDemo(r.demo); }).catch((e) => setError(e.message)); }, [code]);
  useEffect(() => { client?.me().then(setMe).catch(onError); }, [client, onError]);

  if (error) return <p className="subtitle center" style={{ marginTop: 80 }}>{error}. <a href="#/">Volver</a></p>;
  if (!event || (client && !me)) return <div style={{ display: "grid", placeItems: "center", height: "60vh", color: "var(--ink2)" }}><span className="spinner" /></div>;

  if (!client || !me) {
    const as = local.getAs();
    const persona = as ? demo.find((d) => d.id === as) : undefined;
    return (
      <Welcome event={event} as={persona} busy={starting} onLeave={leave}
        onAccept={async () => {
          setStarting(true);
          try {
            // Lo que marcó en la prueba de Luma pasa a su borrador (el servidor solo lo usa para personas nuevas o inscritas).
            const s = await api.start(code, persona?.id, local.trial(code));
            local.clearTrial(code);
            local.set(code, s);
            setSession(s);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setStarting(false);
          }
        }} />
    );
  }

  if (me.draft.length) return <Draft draft={me.draft} onConfirm={async (keep) => setMe(await client.confirmDraft(keep))} />;

  if (mode || !me.ready)
    return (
      <Onboarding event={event} me={me} client={client} mode={mode ?? "first"}
        onCancel={mode ? () => setMode(null) : leave}
        onDone={(saved) => { setMe(saved); setMode(null); }} />
    );

  return <Home code={code} event={event} me={me} setMe={setMe} client={client} onEdit={() => setMode("edit")} onImprove={() => setMode("improve")} onLogout={logout} onError={onError} />;
}

function Home({ code, event, me, setMe, client, onEdit, onImprove, onLogout, onError }: {
  code: string; event: EventInfo; me: Me; setMe: (m: Me) => void; client: Api;
  onEdit: () => void; onImprove: () => void; onLogout: () => void; onError: (e: unknown) => void;
}) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [proposal, setProposal] = useState<{ person: Card | null; left: number } | null>(null);
  const [skips, setSkips] = useState<string[]>(() => local.skips(code));
  const [openLink, setOpenLink] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();
  const seen = useRef<Map<string, string> | null>(null);

  const loadProposal = useCallback(() => client.proposal(skips).then(setProposal).catch(onError), [client, skips, onError]);
  // Se recarga cada 8 s: si entra alguien que coincide más contigo, aparece sin tener que salir.
  useEffect(() => {
    loadProposal();
    const t = setInterval(loadProposal, 8000);
    return () => clearInterval(t);
  }, [loadProposal]);

  const skip = (id: string) => setSkips((s) => { const n = [...s.filter((x) => x !== id), id]; local.setSkips(code, n); return n; });

  // Se consulta al servidor cada 2,5 s: avisos, estado de mis búsquedas y mis puntos.
  const poll = useCallback(() => client.inbox().then((r) => {
    setInbox(r);
    setMe(r.me);
    const prev = seen.current;
    seen.current = new Map(r.outgoing.map((o) => [o.id, o.status]));
    if (!prev) return;
    for (const o of r.outgoing) {
      if (prev.get(o.id) !== "pending") continue;
      if (o.status === "accepted") { setToast(`${o.to.name.split(" ")[0]} ha aceptado`); setOpenLink(o.id); }
      // "Ahora no" no se dice: se ofrece otra persona.
      if (o.status === "closed") { setToast("Sin respuesta por ahora. Te proponemos a otra persona."); loadProposal(); }
    }
  }).catch(onError), [client, setMe, setToast, loadProposal, onError]);
  useEffect(() => {
    poll();
    const t = setInterval(poll, 2500);
    return () => clearInterval(t);
  }, [poll]);

  async function search(c: Card) {
    setBusy(true);
    try {
      await client.request(c.id);
      await poll();
      loadProposal();
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmGoing(going: boolean) {
    if (!going && !confirm("¿Seguro que no puedes ir? Liberas tu plaza, dejas de aparecer en las propuestas y avisamos a tu pareja, si la tienes.")) return;
    try { await client.confirm(going); await poll(); loadProposal(); } catch (e) { setToast((e as Error).message); }
  }

  async function respond(id: string, accept: boolean) {
    try {
      await client.respond(id, accept);
      if (accept) setOpenLink(id);
      poll();
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  if (openLink) return <Chat client={client} id={openLink} onBack={() => { setOpenLink(null); poll(); loadProposal(); }} />;

  const waiting = inbox?.outgoing.find((o) => o.status === "pending" && !skips.includes(o.to.id));
  const person = waiting?.to ?? proposal?.person ?? null;
  const incoming = inbox?.incoming[0];
  const met = inbox?.links ?? [];
  const first = (n: string) => n.split(" ")[0];
  const phase = inbox?.phase;
  const before = phase === "antes";
  const after = phase === "despues";
  const rem = inbox?.reminder;
  const dropped = !!rem?.dropped;
  const metList = met.filter((l) => l.met);
  const improve = (
    <button className="improve" onClick={onImprove}>
      <span className="improve-title">Mejora tus coincidencias</span>
      <span className="improve-sub">Cuéntanos algo en 30 segundos o sube tu CV. Es opcional.</span>
    </button>
  );

  return (
    <>
      <Nav
        left={embedded ? null : <a className="brand" href="#/" style={{ textDecoration: "none", color: "inherit" }}><Logo size={30} /></a>}
        title={event.name}
        right={<button className="me-pill" onClick={() => setMenu(true)} aria-label="Ver mi perfil"><Avatar src={me.photo} name={me.name} size={30} /><span>Tu perfil</span></button>}
      />
      <div className="eyebrow">{[phase && PHASE_EYEBROW[phase], event.date, event.venue].filter(Boolean).join(" · ")}</div>
      <div className="large-title">{after && metList.length ? `Conociste a ${metList.length} ${metList.length === 1 ? "persona" : "personas"}` : `Hola, ${first(me.name)}`}</div>

      {!before && (
        <button className="points-row" onClick={() => setMenu(true)}>
          <span><b>{me.points}</b> puntos</span>
          <span className="muted">{me.raffle ? "Estás en el sorteo" : `${RAFFLE - me.points} para el sorteo`}</span>
          {me.badges.length > 0 && <Badges list={me.badges} />}
        </button>
      )}

      {dropped ? (
        <div className="propose"><p className="subtitle center" style={{ margin: 0 }}>Has liberado tu plaza. Gracias por avisar: ya no apareces en las propuestas.</p></div>
      ) : after ? (
        <>
          {metList.length ? <PeopleList links={metList} onOpen={setOpenLink} /> : (
            <p className="section-footer" style={{ marginTop: 0 }}>
              {met.length ? "Llegaste a conectar con estas personas. Vuestro chat sigue abierto." : "Esta vez no llegaste a conectar con nadie. En el próximo evento hay otra oportunidad."}
            </p>
          )}
          {met.length > metList.length && (
            <>
              {metList.length > 0 && <div className="section-header">También conectaste con</div>}
              <PeopleList links={met.filter((l) => !l.met)} onOpen={setOpenLink} />
            </>
          )}
          <NextCard client={client} />
        </>
      ) : (
        <>
          {before && inbox?.cancelled[0] && (
            <p className="section-footer" style={{ marginTop: 0, marginBottom: 14 }}>{inbox.cancelled[0]} no podrá ir al final. Puedes buscar a otra persona.</p>
          )}
          {before && met.length > 0 ? null : <div className="section-header">{before ? "También va a ir" : "Te proponemos conocer a"}</div>}
          {before && met.length > 0 ? null : !proposal && !inbox ? (
            <div className="propose skeleton" aria-busy="true" />
          ) : person ? (
            <div className="propose pop" key={person.id}>
              <Venn />
              <Avatar src={person.photo} name={person.name} size={124} />
              <div className="sheet-name">{person.name}</div>
              <Badges list={person.badges} />
              <div className="hint">{person.hint}</div>
              {waiting ? (
                <>
                  <div className="waiting"><span className="spinner" /> Esperando a que {first(person.name)} acepte…</div>
                  {waiting.simulated && <div className="sim-tag">Respuesta simulada en unos segundos</div>}
                  {!before && <button className="btn plain" onClick={() => skip(person.id)}>Ver otra persona</button>}
                </>
              ) : (
                <>
                  <button className="btn" disabled={busy} onClick={() => search(person)}>{busy ? <span className="spinner" /> : "Buscar"}</button>
                  {!before && <button className="btn plain" onClick={() => skip(person.id)}>Ver otra persona</button>}
                </>
              )}
            </div>
          ) : (
            <div className="propose">
              <p className="subtitle center" style={{ margin: 0 }}>
                {skips.length ? "Has visto a todas las personas que coinciden contigo." : "Aún nadie coincide contigo. Añade algo más o vuelve en un rato: la sala se va llenando."}
              </p>
              {!before && skips.length > 0 && <button className="btn secondary" onClick={() => { local.setSkips(code, []); setSkips([]); }}>Volver a empezar</button>}
            </div>
          )}

          {!before && improve}

          {(!before || met.length > 0) && <>
            <div className="section-header">{before ? "Tu pareja para el evento" : "Personas que has conocido"}</div>
            {met.length ? <PeopleList links={met} onOpen={setOpenLink} />
              : <p className="section-footer" style={{ marginTop: 0 }}>Cuando alguien acepte, aparecerá aquí.</p>}
            {before && <p className="section-footer">Quedad en el chat para veros en el evento. El resto de propuestas llegan cuando empiece.</p>}
          </>}
      {/* Aviso del día antes: «¿Confirmas que vas?» */}
          {before && rem && !rem.dropped && (rem.confirmed
            ? <p className="section-footer">Has confirmado que vas.</p>
            : (
              <div className="group" style={{ marginTop: 22 }}>
                <div className="meet-body">
                  <div className="tag">Aviso · un día antes</div>
                  <div className="row-title"><b>¿Confirmas que vas?</b></div>
                  <p className="row-sub">{[rem.atLeast ? `Al menos ${rem.atLeast} personas que van comparten algo contigo.` : "", rem.pair ? `${first(rem.pair)} te espera.` : ""].filter(Boolean).join(" ") || "Así el organizador sabe con cuántos contar."}</p>
                  <button className="btn" onClick={() => confirmGoing(true)}>Sí, voy</button>
                  <button className="btn secondary" onClick={() => confirmGoing(false)}>No puedo ir</button>
                </div>
              </div>
            ))}


          {before && improve}
        </>
      )}

      <div style={{ height: 96 }} />
      {phase === "durante" && chatOn() && !askOpen && !menu && !incoming && (
        <button className="fab" onClick={() => setAskOpen(true)}><Logo size={24} stroke="#fff" /> Pregúntale a Coincide</button>
      )}
      {askOpen && (
        <AskSheet client={client} msgs={chat} setMsgs={setChat} onClose={() => setAskOpen(false)}
          onSearch={async (c) => { setAskOpen(false); await search(c); }} />
      )}

      {incoming && (
        <Sheet onClose={() => {}}>
          <div className="center" style={{ padding: "18px 24px 4px" }}>
            <div className="tag">Te está buscando</div>
            <div style={{ display: "inline-block", marginTop: 16 }}><Avatar src={incoming.from.photo} name={incoming.from.name} size={112} /></div>
            <div className="sheet-name">{incoming.from.name}</div>
            <Badges list={incoming.from.badges} />
            <div className="hint">{incoming.from.hint}</div>
          </div>
          <div style={{ padding: "18px 24px 0", display: "grid", gap: 8 }}>
            <button className="btn" onClick={() => respond(incoming.id, true)}>Aceptar</button>
            <button className="btn plain" onClick={() => respond(incoming.id, false)}>Ahora no</button>
          </div>
        </Sheet>
      )}

      {menu && (
        <Sheet onClose={() => setMenu(false)}>
          <div className="center" style={{ padding: "20px 20px 4px" }}>
            <button className="photo-pick" style={{ margin: "0 auto" }} onClick={() => photoRef.current?.click()} aria-label="Cambiar foto">
              <Avatar src={me.photo} name={me.name} size={96} />
              <span className="badge"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></span>
            </button>
            <input ref={photoRef} type="file" accept="image/*" hidden
              onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setMe(await client.update({ photo: await resizePhoto(f) })); }} />
            <div className="sheet-name" style={{ fontSize: 26 }}>{me.name}</div>
            <Badges list={me.badges} />
            <p className="row-sub" style={{ margin: "10px 0 0" }}>Los demás solo ven tu foto, tu nombre, tus insignias y una pista. Lo de abajo, solo cuando los dos aceptáis conoceros.</p>
          </div>
          <div className="section-header">Tus puntos (solo los ves tú)</div>
          <div className="group">
            <div className="row"><div className="row-main"><div className="row-title"><b>{me.points}</b> puntos · {me.meetings} {me.meetings === 1 ? "encuentro" : "encuentros"}</div>
              <div className="row-sub">{me.raffle ? "Ya estás en el sorteo del organizador" : `Con ${RAFFLE} puntos entras en el sorteo del organizador`}{me.prize ? `: ${me.prize}` : ""}.</div></div></div>
            <div className="row"><div className="row-main"><div className="row-sub">+10 por cada encuentro confirmado con código. Insignias: «Primer encuentro» con 1 y «Buen conector» con 3; esas sí las ven los demás.</div></div></div>
          </div>
          <div className="section-header">Lo que usamos para encontrarte gente · {me.facts.filter((f) => f.visible).length}</div>
          <FactsList facts={me.facts.filter((f) => f.visible)} />
          <div style={{ padding: "20px 24px 0", display: "grid", gap: 10 }}>
            <button className="btn" onClick={() => { setMenu(false); onEdit(); }}>Editar mis facts</button>
            <button className="btn secondary" onClick={async () => {
              if (!confirm("¿Borrar tu perfil, tus conversaciones y tus puntos? No se puede deshacer.")) return;
              await client.deleteMe().catch(() => {});
              onLogout();
            }}>Borrar mis datos</button>
            <button className="btn plain" onClick={onLogout}>Salir de este dispositivo</button>
          </div>
        </Sheet>
      )}
      {toast}
    </>
  );
}

const PHASE_EYEBROW = { antes: "Antes del evento", durante: "Durante el evento", despues: "Después del evento" } as const;

function PeopleList({ links, onOpen }: { links: Inbox["links"]; onOpen: (id: string) => void }) {
  return (
    <div className="people">
      {links.map((l) => (
        <button key={l.id} className="person" onClick={() => onOpen(l.id)}>
          <Avatar src={l.partner.photo} name={l.partner.name} size={52} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="person-name">{l.partner.name}{l.met && <span className="person-count">ENCUENTRO</span>}</div>
            <div className="muted-facts">{l.shared || l.last || "Abrid el chat para encontraros"}</div>
          </div>
        </button>
      ))}
    </div>
  );
}

/** Próximo evento del organizador (simulado) y, de quienes has conocido, quién va. */
function NextCard({ client }: { client: Api }) {
  const [n, setN] = useState<NextEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => client.next().then(setN).catch(() => {}), [client]);
  useEffect(() => { load(); }, [load]);
  if (!n) return null;
  const save = async (join: boolean, visible: boolean) => {
    setBusy(true);
    try { await client.joinNext(join, visible); await load(); } finally { setBusy(false); }
  };
  const names = n.going.map((g) => g.name.split(" ")[0]);
  return (
    <>
      <div className="section-header">Próximo evento</div>
      <div className="group">
        <div className="meet-body">
          <div className="row-title"><b>{n.event.name}</b></div>
          <p className="row-sub">{n.event.date} · {n.event.venue}</p>
          {n.event.simulated && <div className="sim-tag" style={{ marginTop: 0, width: "fit-content" }}>Evento simulado para la demo</div>}
          {n.going.length > 0 && (
            <div className="row" style={{ padding: 0, gap: 10 }}>
              {n.going.slice(0, 3).map((g) => <Avatar key={g.id} src={g.photo} name={g.name} size={36} />)}
              <span className="row-sub">{names.length === 1 ? `${names[0]} ya va` : `${names.slice(0, -1).join(", ")} y ${names.at(-1)} ya van`}</span>
            </div>
          )}
          <div className="row" style={{ padding: 0, justifyContent: "space-between" }}>
            <span className="row-sub">Que lo vean las personas que he conocido</span>
            <Switch on={n.visible} label="Que lo vean las personas que he conocido" onChange={(v) => n.joined ? save(true, v) : setN({ ...n, visible: v })} />
          </div>
          {n.joined ? (
            <>
              <p className="row-title center">Te has apuntado</p>
              <button className="btn plain" disabled={busy} onClick={() => save(false, n.visible)}>Ya no voy</button>
            </>
          ) : <button className="btn" disabled={busy} onClick={() => save(true, n.visible)}>Me apunto</button>}
        </div>
      </div>
    </>
  );
}

function FactsList({ facts }: { facts: Fact[] }) {
  const cats = (Object.keys(CATEGORIES) as Category[]).filter((c) => facts.some((f) => f.category === c));
  return (
    <>
      {cats.map((c) => (
        <div key={c}>
          <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
          <div className="group">
            {facts.filter((f) => f.category === c).map((f) => (
              <div className="row" key={f.id}><div className="row-main"><div className="row-title">{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}</div>{(f.detail || f.from) && <div className="row-sub">{[f.detail, f.from && `De tu ${f.from === "Inscripción" ? "inscripción" : f.from}`].filter(Boolean).join(" · ")}</div>}</div></div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
