import { useMemo, useRef, useState } from "react";
import { api } from "../api";
import { normalize } from "../lib/match";
import { CATEGORIES, type Attendee, type Category, type EventInfo, type Fact } from "../lib/types";
import { Avatar, CatIcon, Chevron, Nav, Switch, useToast } from "../components/ui";

const uid = () => Math.random().toString(36).slice(2, 10);

const DEFAULTS: Partial<Record<Category, string[]>> = {
  evento: ["Mutua Madrid Open", "Mad Cool", "Mobile World Congress", "South Summit", "Web Summit Lisboa", "Maratón de Madrid", "Primavera Sound", "Final de la Champions en Madrid", "Sanfermines"],
  hobby: ["Pádel", "Running", "Escalada", "Yoga", "Montañismo", "Surf", "Ciclismo de carretera", "Ajedrez", "Cerámica", "Guitarra"],
  viaje: ["Japón", "Camino de Santiago", "Nueva York", "Islandia", "México", "Tailandia", "Marruecos"],
  vivido: ["Londres", "Reino Unido", "Berlín", "París", "Nueva York", "Barcelona", "Lisboa"],
};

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

export function Onboarding({ event, attendees, existing, onDone, onCancel }: Props) {
  const [step, setStep] = useState(existing ? 1 : 0);
  const [name, setName] = useState(existing?.name ?? "");
  const [photo, setPhoto] = useState(existing?.photo ?? "");
  const [facts, setFacts] = useState<Fact[]>(existing?.facts ?? []);
  const [freeText, setFreeText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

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

  const has = (cat: Category, label: string) => facts.some((f) => f.category === cat && normalize(f.label) === normalize(label));
  const add = (cat: Category, label: string, year: number | null = null) => {
    if (!label.trim() || has(cat, label)) return;
    setFacts((fs) => [...fs, { id: uid(), category: cat, label: label.trim(), year, visible: true, source: "usuario" }]);
  };
  const toggle = (cat: Category, label: string) =>
    has(cat, label) ? setFacts((fs) => fs.filter((f) => !(f.category === cat && normalize(f.label) === normalize(label)))) : add(cat, label);
  const update = (id: string, patch: Partial<Fact>) => setFacts((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const remove = (id: string) => setFacts((fs) => fs.filter((f) => f.id !== id));

  async function runExtract() {
    if (!freeText.trim()) return next();
    setExtracting(true);
    try {
      const known = [...new Set(attendees.flatMap((a) => a.facts.map((f) => f.label)))];
      const res = await api.extract(freeText, known);
      let added = 0;
      for (const f of res.facts) if (!has(f.category, f.label)) { added++; setFacts((fs) => [...fs, { ...f, id: uid() }]); }
      setToast(added ? `${added} facts nuevos${res.via === "claude" ? " con Claude" : ""}` : "No he encontrado nada nuevo");
      setFreeText("");
      next();
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setExtracting(false);
    }
  }

  async function finish() {
    setSaving(true);
    try {
      const me = await api.saveMe(event.code, existing?.id, { name, photo, facts });
      onDone(me);
    } catch (e) {
      setToast((e as Error).message);
      setSaving(false);
    }
  }

  const STEPS = 7;
  const next = () => setStep((s) => Math.min(s + 1, STEPS - 1));
  const back = () => (step === 0 || (existing && step === 1) ? onCancel?.() : setStep((s) => s - 1));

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
      title: "Antes de entrar",
      sub: `Esto es ${event.name}. Aquí no importa tu cargo. Cuéntanos cosas tuyas y te enseñamos quién en la sala tiene algo en común contigo.`,
      body: (
        <div className="group steps">
          {[["01", "Sin puestos ni empresas", "Nadie ve a qué te dedicas. Así es más fácil acercarse."],
            ["02", "Cosas que has vivido", "El Mutua Madrid Open de 2022, tu Erasmus, tu pueblo, el pádel."],
            ["03", "Tú decides qué se ve", "Cada fact tiene su interruptor."]].map(([e, t, s]) => (
            <div className="row" key={t}><div className="row-emoji">{e}</div><div className="row-main"><div className="row-title">{t}</div><div className="row-sub">{s}</div></div></div>
          ))}
        </div>
      ),
      cta: "Empezar",
    },
    1: {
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
            <div className="row"><input placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!existing} /></div>
          </div>
          <p className="section-footer">Solo tu nombre. Sin cargo ni empresa.</p>
        </>
      ),
      cta: "Continuar",
      canNext: name.trim().length > 1,
    },
    2: {
      title: "Tus sitios",
      sub: "De dónde eres y dónde has vivido. Es de lo que más une a desconocidos.",
      body: (
        <>
          <div className="section-header" style={{ marginTop: 0 }}><CatIcon cat="origen" size={14} /> Soy de</div>
          <AddInput placeholder="Ciudad o pueblo" onAdd={(v) => add("origen", v)} />
          {factRows("origen", false)}
          <div className="section-header"><CatIcon cat="vivido" size={14} /> He vivido en</div>
          {chips("vivido")}
          <AddInput placeholder="Otra ciudad o país" onAdd={(v) => add("vivido", v)} />
          {factRows("vivido", true)}
        </>
      ),
      cta: "Continuar",
    },
    3: {
      title: "Eventos en los que estuviste",
      sub: "Torneos, festivales, congresos, carreras… Con el año, mejor: así sabemos si coincidisteis.",
      body: (
        <>
          {chips("evento")}
          <AddInput placeholder="Otro evento" onAdd={(v) => add("evento", v)} />
          {factRows("evento", true)}
        </>
      ),
      cta: "Continuar",
    },
    4: {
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
      cta: "Continuar",
    },
    5: {
      title: "¿Algo más?",
      sub: "Escríbelo como te salga. Claude sacará los facts por ti y luego podrás revisarlos.",
      body: (
        <>
          <textarea className="big" value={freeText} onChange={(e) => setFreeText(e.target.value)}
            placeholder="Ej.: Hice Erasmus en Bolonia en 2015, viví dos años en Londres y en 2022 estuve en la final del Mutua Madrid Open. Los domingos juego al pádel." />
          <p className="section-footer">No compartimos este texto con nadie: solo guardamos los facts que tú apruebes.</p>
        </>
      ),
      cta: freeText.trim() ? "Sacar facts" : "Saltar",
      onNext: runExtract,
    },
    6: {
      title: "Revisa lo que se ve",
      sub: "Solo se enseñan los facts activados. Nunca mostramos tu puesto.",
      body: facts.length ? (
        <>
          {(Object.keys(CATEGORIES) as Category[]).filter((c) => facts.some((f) => f.category === c)).map((c) => (
            <div key={c}>
              <div className="section-header"><CatIcon cat={c} size={14} /> {CATEGORIES[c].title}</div>
              <div className="group">
                {facts.filter((f) => f.category === c).map((f) => (
                  <div className="row" key={f.id}>
                    <div className="row-main">
                      <div className="row-title" style={{ opacity: f.visible ? 1 : 0.45 }}>{f.label}{f.year ? <span className="muted"> · {f.year}</span> : null}</div>
                      {f.source === "claude" && <div className="row-sub">Sugerido por Claude</div>}
                    </div>
                    <Switch on={f.visible} onChange={(v) => update(f.id, { visible: v })} label={`Mostrar ${f.label}`} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      ) : (
        <p className="subtitle center">Aún no has añadido nada. Vuelve atrás y añade al menos un par de cosas para encontrar coincidencias.</p>
      ),
      cta: existing ? "Guardar cambios" : "Ver quién coincide conmigo",
      onNext: finish,
      canNext: facts.length > 0,
    },
  };

  const s = screens[step];
  return (
    <>
      <Nav
        left={step > 0 || onCancel ? <button className="nav-btn" onClick={back}><Chevron /> {step === 0 || (existing && step === 1) ? "Cerrar" : "Atrás"}</button> : null}
        title={s.title}
        right={step >= 2 && step < 6 ? <button className="nav-btn" onClick={() => setStep(6)}>Revisar</button> : null}
      />
      <div className="progress"><span>{String(step + 1).padStart(2, "0")}</span><div className="bar"><i style={{ width: `${((step + 1) / STEPS) * 100}%` }} /></div><span>{String(STEPS).padStart(2, "0")}</span></div>
      <div key={step} className="pop">
        <div className="large-title">{s.title}</div>
        {s.sub && <p className="subtitle">{s.sub}</p>}
        {s.body}
      </div>
      <div className="pad-cta" />
      <div className="footer-cta fixed">
        <button className="btn" disabled={s.canNext === false || extracting || saving} onClick={s.onNext ?? next}>
          {extracting || saving ? <span className="spinner" /> : s.cta}
        </button>
      </div>
      {toast}
    </>
  );
}
