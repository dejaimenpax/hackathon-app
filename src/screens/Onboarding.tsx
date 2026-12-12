import { useEffect, useMemo, useRef, useState } from "react";
import type { Api } from "../api";
import { api as publicApi } from "../api";
import { normalize } from "../lib/match";
import { CATEGORIES, type Category, type EventInfo, type Fact, type Me } from "../lib/types";
import { Avatar, CatIcon, Chevron, Logo, Nav, Switch, useToast } from "../components/ui";

const uid = () => Math.random().toString(36).slice(2, 10);

const DEFAULTS: Partial<Record<Category, string[]>> = {
  evento: ["Mutua Madrid Open", "Mad Cool", "Mobile World Congress", "South Summit", "Web Summit Lisboa", "Maratón de Madrid", "Primavera Sound", "Final de la Champions en Madrid", "Sanfermines"],
  hobby: ["Pádel", "Running", "Escalada", "Yoga", "Montañismo", "Surf", "Ciclismo de carretera", "Ajedrez", "Cerámica", "Guitarra"],
  viaje: ["Japón", "Camino de Santiago", "Nueva York", "Islandia", "México", "Tailandia", "Marruecos"],
  vivido: ["Londres", "Reino Unido", "Berlín", "París", "Nueva York", "Barcelona", "Lisboa"],
};

export async function resizePhoto(file: File): Promise<string> {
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
        <input aria-label={placeholder} placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && commit()} />
        {v.trim() && <button className="nav-btn" onClick={commit}>Añadir</button>}
      </div>
    </div>
  );
}

/** Universidad o programa + ciudad + año -> "Erasmus en Bolonia" · 2016. */
function StudyInput({ onAdd }: { onAdd: (label: string, year: number | null) => void }) {
  const [what, setWhat] = useState("");
  const [city, setCity] = useState("");
  const [year, setYear] = useState("");
  const ok = what.trim().length > 1;
  const commit = () => {
    if (!ok) return;
    onAdd(city.trim() ? `${what.trim()} en ${city.trim()}` : what.trim(), year ? Number(year) : null);
    setWhat(""); setCity(""); setYear("");
  };
  return (
    <div className="group" style={{ marginTop: 12 }}>
      <div className="row"><input aria-label="Universidad o programa" placeholder="Universidad o programa (Erasmus, máster…)" value={what} onChange={(e) => setWhat(e.target.value)} /></div>
      <div className="row">
        <input aria-label="Ciudad" placeholder="Ciudad" value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === "Enter" && commit()} />
        <input className="year-input" aria-label="Año" inputMode="numeric" placeholder="Año" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} onKeyDown={(e) => e.key === "Enter" && commit()} />
        {ok && <button className="nav-btn" onClick={commit}>Añadir</button>}
      </div>
    </div>
  );
}

