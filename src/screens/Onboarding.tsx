import { useEffect, useMemo, useRef, useState } from "react";
import { api, type OnboardDraft } from "../api";
import { normalize } from "../lib/match";
import { useSpeech } from "../lib/speech";
import { CATEGORIES, type Attendee, type Category, type Consent, type EventInfo, type Fact, type Intent, type Pro } from "../lib/types";
import { Avatar, CatIcon, Chevron, demoHelpers, Glyph, Nav, SourceTag, Switch, useToast, Via, type GlyphName } from "../components/ui";

const uid = () => Math.random().toString(36).slice(2, 10);

const DEFAULTS: Partial<Record<Category, string[]>> = {
  evento: ["Mutua Madrid Open", "Mad Cool", "Mobile World Congress", "South Summit", "Web Summit Lisboa", "Maratón de Madrid", "Primavera Sound", "Final de la Champions en Madrid", "Sanfermines"],
  hobby: ["Pádel", "Running", "Escalada", "Yoga", "Montañismo", "Surf", "Ciclismo de carretera", "Ajedrez", "Cerámica", "Guitarra"],
  viaje: ["Japón", "Camino de Santiago", "Nueva York", "Islandia", "México", "Tailandia", "Marruecos"],
  vivido: ["Londres", "Reino Unido", "Berlín", "París", "Nueva York", "Barcelona", "Lisboa"],
};

/** Preguntas fijas del principio. Después, Claude elige 1-3 adaptativas. */
const BASE = [
  { q: "¿Qué buscas en este evento?", hint: "Inversión, clientes, un trabajo nuevo, alguien a quien contratar…" },
  { q: "¿Y en qué puedes ayudar a otros?", hint: "Tu experiencia, contactos, contratar, revisar un CV…" },
  { q: "Ahora algo personal: ¿de qué te gusta hablar fuera del trabajo?", hint: "Un viaje, un evento al que fuiste, una afición, de dónde eres…" },
];
// Respuestas de ejemplo para presentar (persona de demo: Natalia V., R017 del kit).
const EXAMPLES = [
  "Estoy preparando la serie A, así que busco gente de fondos que inviertan en marketing o economía de creadores. Y estoy contratando un head of sales para España.",
  "Puedo contar cómo levantar una ronda semilla siendo fundadora extranjera en España, y presentar a gente de mi red de medios y publicidad.",
  "Juego al pádel siempre que puedo, estuve en la final del Mutua Madrid Open en 2022 y el año pasado me fui a Japón.",
];
const exampleFor = (q: string) =>
  /empresa|fondo|llegar|organizaci/i.test(q) ? "Me encantaría llegar a Grupo Telar y a Meridiano."
    : /perfil|persona|head|contrat|buscas exactamente/i.test(q) ? "Alguien con experiencia vendiendo marketing a marcas en España, que quiera montar equipo."
    : /de dónde|vivido|ciudad/i.test(q) ? "Soy de Europa del Este y vivo en Barcelona desde 2022."
    : "Me interesa sobre todo el sector de medios y marketing digital.";

async function resizePhoto(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const size = 360;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL("image/jpeg", 0.82);
}

function AddInput({ placeholder, onAdd }: { placeholder: string; onAdd: (v: string) => void }) {
  const [v, setV] = useState("");
  const commit = () => { if (v.trim()) { onAdd(v); setV(""); } };
  return (
    <div className="group" style={{ marginTop: 12 }}>
      <div className="row">
        <input placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && commit()} />
        {v.trim() && <button className="nav-btn" onClick={commit}>Añadir</button>}
      </div>
    </div>
  );
}

interface Props {
  event: EventInfo;
  attendees: Attendee[];
  existing: Attendee | null;
  onDone: (me: Attendee) => void;
  onCancel?: () => void;
}

type Phase = "consent" | "chat" | "review" | "extra";
interface Msg { role: "ai" | "me"; text: string; why?: string; via?: string }
/** Un dato de la conversación con su interruptor. */
interface Item { id: string; group: "objetivo" | "busca" | "ayuda" | "mentoria" | "empresa" | "sector" | "contrata"; label: string; on: boolean }

