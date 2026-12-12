import { useEffect, useMemo, useState } from "react";
import "../luma.css";
import { api, local } from "../api";
import type { Registration } from "../lib/types";
import { NOT_USED } from "../lib/registration";
import { Avatar } from "../components/ui";
import { Frame, type Persona } from "./LumaMock";

// Maqueta: el formulario de inscripción al hackathon rellenándose paso a paso,
// para enseñar qué datos tiene ya Luma (y su LinkedIn y GitHub) antes de abrir Coincide.
const CODE = "nova-claude";

type Use = "si" | "parcial" | "no";
interface Item { section: string; label: string; value: string; use: Use; note?: string }

// Por qué un campo del formulario no sirve para el perfil.
const reason = (q: string) =>
  /nombre/i.test(q) ? undefined
  : /email/i.test(q) ? "Contacto"
  : /url|portfolio/i.test(q) ? "Solo para leer el perfil"
  : /rol|experiencia|equipo/i.test(q) ? "Trabajo"
  : NOT_USED.test(q) ? "Solo para el organizador"
  : undefined;

const range = (from: number, to: number | null) => `${from}–${to ?? "hoy"}`;

function itemsOf(reg: Registration): Item[] {
  const form = "Formulario de inscripción";
  const out: Item[] = reg.answers.map(({ q, a }) => /nombre/i.test(q) ? { section: form, label: q, value: a, use: "si", note: "Nombre del perfil" } : ({
    section: form, label: q, value: a || "(sin rellenar)",
    use: a && !NOT_USED.test(q) ? "si" : "no",
    note: a ? reason(q) : undefined,
  }));
  const li = reg.linkedin;
  if (li) {
    const s = "LinkedIn (simulado, a partir de la URL)";
    out.push({ section: s, label: "Titular", value: li.headline, use: "no", note: "Trabajo" });
    out.push({ section: s, label: "Ubicación", value: li.location, use: "si" });
    for (const e of li.education) out.push({ section: s, label: "Estudios", value: `${e.degree} · ${e.school} (${e.city}), ${range(e.from, e.to)}`, use: "si" });
    for (const e of li.experience) out.push({ section: s, label: "Experiencia", value: `${e.title} en ${e.company} (${e.city}), ${range(e.from, e.to)}`, use: "parcial", note: "Solo la ciudad y el año" });
    for (const v of li.volunteering) out.push({ section: s, label: "Voluntariado", value: `${v.role} · ${v.org}, ${v.year}`, use: "si" });
    out.push({ section: s, label: "Idiomas", value: li.languages.join(", "), use: "no" });
  }
  const gh = reg.github;
  if (gh) {
    const s = "GitHub (simulado, a partir de la URL)";
    for (const r of gh.repos) out.push({ section: s, label: r.name, value: r.description, use: "si" });
  }
  return out;
}

const TRIAL_Q: Partial<Record<string, string>> = { vivido: "Una ciudad donde has vivido", hobby: "Una afición", estudios: "Dónde estudiaste", evento: "Un evento al que fuiste" };

const TAG: Record<Use, string> = { si: "Coincide lo usa", parcial: "Coincide usa una parte", no: "No se usa" };