// Dictado con la Web Speech API. Solo en contexto seguro (https o localhost) y si el navegador la tiene.
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const SR = (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;
export const micAvailable = !!SR && window.isSecureContext;

/** Dictado. `long`: modo continuo para contar algo largo, con contador y corte automático a los 90 s. */
export function useDictation(setText: (f: (prev: string) => string) => void, long = false) {
  const [listening, setListening] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<Rec | null>(null);
  useEffect(() => () => rec.current?.stop(), []);
  useEffect(() => {
    if (!listening || !long) return;
    const t = setInterval(() => setSeconds((x) => { if (x + 1 >= MAX_SECONDS) rec.current?.stop(); return x + 1; }), 1000);
    return () => clearInterval(t);
  }, [listening, long]);
  const toggle = () => {
    if (!SR) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new SR();
    r.lang = "es-ES";
    r.interimResults = true;
    r.continuous = long;
    let base = "";
    setText((prev) => { base = prev ? prev.trimEnd() + " " : ""; return prev; });
    r.onresult = (e) => setText(() => base + Array.from(e.results).map((x) => x[0].transcript).join(""));
    r.onend = r.onerror = () => setListening(false);
    rec.current = r;
    r.start();
    if (seconds >= MAX_SECONDS) setSeconds(0);
    setListening(true);
  };
  return { listening, toggle, seconds };
}
const MAX_SECONDS = 90;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function MicButton({ listening, onClick }: { listening: boolean; onClick: () => void }) {
  if (!micAvailable) return null;
  return (
    <button type="button" className={`ask-mic ${listening ? "on" : ""}`} onClick={onClick} aria-label={listening ? "Parar dictado" : "Dictar"} aria-pressed={listening}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
    </button>
  );
}

/** Enter envía, salvo mientras un IME compone (keyCode 229 cubre Safari). */
export const enterToSend = (e: React.KeyboardEvent, send: () => void) => {
  if (e.key !== "Enter" || e.shiftKey) return;
  e.preventDefault();
  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
  send();
};

// Lo que más ayuda a encontrar coincidencias; se enseña mientras la persona habla.
const PROMPTS = ["De dónde eres", "Dónde has vivido o estudiado (y cuándo)", "Un evento que no olvides, con el año", "Qué haces el fin de semana"];
const NEEDS_YEAR: Category[] = ["evento", "vivido", "estudios", "viaje"];

interface Props {
  event: EventInfo;
  me: Me;
  client: Api;
  /** first: primera vez (solo "Cuéntame" y listo). improve: desde inicio, para sumar más. edit: revisar todo. */
  mode: "first" | "improve" | "edit";
  onDone: (me: Me) => void;
  onCancel?: () => void;
}

export function Onboarding({ event, me, client, mode, onDone, onCancel }: Props) {
  const editing = mode === "edit";
  const [step, setStep] = useState(mode === "improve" || (mode === "first" && me.name) ? 1 : 0);
  const [name, setName] = useState(me.name);
  const [photo, setPhoto] = useState(me.photo);
  const [facts, setFacts] = useState<Fact[]>(me.facts);
  const [room, setRoom] = useState<Partial<Record<Category, string[]>>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  // "Cuéntame"
  const [story, setStory] = useState("");
  const [found, setFound] = useState<{ f: Fact; on: boolean }[] | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [readStory, setReadStory] = useState(""); // texto ya analizado: si cambia, se vuelve a analizar
  const dict = useDictation(setStory, true);

  useEffect(() => { publicApi.suggestions(event.code).then(setRoom).catch(() => {}); }, [event.code]);

  // Sugerencias para los pasos a mano: lo que comparten varias personas (sin nombres) + una lista base.
  const suggestions = useMemo(() => {
    const out: Partial<Record<Category, string[]>> = {};
    for (const cat of Object.keys(CATEGORIES) as Category[]) {
      const merged = [...(room[cat] ?? []), ...(DEFAULTS[cat] ?? [])];
      out[cat] = merged.filter((l, i) => merged.findIndex((m) => normalize(m) === normalize(l)) === i).slice(0, 10);
    }
    return out;
  }, [room]);
  // Temas de la sala para tocar: solo lo que comparten varias personas, sin decir quién.
  const topics = useMemo(() => (["evento", "viaje", "hobby", "vivido", "estudios"] as Category[])
    .flatMap((c) => (room[c] ?? []).slice(0, 5).map((label) => ({ category: c, label }))), [room]);

  const has = (cat: Category, label: string) => facts.some((f) => f.category === cat && normalize(f.label) === normalize(label));
  const add = (cat: Category, label: string, year: number | null = null) => {
    if (!label.trim() || has(cat, label)) return;
    setFacts((fs) => [...fs, { id: uid(), category: cat, label: label.trim(), year, visible: true, source: "usuario" }]);
  };
  // Para los temas de la sala basta con el nombre: "Valencia" cuenta aunque la tengas como origen.
  const hasLabel = (label: string) => facts.some((f) => normalize(f.label) === normalize(label));
  const toggle = (cat: Category, label: string) =>
    has(cat, label) ? setFacts((fs) => fs.filter((f) => !(f.category === cat && normalize(f.label) === normalize(label)))) : add(cat, label);
  const update = (id: string, patch: Partial<Fact>) => setFacts((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const remove = (id: string) => setFacts((fs) => fs.filter((f) => f.id !== id));

  const REVIEW = 3;
  const MANUAL = [4, 5, 6];
  const next = () => setStep((s) => (s === MANUAL.at(-1) ? REVIEW : s + 1));
  const firstStep = mode === "edit" ? 0 : mode === "improve" || me.name ? 1 : 0;
  const back = () => (step === firstStep ? onCancel?.() : setStep((s) => (s === MANUAL[0] ? REVIEW : s - 1)));

  const docRef = useRef<HTMLInputElement>(null);
  // CV, LinkedIn exportado a PDF, carta o portfolio: Claude lo lee y lo convierte en facts que la persona revisa.
  async function importDoc(file: File) {
    if (file.size > 6_000_000) return setToast("El archivo pesa más de 6 MB.");
    if (file.type !== "application/pdf") {
      const text = await file.text();
      return setStory((s) => (s ? s + "\n\n" : "") + text.slice(0, 12000));
    }
    const pdf = await new Promise<string>((ok, ko) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1] ?? "");
      r.onerror = () => ko(r.error);
      r.readAsDataURL(file);
    });
    await runExtract(pdf);
  }

  async function runExtract(pdf?: string) {
    if (dict.listening) dict.toggle();
    setExtracting(true);
    try {
      const r = await client.extract(pdf ? "" : story, pdf);
      if (!pdf) setReadStory(story);
      const fresh = r.facts.map((f) => ({ f: { ...f, id: uid() }, on: true }));
      // Lo nuevo se suma a lo que ya se había sacado (por ejemplo, CV + lo que cuenta).
      setFound((prev) => [...(prev ?? []), ...fresh.filter((x) => !(prev ?? []).some((p) => normalize(p.f.label) === normalize(x.f.label)))]);
      if (!r.facts.length) setToast("No he sacado nada. Prueba a contar algo más concreto.");
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setExtracting(false);
    }
  }

  // Repregunta: hasta 2 cosas sin año, que es lo que convierte "los dos fuisteis" en "coincidisteis".
  const pending = [...(found ?? []).filter((x) => x.on).map((x) => x.f), ...facts]
    .filter((f) => NEEDS_YEAR.includes(f.category) && !f.year)
    .filter((f, i, all) => all.findIndex((g) => normalize(g.label) === normalize(f.label)) === i)
    .slice(0, 2);
  const setYear = (id: string, year: number | null) => {
    setFound((fs) => fs && fs.map((x) => (x.f.id === id ? { ...x, f: { ...x.f, year } } : x)));
    update(id, { year });
  };

  // Lo aceptado se une al perfil: si ya existía, completa año y detalle.
  function merged() {
    const out = [...facts];
    for (const f of (found ?? []).filter((x) => x.on).map((x) => x.f)) {
      const i = out.findIndex((x) => x.category === f.category && normalize(x.label) === normalize(f.label));
      if (i >= 0) out[i] = { ...out[i], year: f.year ?? out[i].year, detail: f.detail ?? out[i].detail };
      else out.push({ ...f, visible: true });
    }
    return out;
  }
  function mergeFound() {
    setFacts(merged());
    setFound(null);
    setStory("");
    setReadStory("");
    next();
  }

  async function finish(list = facts) {
    setSaving(true);
    try {
      onDone(await client.update({ name, photo, facts: list }));
    } catch (e) {
      setToast((e as Error).message);
      setSaving(false);
    }
  }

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
              <input className="year-input" aria-label={`Año de ${f.label}`} inputMode="numeric" placeholder="Año" value={f.year ?? ""}
                onChange={(e) => update(f.id, { year: e.target.value ? Number(e.target.value.replace(/\D/g, "").slice(0, 4)) : null })} />
            )}
            <button className="del" aria-label="Quitar" onClick={() => remove(f.id)}><svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg></button>
          </div>
        ))}
      </div>
    );
  };

  const chips = (cat: Category) => (
    <div className="chips">
      {(suggestions[cat] ?? []).map((l) => (
        <button key={l} className={`chip ${has(cat, l) ? "on" : ""}`} onClick={() => toggle(cat, l)}>{l}</button>
      ))}
    </div>
  );

  const screens: Record<number, { title: string; sub?: string; body: React.ReactNode; cta: string; canNext?: boolean; onNext?: () => void }> = {
    0: {
      title: "¿Cómo te encuentran?",
      sub: "Tu nombre y una foto reciente para que te reconozcan en la sala.",
      body: (
        <>
          <button className="photo-pick" onClick={() => fileRef.current?.click()} aria-label="Elegir foto">
            <Avatar src={photo} name={name || "?"} size={132} />
            <span className="badge"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" capture="user" hidden
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await resizePhoto(f)); }} />
          <div className="group">
            <div className="row"><input aria-label="Nombre y apellido" placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!name} /></div>
          </div>
          <p className="section-footer">Solo tu nombre. Sin cargo ni empresa.</p>
        </>
      ),
      cta: "Continuar",
      canNext: name.trim().length > 1,
    },
    1: {
      title: "Cuéntame",
      sub: micAvailable
        ? "Habla un minuto, como si te presentaras a alguien en la barra. Claude saca los datos y tú eliges cuáles se quedan."
        : "Escríbelo como te salga, como si te presentaras a alguien en la barra. Claude saca los datos y tú eliges cuáles se quedan.",
      body: (
        <div className="story">
          <button type="button" className="btn secondary story-import" onClick={() => docRef.current?.click()} disabled={extracting}>
            Rellenar con mi CV, LinkedIn o portfolio
          </button>
          <input ref={docRef} type="file" accept="application/pdf,.txt,.md" hidden
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importDoc(f).catch((err) => setToast((err as Error).message)); }} />
          <p className="section-footer" style={{ marginTop: -6 }}>PDF de tu CV o de tu perfil de LinkedIn (Más → Guardar en PDF). Solo sacamos lo personal; el archivo no se guarda. También puedes pegar abajo el texto de tu portfolio o tu GitHub.</p>
          <ul className="story-prompts" aria-label="Ideas">{PROMPTS.map((p) => <li key={p}>{p}</li>)}</ul>
          {micAvailable && (
            <button type="button" className={`story-mic ${dict.listening ? "on" : ""}`} onClick={dict.toggle} aria-pressed={dict.listening}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              <span>{dict.listening ? `Te escucho · ${clock(dict.seconds)} / ${clock(MAX_SECONDS)}` : story ? "Seguir hablando" : "Pulsa y habla"}</span>
            </button>
          )}
          <textarea className="big" aria-label="Lo que quieres que sepan de ti" value={story} onChange={(e) => setStory(e.target.value)}
            placeholder="Ej.: Soy de Soria. Hice el Erasmus en Bolonia en 2016 y viví en Londres en 2019. En 2022 estuve en la final del Mutua Madrid Open. Los domingos escalo." />
          {found && found.length > 0 && (
            <>
              <div className="section-header">He entendido esto · toca para quitar</div>
              <div className="chips pop">
                {found.map(({ f, on }) => (
                  <button key={f.id} className={`chip ${on ? "on" : ""}`} aria-pressed={on}
                    onClick={() => setFound((fs) => fs && fs.map((x) => (x.f.id === f.id ? { ...x, on: !on } : x)))}>
                    <CatIcon cat={f.category} size={14} /> {f.label}{f.year ? ` · ${f.year}` : ""}
                  </button>
                ))}
              </div>
            </>
          )}
          {found && pending.length > 0 && (
            <>
              <div className="section-header">¿En qué año fue?</div>
              <div className="group pop">
                {pending.map((f) => (
                  <div className="row" key={f.id}>
                    <div className="row-emoji"><CatIcon cat={f.category} /></div>
                    <div className="row-main row-title">{f.label}</div>
                    <input className="year-input" aria-label={`Año de ${f.label}`} inputMode="numeric" placeholder="Año"
                      onChange={(e) => setYear(f.id, e.target.value.length === 4 ? Number(e.target.value.replace(/\D/g, "")) : null)} />
                  </div>
                ))}
              </div>
              <p className="section-footer">Con el año sabemos si coincidisteis en el mismo sitio a la vez. Es opcional.</p>
            </>
          )}
        </div>
      ),
      // Primera vez: con lo que haya, directo a la propuesta (sin pantallas de temas ni revisión).
      ...(story.trim() && story !== readStory
        ? { cta: "Sacar mis datos", onNext: () => runExtract() }
        : found ? (mode === "first" ? { cta: "Ver a quién conocer", onNext: () => finish(merged()) } : { cta: "Continuar", onNext: mergeFound })
        : facts.length ? (mode === "first" ? { cta: "Saltar", onNext: () => finish() } : { cta: "Saltar", onNext: next })
        : { cta: "Prefiero elegir de una lista", onNext: () => setStep(MANUAL[0]) }),
      canNext: !extracting,
    },
    2: {
      title: "¿Te suena alguno?",
      sub: "Son cosas que comparten varias personas de la sala. Toca las que vayan contigo.",
      body: topics.length ? (
        <div className="chips">
          {topics.map((t) => (
            <button key={t.category + t.label} className={`chip ${hasLabel(t.label) ? "on" : ""}`} aria-pressed={hasLabel(t.label)}
              onClick={() => hasLabel(t.label) ? setFacts((fs) => fs.filter((f) => normalize(f.label) !== normalize(t.label))) : add(t.category, t.label)}>
              <CatIcon cat={t.category} size={14} /> {t.label}
            </button>
          ))}
        </div>
      ) : <p className="subtitle">La sala aún se está llenando. Sigue adelante.</p>,
      ...(mode === "improve" ? { cta: "Guardar", onNext: () => finish() } : { cta: "Continuar" }),
    },
    3: {
      title: "Revisa lo que se ve",
      sub: "Solo se usan los facts activados. Nadie los ve hasta que los dos aceptáis conoceros.",
      body: (
        <>
          {facts.length ? (Object.keys(CATEGORIES) as Category[]).filter((c) => facts.some((f) => f.category === c)).map((c) => (
            <div key={c}>
              <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
              <div className="group">
                {facts.filter((f) => f.category === c).map((f) => (
                  <div className="row" key={f.id}>
                    <div className="row-main">
                      <div className="row-title" style={{ opacity: f.visible ? 1 : 0.45 }}>{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}</div>
                      {f.detail ? <div className="row-sub">{f.detail}</div> : f.source === "claude" && <div className="row-sub">Sacado por Claude</div>}
                    </div>
                    <Switch on={f.visible} onChange={(v) => update(f.id, { visible: v })} label={`Mostrar ${f.label}`} />
                  </div>
                ))}
              </div>
            </div>
          )) : <p className="subtitle center">Aún no hay nada. Cuéntanos algo o añádelo a mano.</p>}
          <div style={{ padding: "16px 24px 0" }}>
            <button className="btn secondary" onClick={() => setStep(MANUAL[0])}>Añadir más a mano</button>
          </div>
        </>
      ),
      cta: editing ? "Guardar cambios" : "Ver a quién conocer",
      onNext: finish,
      canNext: facts.some((f) => f.visible),
    },
    4: {
      title: "Tus sitios",
      sub: "De dónde eres, dónde has vivido y dónde estudiaste.",
      body: (
        <>
          <div className="section-header" style={{ marginTop: 0 }}><CatIcon cat="origen" size={14} /> Soy de</div>
          <AddInput placeholder="Ciudad o pueblo" onAdd={(v) => add("origen", v)} />
          {factRows("origen", false)}
          <div className="section-header"><CatIcon cat="vivido" size={14} /> He vivido en</div>
          {chips("vivido")}
          <AddInput placeholder="Otra ciudad o país" onAdd={(v) => add("vivido", v)} />
          {factRows("vivido", true)}
          <div className="section-header"><CatIcon cat="estudios" size={14} /> Estudios</div>
          <StudyInput onAdd={(label, year) => add("estudios", label, year)} />
          {factRows("estudios", true)}
        </>
      ),
      cta: "Continuar",
    },
    5: {
      title: "Eventos en los que estuviste",
      sub: "Torneos, festivales, congresos, carreras… Con el año, mejor.",
      body: (
        <>
          {chips("evento")}
          <AddInput placeholder="Otro evento" onAdd={(v) => add("evento", v)} />
          {factRows("evento", true)}
        </>
      ),
      cta: "Continuar",
    },
    6: {
      title: "Lo que te gusta",
      sub: "Aficiones, deportes y viajes que te marcaron.",
      body: (
        <>
          <div className="section-header" style={{ marginTop: 0 }}><CatIcon cat="hobby" size={14} /> Aficiones</div>
          {chips("hobby")}
          <AddInput placeholder="Otra afición" onAdd={(v) => add("hobby", v)} />
          {factRows("hobby", false)}
          <div className="section-header"><CatIcon cat="viaje" size={14} /> Viajes</div>
          {chips("viaje")}
          <AddInput placeholder="Otro viaje" onAdd={(v) => add("viaje", v)} />
          {factRows("viaje", true)}
        </>
      ),
      cta: "Volver a revisar",
    },
  };

  const s = screens[step];
  const manual = MANUAL.includes(step);
  return (
    <>
      <Nav
        left={step > 0 || onCancel ? <button className="nav-btn" onClick={back}><Chevron /> {step === 0 ? "Cerrar" : "Atrás"}</button> : null}
        title={s.title}
        right={manual ? <button className="nav-btn" onClick={() => setStep(REVIEW)}>Revisar</button> : null}
      />
      {manual
        ? <div className="progress"><span>A mano</span><div className="bar"><i style={{ width: `${((step - 3) / 3) * 100}%` }} /></div><span>{step - 3}/3</span></div>
        : <div className="progress"><span>{String(step + 1).padStart(2, "0")}</span><div className="bar"><i style={{ width: `${((step + 1) / 4) * 100}%` }} /></div><span>04</span></div>}
      <div key={step} className="pop">
        <div className="large-title">{step === 1 ? <span className="ob-title"><Logo size={34} /> {s.title}</span> : s.title}</div>
        {s.sub && <p className="subtitle">{s.sub}</p>}
        {s.body}
      </div>
      <div className="pad-cta" />
      <div className="footer-cta fixed">
        <button className="btn" disabled={s.canNext === false || saving} onClick={s.onNext ?? next}>
          {saving || extracting ? <span className="spinner" /> : s.cta}
        </button>
      </div>
      {toast}
    </>
  );
}