function itemsFrom(d: Pick<OnboardDraft, "objetivos" | "busca" | "puedeAyudar" | "temaMentoria" | "contratando" | "empresasObjetivo" | "sectoresInteres">): Item[] {
  const out: Item[] = [];
  d.objetivos.forEach((x) => out.push({ id: uid(), group: "objetivo", label: x, on: true }));
  if (d.busca.trim()) out.push({ id: uid(), group: "busca", label: d.busca.trim(), on: true });
  d.empresasObjetivo.forEach((x) => out.push({ id: uid(), group: "empresa", label: x.nombre, on: true }));
  d.sectoresInteres.forEach((x) => out.push({ id: uid(), group: "sector", label: x, on: true }));
  if (d.contratando.startsWith("Sí")) out.push({ id: uid(), group: "contrata", label: d.contratando, on: true });
  d.puedeAyudar.forEach((x) => out.push({ id: uid(), group: "ayuda", label: x, on: true }));
  if (d.temaMentoria.trim()) out.push({ id: uid(), group: "mentoria", label: d.temaMentoria.trim(), on: true });
  return out;
}

export function Onboarding({ event, attendees, existing, onDone, onCancel }: Props) {
  const [phase, setPhase] = useState<Phase>(existing ? "review" : "consent");
  const [name, setName] = useState(existing?.name ?? "");
  const [photo, setPhoto] = useState(existing?.photo ?? "");
  const [consent, setConsent] = useState<Consent>({ linkedin: true, luma: true, chat: true, personal: true, messages: true, mapName: false, ...existing?.consent });
  const [url, setUrl] = useState("");
  const [pro, setPro] = useState<Pro | null>(existing?.pro ?? null);
  const [importing, setImporting] = useState(false);
  const [ciudad, setCiudad] = useState(existing?.luma?.ciudad ?? event.city ?? "Madrid");
  const [facts, setFacts] = useState<Fact[]>(existing?.facts ?? []);
  const [items, setItems] = useState<Item[]>(() => (existing?.intent ? itemsFrom(existing.intent) : []));
  const [intentSource, setIntentSource] = useState<Intent["source"]>(existing?.intent?.source ?? "usuario");
  const [contestar] = useState(existing?.intent?.queLeHaceContestar ?? "");
  const [resumen, setResumen] = useState<{ text: string; via?: string } | null>(null);
  const [hint, setHint] = useState(existing?.findHint ?? "");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  // Conversación
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "ai", text: BASE[0].q }]);
  const [transcript, setTranscript] = useState<{ q: string; a: string }[]>([]);
  const [pending, setPending] = useState<{ q: string; why?: string; via?: string } | null>({ q: BASE[0].q });
  const [adaptive, setAdaptive] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [input, setInput] = useState("");
  const [chatDone, setChatDone] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const speech = useSpeech((t) => setInput((p) => (p.trim() ? `${p.trim()} ${t}` : t)));
  const helpers = demoHelpers();

  useEffect(() => {
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }));
  }, [msgs.length, thinking, speech.interim]);

  const has = (cat: Category, label: string) => facts.some((f) => f.category === cat && normalize(f.label) === normalize(label));
  const add = (cat: Category, label: string, year: number | null = null) => {
    if (!label.trim() || has(cat, label)) return;
    setFacts((fs) => [...fs, { id: uid(), category: cat, label: label.trim(), year, visible: true, source: "usuario" }]);
  };
  const toggle = (cat: Category, label: string) =>
    has(cat, label) ? setFacts((fs) => fs.filter((f) => !(f.category === cat && normalize(f.label) === normalize(label)))) : add(cat, label);
  const update = (id: string, patch: Partial<Fact>) => setFacts((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const remove = (id: string) => setFacts((fs) => fs.filter((f) => f.id !== id));

  // Sugerencias: lo más repetido entre los asistentes del evento + una lista base.
  const suggestions = useMemo(() => {
    const out: Partial<Record<Category, string[]>> = {};
    for (const cat of Object.keys(CATEGORIES) as Category[]) {
      const counts = new Map<string, { label: string; n: number }>();
      for (const a of attendees) for (const f of a.facts) if (f.category === cat) {
        const k = normalize(f.label);
        counts.set(k, { label: f.label, n: (counts.get(k)?.n ?? 0) + 1 });
      }
      const popular = [...counts.values()].sort((a, b) => b.n - a.n).map((x) => x.label);
      const merged = [...popular, ...(DEFAULTS[cat] ?? [])];
      out[cat] = merged.filter((l, i) => merged.findIndex((m) => normalize(m) === normalize(l)) === i).slice(0, 10);
    }
    return out;
  }, [attendees]);

  async function importLinkedIn() {
    setImporting(true);
    try {
      const r = await api.linkedin(url);
      setPro(r.pro);
      setCiudad(r.ciudad);
      if (!name.trim()) setName(r.name);
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  function applyDraft(d: OnboardDraft, via: string) {
    setItems(itemsFrom(d));
    setIntentSource(via === "claude" ? "claude" : "usuario");
    setResumen(d.resumen ? { text: d.resumen, via } : null);
    setFacts((fs) => {
      const out = [...fs];
      for (const f of d.facts) if (!out.some((x) => x.category === f.category && normalize(x.label) === normalize(f.label))) out.push({ ...f, id: uid() });
      return out;
    });
  }

  async function answer(text: string) {
    const a = text.trim();
    if (!a || !pending || thinking) return;
    if (speech.listening) speech.stop();
    setInput("");
    const t = [...transcript, { q: pending.q, a }];
    setTranscript(t);
    setMsgs((m) => [...m, { role: "me", text: a }]);
    const isBase = t.length < BASE.length;
    if (isBase) {
      const nx = BASE[t.length];
      setPending({ q: nx.q });
      setTimeout(() => setMsgs((m) => [...m, { role: "ai", text: nx.q }]), 350);
      return;
    }
    // Tras las fijas y tras cada adaptativa: Claude extrae el perfil y decide si falta algo.
    const asked = t.length - BASE.length;
    setPending(null);
    setThinking(true);
    try {
      const r = await api.onboard({ code: event.code, name, pro: consent.linkedin ? pro : null, transcript: t, adaptiveAsked: asked });
      applyDraft(r.draft, r.via);
      if (r.next && asked < 3) {
        setAdaptive(asked + 1);
        setPending({ q: r.next.question, why: r.next.why, via: r.via });
        setMsgs((m) => [...m, { role: "ai", text: r.next!.question, why: r.next!.why, via: r.via }]);
      } else {
        setChatDone(true);
        setMsgs((m) => [...m, { role: "ai", text: "Gracias. Ya tengo lo que necesito: revisa lo que he entendido y decide qué se usa.", via: r.via }]);
      }
    } catch (e) {
      setToast((e as Error).message);
      setChatDone(true);
    } finally {
      setThinking(false);
    }
  }

  async function finish() {
    setSaving(true);
    const on = (g: Item["group"]) => items.filter((i) => i.on && i.group === g).map((i) => i.label);
    const intent: Intent | undefined = consent.chat && items.length
      ? {
        objetivos: on("objetivo"), busca: on("busca").join(" "), puedeAyudar: on("ayuda"), temaMentoria: on("mentoria").join(" "),
        contratando: on("contrata")[0] ?? "No", empresasObjetivo: on("empresa").map((nombre) => ({ nombre, id: existing?.intent?.empresasObjetivo.find((e) => e.nombre === nombre)?.id })),
        sectoresInteres: on("sector"), queLeHaceContestar: contestar || undefined, source: intentSource,
      }
      : undefined;
    try {
      const me = await api.saveMe(event.code, existing?.id, {
        name, photo, consent, facts, pro: pro ?? undefined, intent, luma: { ciudad, source: pro ? "dataset" : "usuario" }, findHint: hint,
      });
      onDone(me);
    } catch (e) {
      setToast((e as Error).message);
      setSaving(false);
    }
  }

  const close = onCancel ? <button className="nav-btn" onClick={onCancel}><Chevron /> Cerrar</button> : null;

  /* ---------- 1. Consentimiento ---------- */
  if (phase === "consent") {
    const rows: { k: keyof Consent; icon: GlyphName; title: string; sub: string }[] = [
      { k: "linkedin", icon: "work", title: "Tu LinkedIn", sub: "A qué te dedicas, dónde has trabajado y a quién conoces. En la sala nadie ve tu cargo ni tu empresa: solo los usamos para saber quién te puede venir bien." },
      { k: "luma", icon: "ticket", title: "Tu inscripción en Luma", sub: `Ciudad (${ciudad}). Tu nombre y tu foto siempre se ven: así te encuentran en la sala.` },
      { k: "chat", icon: "chat", title: "Tus respuestas a Coincide", sub: "Qué buscas, en qué puedes ayudar y a qué empresas quieres llegar. Por texto o por voz." },
      { k: "personal", icon: "heart", title: "Cosas personales en común", sub: "Sitios, eventos y aficiones, para tener de qué hablar al saludar." },
      { k: "messages", icon: "msg", title: "Recibir mensajes", sub: "Para quedar en la sala. Solo te pueden escribir quien Coincide te recomienda o quien ya has saludado." },
      { k: "mapName", icon: "people", title: "Aparecer con mi nombre en el mapa de la sala", sub: "El organizador ve un mapa de la sala sin nombres. Si lo activas, verá el tuyo al pasar por tu punto. Nunca ve tus notas ni tus mensajes." },
    ];
    return (
      <>
        <Nav left={close} title="Qué compartes" />
        <div className="pop">
          <div className="large-title">Tú decides qué compartes</div>
          <p className="subtitle">Coincide te dice a quién deberías conocer en {event.name}, y por qué. Lo que apagues no se usa para emparejarte ni lo ve nadie.</p>

          <div className="ident">
            <button className="photo-pick small" onClick={() => fileRef.current?.click()} aria-label="Elegir foto">
              <Avatar src={photo} name={name || "?"} size={64} />
            </button>
            <input ref={fileRef} type="file" accept="image/*" capture="user" hidden
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await resizePhoto(f)); }} />
            <div className="group" style={{ margin: 0, flex: 1 }}>
              <div className="row"><input aria-label="Nombre" placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} /></div>
            </div>
          </div>

          <div className="group consent">
            {rows.map((r) => (
              <div key={r.k}>
                <div className="row">
                  <div className="row-emoji" style={{ opacity: consent[r.k] ? 1 : 0.4 }}><Glyph name={r.icon} /></div>
                  <div className="row-main"><div className="row-title">{r.title}</div><div className="row-sub">{r.sub}</div></div>
                  <Switch on={consent[r.k]} onChange={(v) => setConsent((c) => ({ ...c, [r.k]: v }))} label={r.title} />
                </div>
                {r.k === "linkedin" && consent.linkedin && (
                  <div className="li-box">
                    {pro ? (
                      <div className="li-card pop">
                        <div className="li-head"><b>{pro.rol}</b><button className="nav-btn" onClick={() => { setPro(null); setUrl(""); }}>Cambiar</button></div>
                        <div className="row-sub">{pro.sector} · {pro.historial.find((h) => h.actual)?.empresa ?? "Por cuenta propia"}</div>
                        <div className="row-sub">{pro.historial.length} puestos en su historial · {pro.trayectoria?.split(". ")[0]}.</div>
                        <div className="li-note"><Glyph name="lock" size={13} /> En la demo, LinkedIn no se lee: este perfil sale del dataset del kit ({pro.kitId}).</div>
                      </div>
                    ) : (
                      <div className="li-input">
                        <input aria-label="URL de LinkedIn" placeholder="linkedin.com/in/tu-nombre" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && importLinkedIn()} />
                        <button className="btn small" disabled={!url.trim() || importing} onClick={importLinkedIn}>{importing ? <span className="spinner" /> : "Importar"}</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="section-footer">Puedes cambiarlo cuando quieras desde tu perfil. Nunca enseñamos tu código de encuentro ni lo que tengas apagado.</p>
          {helpers && !pro && consent.linkedin && <p className="section-footer"><button className="link" onClick={() => setUrl("linkedin.com/in/natalia-v")}>Usar el LinkedIn de ejemplo</button></p>}
        </div>
        <div className="pad-cta" />
        <div className="footer-cta fixed">
          <button className="btn" disabled={name.trim().length < 2 || (consent.linkedin && !pro && url.trim().length > 0)} onClick={() => setPhase(consent.chat ? "chat" : "review")}>
            {consent.chat ? "Empezar la conversación" : "Continuar"}
          </button>
        </div>
        {toast}
      </>
    );
  }

  /* ---------- 2. Conversación (texto o voz) ---------- */
  if (phase === "chat") {
    const step = Math.min(transcript.length + 1, BASE.length);
    const counter = transcript.length < BASE.length ? `Pregunta ${step} de ${BASE.length}` : chatDone ? "Listo" : `Una más para afinar (${adaptive} de 3)`;
    return (
      <div className="chat">
        <Nav left={<button className="nav-btn" onClick={() => setPhase("consent")}><Chevron /> Atrás</button>} title="Conversación"
          right={transcript.length >= BASE.length ? <button className="nav-btn" onClick={() => setPhase("review")}>Revisar</button> : null} />
        <div className="chat-meta">{counter}</div>
        <div className="chat-scroll" ref={scroller}>
          {msgs.map((m, i) =>
            m.role === "me"
              ? <div key={i} className="msg-user">{m.text}</div>
              : (
                <div key={i} className="msg-ai q">
                  <p>{m.text}</p>
                  {i === 0 || BASE.some((b) => b.q === m.text) ? <div className="row-sub">{BASE.find((b) => b.q === m.text)?.hint}</div> : null}
                  {m.why && <div className="why-q">Te lo pregunto porque: {m.why.replace(/^\w/, (c) => c.toLowerCase())} <Via via={m.via} /></div>}
                </div>
              ),
          )}
          {thinking && <div className="dots" aria-label="Pensando"><i /><i /><i /></div>}
          {speech.listening && <div className="msg-user interim">{speech.interim || "Te escucho…"}</div>}
        </div>

        {chatDone ? (
          <div className="footer-cta"><button className="btn" onClick={() => setPhase("review")}>Revisar mi perfil</button></div>
        ) : (
          <form className="ask-input" onSubmit={(e) => { e.preventDefault(); answer(input); }}>
            <div className="chat-field">
              {speech.error && <div className="speech-err">{speech.error}</div>}
              {helpers && pending && !input && (
                <button type="button" className="link" onClick={() => setInput(transcript.length < 3 ? EXAMPLES[transcript.length] : exampleFor(pending.q))}>Respuesta de ejemplo</button>
              )}
              <textarea rows={2} value={input} disabled={!pending || thinking} placeholder={speech.supported ? "Escribe o pulsa el micro y habla" : "Escribe tu respuesta"}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); answer(input); } }} />
            </div>
            {speech.supported && (
              <button type="button" className={`mic ${speech.listening ? "on" : ""}`} disabled={!pending || thinking}
                onClick={() => (speech.listening ? speech.stop() : speech.start())} aria-label={speech.listening ? "Parar de grabar" : "Responder por voz"}>
                {speech.listening ? <span className="mic-stop" /> : <Glyph name="mic" size={20} />}
              </button>
            )}
            <button type="submit" className={`ask-send ${input.trim() ? "on" : ""}`} disabled={!input.trim() || !pending || thinking} aria-label="Enviar">
              <Glyph name="arrow" size={16} stroke={2.2} />
            </button>
          </form>
        )}
        {toast}
      </div>
    );
  }

  /* ---------- 3b. Añadir cosas personales a mano (pasos originales de Sergio, en una pantalla) ---------- */
  if (phase === "extra") {
    const factRows = (cat: Category, withYear: boolean) => {
      const list = facts.filter((f) => f.category === cat);
      if (!list.length) return null;
      return (
        <div className="group pop" style={{ marginTop: 12 }}>
          {list.map((f) => (
            <div className="row" key={f.id}>
              <div className="row-emoji"><CatIcon cat={cat} /></div>
              <div className="row-main row-title">{f.label}</div>
              {withYear && (
                <input className="year-input" inputMode="numeric" placeholder="Año" value={f.year ?? ""}
                  onChange={(e) => update(f.id, { year: e.target.value ? Number(e.target.value.replace(/\D/g, "").slice(0, 4)) : null })} />
              )}
              <button className="del" aria-label="Quitar" onClick={() => remove(f.id)}><Glyph name="close" size={12} /></button>
            </div>
          ))}
        </div>
      );
    };
    const chips = (cat: Category) => (
      <div className="chips">
        {(suggestions[cat] ?? []).map((l) => <button key={l} className={`chip ${has(cat, l) ? "on" : ""}`} onClick={() => toggle(cat, l)}>{l}</button>)}
      </div>
    );
    const block = (cat: Category, title: string, placeholder: string, withYear: boolean) => (
      <>
        <div className="section-header"><CatIcon cat={cat} size={14} /> {title}</div>
        {chips(cat)}
        <AddInput placeholder={placeholder} onAdd={(v) => add(cat, v)} />
        {factRows(cat, withYear)}
      </>
    );
    return (
      <>
        <Nav left={<button className="nav-btn" onClick={() => setPhase("review")}><Chevron /> Listo</button>} title="Cosas personales" />
        <div className="large-title">Cosas personales</div>
        <p className="subtitle">Con el año, mejor: así sabemos si coincidisteis en el mismo sitio.</p>
        <div className="section-header" style={{ marginTop: 0 }}><CatIcon cat="origen" size={14} /> Soy de</div>
        <AddInput placeholder="Ciudad o pueblo" onAdd={(v) => add("origen", v)} />
        {factRows("origen", false)}
        {block("vivido", "He vivido en", "Otra ciudad o país", true)}
        {block("evento", "Eventos en los que estuve", "Otro evento", true)}
        {block("hobby", "Aficiones", "Otra afición", false)}
        {block("viaje", "Viajes", "Otro viaje", true)}
        <div className="pad-cta" />
        <div className="footer-cta fixed"><button className="btn" onClick={() => setPhase("review")}>Volver a la revisión</button></div>
      </>
    );
  }

  /* ---------- 3. Revisión con interruptor por dato ---------- */
  const GROUPS: { g: Item["group"]; title: string }[] = [
    { g: "objetivo", title: "Qué buscas" }, { g: "busca", title: "A quién quieres conocer" }, { g: "empresa", title: "Empresas a las que quieres llegar" },
    { g: "sector", title: "Sectores que te interesan" }, { g: "contrata", title: "Estás contratando" }, { g: "ayuda", title: "En qué puedes ayudar" },
    { g: "mentoria", title: "Tema en el que orientas" },
  ];
  const setItem = (id: string, on: boolean) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, on } : x)));
  const block = (title: string, k: keyof Consent, icon: GlyphName, body: React.ReactNode, empty?: React.ReactNode) => (
    <section className="review-block">
      <div className="review-head">
        <span><Glyph name={icon} size={15} /> {title}</span>
        <Switch on={consent[k]} onChange={(v) => setConsent((c) => ({ ...c, [k]: v }))} label={`Compartir ${title}`} />
      </div>
      {consent[k] ? body : <p className="off-note">Apagado: no se usa para emparejarte y nadie lo ve.{empty}</p>}
    </section>
  );

  return (
    <>
      <Nav left={existing ? close : <button className="nav-btn" onClick={() => setPhase(consent.chat ? "chat" : "consent")}><Chevron /> Atrás</button>} title="Revisa tu perfil" />
      <div className="pop">
        <div className="large-title">Esto es lo que se usa</div>
        <p className="subtitle">Apaga lo que no quieras compartir. Los demás solo ven lo que está encendido.</p>

        {resumen && <div className="summary"><p>{resumen.text}</p><Via via={resumen.via} /></div>}

        {block("Tu LinkedIn", "linkedin", "work", pro ? (
          <div className="group">
            <div className="row"><div className="row-main"><div className="row-title">{pro.rol}</div><div className="row-sub">{pro.sector} · {pro.historial.find((h) => h.actual)?.empresa ?? "Por cuenta propia"} <SourceTag source={pro.source} /></div></div></div>
          </div>
        ) : <p className="off-note">No has importado tu LinkedIn. <button className="link" onClick={() => setPhase("consent")}>Importarlo</button></p>)}

        {block("Lo que buscas y ofreces", "chat", "chat", items.length ? (
          <>
            {GROUPS.filter(({ g }) => items.some((i) => i.group === g)).map(({ g, title }) => (
              <div key={g}>
                <div className="section-header">{title}</div>
                <div className="group">
                  {items.filter((i) => i.group === g).map((i) => (
                    <div className="row" key={i.id}>
                      <div className="row-main"><div className="row-title" style={{ opacity: i.on ? 1 : 0.45 }}>{i.label}</div></div>
                      <Switch on={i.on} onChange={(v) => setItem(i.id, v)} label={`Usar ${i.label}`} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <p className="section-footer">{intentSource === "claude" ? "Extraído por Claude de tus respuestas." : intentSource === "dataset" ? "Del dataset del kit (respuestas de esta persona)." : "Sacado de tus respuestas."}</p>
          </>
        ) : <p className="off-note">Aún no has respondido a la conversación. <button className="link" onClick={() => setPhase("chat")}>Responder</button></p>)}

        {block("Cosas personales", "personal", "heart", (
          <>
            {(Object.keys(CATEGORIES) as Category[]).filter((c) => facts.some((f) => f.category === c)).map((c) => (
              <div key={c}>
                <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
                <div className="group">
                  {facts.filter((f) => f.category === c).map((f) => (
                    <div className="row" key={f.id}>
                      <div className="row-main">
                        <div className="row-title" style={{ opacity: f.visible ? 1 : 0.45 }}>{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}</div>
                        {f.source && f.source !== "usuario" && <div className="row-sub"><SourceTag source={f.source} /></div>}
                      </div>
                      <Switch on={f.visible} onChange={(v) => update(f.id, { visible: v })} label={`Mostrar ${f.label}`} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div style={{ padding: "12px 24px 0" }}><button className="btn secondary" onClick={() => setPhase("extra")}>{facts.length ? "Añadir más cosas" : "Añadir sitios, eventos o aficiones"}</button></div>
          </>
        ))}

        {block("Ciudad (Luma)", "luma", "ticket", <div className="group"><div className="row"><input aria-label="Ciudad" value={ciudad} onChange={(e) => setCiudad(e.target.value)} /></div></div>)}

        <section className="review-block">
          <div className="review-head"><span><Glyph name="pin" size={15} /> Para que te encuentren</span></div>
          <div className="group"><div className="row"><input aria-label="Pista para encontrarte" placeholder="Opcional. Ej.: jersey verde, cerca del escenario" value={hint} onChange={(e) => setHint(e.target.value)} /></div></div>
          <p className="section-footer">Tu foto y tu nombre siempre se ven. La pista solo si la escribes.</p>
        </section>

        <section className="review-block">
          <div className="review-head">
            <span><Glyph name="msg" size={15} /> Recibir mensajes</span>
            <Switch on={consent.messages} onChange={(v) => setConsent((c) => ({ ...c, messages: v }))} label="Recibir mensajes" />
          </div>
          <p className="off-note">{consent.messages ? "Te pueden escribir quien Coincide te recomienda y quien ya has saludado, para quedar en la sala." : "Apagado: nadie te puede escribir y tú tampoco puedes escribir."}</p>
        </section>

        <section className="review-block">
          <div className="review-head">
            <span><Glyph name="people" size={15} /> Tu nombre en el mapa de la sala</span>
            <Switch on={consent.mapName} onChange={(v) => setConsent((c) => ({ ...c, mapName: v }))} label="Aparecer con mi nombre en el mapa de la sala" />
          </div>
          <p className="off-note">{consent.mapName ? "El organizador verá tu nombre al pasar por tu punto en el mapa. Nunca ve tus notas ni tus mensajes." : "Apagado: en el mapa del organizador eres un punto sin nombre."}</p>
        </section>
      </div>
      <div className="pad-cta" />
      <div className="footer-cta fixed">
        <button className="btn" disabled={saving || name.trim().length < 2} onClick={finish}>
          {saving ? <span className="spinner" /> : existing ? "Guardar cambios" : "Ver a quién debería conocer"}
        </button>
      </div>
      {toast}
    </>
  );
}
