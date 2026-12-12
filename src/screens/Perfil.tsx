import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Search, Wand2, X } from "lucide-react";
import { GlassButton } from "../components/liquid-glass";
import { Link } from "../components/ui";
import { api } from "../lib/api";
import { href, navigate } from "../lib/router";

// Opciones tal como aparecen en el cuestionario del kit (P10, P22, P23).
const OBJETIVOS = [
  "Cambiar de trabajo",
  "Aprender de gente de mi sector",
  "Encontrar mentor/a",
  "Conseguir clientes",
  "Conocer gente en mi ciudad",
  "Preparar entrevistas con alguien de dentro",
  "Ganar visibilidad",
  "Cambiar de sector",
  "Encontrar proveedores o partners",
  "Encontrar cofundador/a o socios",
  "Contratar talento",
  "Levantar inversión",
];
const AYUDA = ["Mentoría en mi campo", "Presentar a gente de mi red", "Revisar CV, portfolio o perfil", "Preparar entrevistas", "Dar trabajo o encargos", "Invertir o asesorar a startups"];
const AREAS = [
  "Tecnología",
  "Cultura, medios y diseño",
  "Industria y energía",
  "Finanzas y seguros",
  "Salud",
  "Hostelería, turismo y ocio",
  "Construcción e inmobiliaria",
  "Marketing y RR. HH.",
  "Derecho y consultoría",
  "Sector público y tercer sector",
  "Retail y moda",
  "Agroalimentación",
  "Ciencia e investigación",
  "Educación",
  "Logística",
];
const CONTRATANDO = ["No", "No decido yo, pero influyo", "Sí, ahora mismo", "Sí, en los próximos 6 meses"];

type Co = { id: string; nombre: string; descripcion: string };

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[14.5px] font-semibold">{label}</p>
      {hint && <p className="-mt-1 text-[12.5px] text-ink-2">{hint}</p>}
      {children}
    </div>
  );
}

