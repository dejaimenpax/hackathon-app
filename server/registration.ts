import type { Category, Fact, Registration } from "../src/lib/types.ts";
import { normalize } from "../src/lib/match.ts";
import { claudeEnabled, extractFacts, ruleExtract } from "./claude.ts";

import { NOT_USED as SKIP } from "../src/lib/registration.ts";

type Draft = Omit<Fact, "id" | "visible">;

/** LinkedIn ya viene estructurado: se traduce tal cual, sin cargos ni empresas (y sin que nadie invente nada). */
function linkedinFacts(reg: Registration): Draft[] {
  const li = reg.linkedin;
  if (!li) return [];
  const out: Draft[] = [];
  for (const e of li.education)
    out.push(/erasmus/i.test(e.degree)
      ? { category: "estudios", label: `Erasmus en ${e.city}`, year: e.from }
      : { category: "estudios", label: e.school, year: e.from, detail: `${e.degree} en ${e.city}` });
  const erasmus = new Set(li.education.filter((e) => /erasmus/i.test(e.degree)).map((e) => normalize(e.city)));
  for (const e of li.experience) if (!erasmus.has(normalize(e.city))) out.push({ category: "vivido", label: e.city, year: e.from });
  for (const v of li.volunteering) out.push({ category: "evento", label: v.org, year: v.year, detail: v.role });
  return out.map((f) => ({ ...f, from: "LinkedIn", source: "dataset" }));
}

/** Texto libre (respuestas del formulario y descripciones de GitHub), sin email, enlaces ni preguntas de trabajo. */
function freeText(reg: Registration): { from: string; text: string }[] {
  const out: { from: string; text: string }[] = [];
  const answers = reg.answers.filter((x) => x.a.trim() && !SKIP.test(x.q)).map((x) => `${x.q}: ${x.a}`);
  if (answers.length) out.push({ from: "Inscripción", text: answers.join("\n") });
  const gh = reg.github;
  if (gh?.repos.length) out.push({ from: "GitHub", text: `Proyectos personales que tiene en GitHub:\n${gh.repos.map((r) => `- ${r.description}`).join("\n")}` });
  return out;
}

// Sin Claude: ciudad del formulario y reglas simples sobre lo que cuenta de sí.
function ruleFree(reg: Registration): Draft[] {
  const out: Draft[] = [];
  const city = reg.answers.find((x) => /ciudad/i.test(x.q))?.a;
  if (city) out.push({ category: "vivido", label: city, year: null, from: "Inscripción" });
  const free = reg.answers.filter((x) => /algo de ti|construir|hackathon/i.test(x.q)).map((x) => x.a).join(". ");
  for (const f of ruleExtract(free)) out.push({ ...f, from: "Inscripción" });
  return out;
}

/**
 * Borrador a partir de lo que la persona ya dio al inscribirse (formulario, LinkedIn, GitHub).
 * Se hace al aceptar Coincide: antes no se procesa nada.
 */
export async function draftFromRegistration(reg: Registration, known: string[]): Promise<Fact[]> {
  let free: Draft[] = [];
  if (claudeEnabled()) {
    // Una fuente tras otra: lo ya sacado se pasa como conocido para que no salga dos veces con otro nombre.
    for (const src of freeText(reg)) {
      try {
        const r = await extractFacts(src.text, [...known, ...free.map((f) => `${f.label} (${f.category})`)]);
        free.push(...r.facts.map((f) => ({ ...f, from: src.from })));
      } catch (e) {
        console.error(e);
      }
    }
  }
  if (!free.length) free = ruleFree(reg);
  const facts = [...free, ...linkedinFacts(reg)];
  // Un dato por nombre: si sale en varias fuentes, se queda el primero y se completa año y detalle.
  const out: Fact[] = [];
  for (const f of facts) {
    const same = out.find((x) => normalize(x.label) === normalize(f.label));
    if (same) {
      // "De dónde eres" no lleva año; "Madrid" (vive) y "Madrid 2020" (LinkedIn) son el mismo dato.
      if (same.category === f.category || same.category === "vivido") { same.year ??= f.year; same.detail ??= f.detail; }
      continue;
    }
    out.push({ ...f, id: `reg-${out.length}`, visible: false, category: f.category as Category, ...(f.category === "origen" ? { year: null } : {}) });
  }
  return out.slice(0, 15);
}