export function LumaSignup() {
  const [list, setList] = useState<Persona[]>([]);
  const [as, setAs] = useState("");
  const [reg, setReg] = useState<{ name: string; photo: string; registration: Registration } | null>(null);
  const [step, setStep] = useState(0); // cuántos campos se ven
  const [typed, setTyped] = useState(0); // letras escritas del último campo

  // Solo los perfiles de demo que tienen inscripción (Pablo, Irene).
  useEffect(() => {
    api.event(CODE).then((r) => {
      const withReg = r.demo.filter((p) => p.registered);
      setList(withReg);
      const current = local.getAs();
      setAs(withReg.find((p) => p.id === current)?.id ?? withReg[0]?.id ?? "");
    }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!as) return;
    setReg(null); setStep(0); setTyped(0);
    api.registration(CODE, as).then(setReg).catch(() => setReg(null));
  }, [as]);

  // Lo que marcó en la prueba de la página del evento (sin apuntarse): va con la inscripción.
  const items = useMemo(() => (reg ? [...itemsOf(reg.registration), ...local.trial(CODE).map((f): Item => ({
    section: "Tu prueba en la página del evento", label: TRIAL_Q[f.category] ?? f.category, value: f.label, use: "si", note: "Solo en tu navegador hasta que aceptes",
  }))] : []), [reg]);
  const current = items[step - 1];
  const done = step >= items.length && typed >= (current?.value.length ?? 0);

  // Efecto de tecleo en el campo que se acaba de rellenar.
  useEffect(() => {
    if (!current || typed >= current.value.length) return;
    const t = setTimeout(() => setTyped((n) => Math.min(current.value.length, n + 2)), 14);
    return () => clearTimeout(t);
  }, [current, typed]);

  const advance = () => {
    if (current && typed < current.value.length) return setTyped(current.value.length);
    if (step < items.length) { setStep(step + 1); setTyped(0); }
  };
  const fillAll = () => { setStep(items.length); setTyped(Number.MAX_SAFE_INTEGER); };
  const restart = () => { setStep(0); setTyped(0); };
  const goToEvent = () => { local.setAs(as); local.setRegistered(as); local.clear(CODE); location.hash = "/luma"; };

  const shown = items.slice(0, step);
  const sections = [...new Set(shown.map((i) => i.section))];
  const used = items.filter((i) => i.use !== "no").length;

  return (
    <Frame view="signup">
      <main className="lu-signup">
        <div className="lu-label">Claude Community × Nova Hackathon</div>
        <h1>Inscripción</h1>
        <p className="lu-signup-sub">Así se apunta una persona al evento en Luma. Pulsa «Avanzar» para ver cada dato que rellena y si Coincide lo usa para su perfil. Los datos son inventados.</p>

        <div className="lu-signup-who">
          <label>Persona inscrita
            <select className="lu-as" value={as} onChange={(e) => setAs(e.target.value)}>
              {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          {reg && <div className="lu-in"><Avatar src={reg.photo} name={reg.name} size={36} /><b>{reg.name}</b></div>}
        </div>

        {sections.map((sec) => (
          <section key={sec} className="lu-card lu-signup-card">
            <div className="lu-card-head">{sec}</div>
            <div className="lu-card-body">
              {shown.filter((i) => i.section === sec).map((i) => {
                const isLast = i === current;
                const value = isLast ? i.value.slice(0, typed) : i.value;
                return (
                  <div key={i.label + i.value} className={`lu-field ${isLast ? "now" : ""}`}>
                    <div className="lu-field-q">{i.label}</div>
                    <div className="lu-field-a">{value}{isLast && typed < i.value.length && <span className="lu-caret" />}</div>
                    {(!isLast || typed >= i.value.length) && (
                      <div className={`lu-use ${i.use}`}>{TAG[i.use]}{i.note ? ` · ${i.note}` : ""}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {!step && reg && <p className="lu-signup-sub">El formulario está vacío. Empieza con «Avanzar».</p>}

        {done && items.length > 0 && (
          <section className="lu-card lu-signup-card">
            <div className="lu-card-body">
              <h3 style={{ margin: 0 }}>Inscripción enviada</h3>
              <p className="lu-signup-sub" style={{ margin: "6px 0 12px" }}>
                {used} de {items.length} datos sirven para encontrarle gente. Coincide no los toca hasta que {reg?.name.split(" ")[0]} acepta en la página del evento; entonces los convierte en su borrador.
              </p>
              <button className="lu-btn" onClick={goToEvent}>Entrar como {reg?.name.split(" ")[0]} en el evento</button>
            </div>
          </section>
        )}

        <div className="lu-signup-bar">
          <span>{Math.min(step, items.length)} / {items.length}</span>
          <button className="lu-btn ghost" onClick={restart} disabled={!step}>Empezar de nuevo</button>
          <button className="lu-btn ghost" onClick={fillAll} disabled={done}>Rellenar todo</button>
          <button className="lu-btn" onClick={advance} disabled={done || !items.length} autoFocus>Avanzar</button>
        </div>
      </main>
    </Frame>
  );
}