function Chips({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors ${on ? "border-night bg-night text-white" : "border-line bg-paper text-ink-2 hover:border-ink-3"}`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

const input = "w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-[15px] outline-none placeholder:text-ink-3 focus:border-ink-3";

export function Perfil({ ev }: { ev: string }) {
  const [f, setF] = useState({
    nombre: "",
    rol: "",
    area: "Tecnología",
    ciudad: "Madrid",
    objetivos: [] as string[],
    busca: "",
    puedeAyudar: ["Mentoría en mi campo"] as string[],
    temaMentoria: "",
    contratando: "No",
    queLeHaceContestar: "",
  });
  const [targets, setTargets] = useState<Co[]>([]);
  const [q, setQ] = useState("");
  const [cos, setCos] = useState<Co[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    const t = setTimeout(() => api.companies(ev, q).then(setCos, () => setCos([])), 150);
    return () => clearTimeout(t);
  }, [ev, q]);

  function example() {
    setF({
      nombre: "Jaime G.",
      rol: "Ingeniero de IA en una consultora",
      area: "Tecnología",
      ciudad: "Madrid",
      objetivos: ["Conseguir clientes", "Contratar talento", "Aprender de gente de mi sector"],
      busca: "CTOs y responsables de producto que quieran aplicar IA en su empresa, y desarrolladores backend que estén pensando en cambiar de trabajo.",
      puedeAyudar: ["Mentoría en mi campo", "Presentar a gente de mi red", "Dar trabajo o encargos"],
      temaMentoria: "Pasar de backend en banca a construir agentes con IA",
      contratando: "Sí, en los próximos 6 meses",
      queLeHaceContestar: "Que vayan al grano y me cuenten un problema real que quieran resolver.",
    });
    setTargets([
      { id: "E107", nombre: "Bransera", descripcion: "" },
      { id: "E429", nombre: "Derporis", descripcion: "" },
    ]);
  }

  async function submit() {
    setErr(null);
    if (!f.nombre.trim() || !f.rol.trim()) return setErr("Pon al menos tu nombre y tu puesto.");
    if (f.objetivos.length === 0) return setErr("Elige al menos un objetivo para el evento.");
    setBusy(true);
    try {
      const { id } = await api.createProfile({ ...f, empresasObjetivo: targets.map((t) => t.id) });
      navigate(href.sugerencias(ev, id));
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="min-h-full pb-12">
      <header className="floes px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-5 text-white lg:pt-6">
        <Link to={href.evento(ev)} className="-ml-1 inline-flex items-center gap-1 py-1 text-[13px] text-white/75 hover:text-white">
          <ArrowLeft className="size-4" /> Evento
        </Link>
        <h1 className="mt-3 text-[24px] leading-tight font-semibold tracking-[-0.015em]">Tu perfil para este evento</h1>
        <p className="mt-1 text-[14px] text-white/75">Dos minutos. Solo lo que sirve para encontrarte sinergias.</p>
      </header>

      <form
        className="space-y-6 px-4 pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <button type="button" onClick={example} className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-hull-ink hover:underline">
          <Wand2 className="size-4" /> Rellenar con el perfil de ejemplo del presentador
        </button>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre">
            <input className={input} value={f.nombre} onChange={(e) => set("nombre", e.target.value)} placeholder="Nombre y inicial" />
          </Field>
          <Field label="Ciudad">
            <input className={input} value={f.ciudad} onChange={(e) => set("ciudad", e.target.value)} />
          </Field>
        </div>
        <Field label="Puesto">
          <input className={input} value={f.rol} onChange={(e) => set("rol", e.target.value)} placeholder="Por ejemplo: desarrolladora backend" />
        </Field>
        <Field label="Área">
          <select className={input} value={f.area} onChange={(e) => set("area", e.target.value)}>
            {AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </Field>
        <Field label="Qué quieres conseguir en el evento">
          <Chips options={OBJETIVOS} value={f.objetivos} onChange={(v) => set("objetivos", v)} />
        </Field>
        <Field label="A quién buscas" hint="Cuanto más concreto, mejores sugerencias.">
          <textarea className={`${input} resize-none`} rows={3} value={f.busca} onChange={(e) => set("busca", e.target.value)} placeholder="Por ejemplo: alguien de producto en una fintech que haya contratado juniors" />
        </Field>
        <Field label="Empresas donde quieres conocer a alguien" hint="Empresas de los asistentes de este evento.">
          {targets.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {targets.map((t) => (
                <span key={t.id} className="inline-flex items-center gap-1 rounded-full bg-night py-1 pr-1.5 pl-3 text-[13px] text-white">
                  {t.nombre}
                  <button type="button" aria-label={`Quitar ${t.nombre}`} onClick={() => setTargets(targets.filter((x) => x.id !== t.id))} className="rounded-full p-0.5 hover:bg-white/15">
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <label className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 focus-within:border-ink-3">
            <Search className="size-4 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca una empresa" className="w-full bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
          </label>
          <ul className="scroll-thin mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-line bg-paper">
            {cos
              .filter((c) => !targets.some((t) => t.id === c.id))
              .slice(0, 12)
              .map((c, i) => (
                <li key={c.id} className={i ? "border-t border-line" : ""}>
                  <button type="button" onClick={() => targets.length < 5 && setTargets([...targets, c])} className="w-full px-3.5 py-2 text-left hover:bg-ground">
                    <span className="block text-[14px] font-medium">{c.nombre}</span>
                    <span className="block truncate text-[12.5px] text-ink-2">{c.descripcion}</span>
                  </button>
                </li>
              ))}
          </ul>
        </Field>
        <Field label="En qué puedes ayudar a otros">
          <Chips options={AYUDA} value={f.puedeAyudar} onChange={(v) => set("puedeAyudar", v)} />
        </Field>
        <Field label="¿Estás contratando?">
          <select className={input} value={f.contratando} onChange={(e) => set("contratando", e.target.value)}>
            {CONTRATANDO.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </Field>
        <Field label="Qué te hace contestar a alguien" hint="Lo verán quienes quieran acercarse a ti.">
          <input className={input} value={f.queLeHaceContestar} onChange={(e) => set("queLeHaceContestar", e.target.value)} placeholder="Por ejemplo: que vayan al grano" />
        </Field>

        {err && (
          <p className="text-[14px] text-hull-ink" role="alert">
            {err}
          </p>
        )}
        <GlassButton type="submit" size="lg" disabled={busy}>
          {busy ? "Creando…" : "Ver con quién hablar"}
        </GlassButton>
      </form>
    </div>
  );
}
