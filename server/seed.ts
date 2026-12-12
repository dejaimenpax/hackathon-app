import { readFileSync } from "node:fs";
import type { Empresa, Persona, Stats } from "../src/lib/types.ts";

type Seed = {
  fuente: string;
  definicionCohorte: string;
  stats: Stats;
  empresas: Empresa[];
  personas: Record<string, Persona>;
};

export const seed: Seed = JSON.parse(readFileSync(new URL("./data/seed.json", import.meta.url), "utf-8"));

export const empresaPorId = (id: string) => seed.empresas.find((e) => e.id === id);
export const persona = (id: string) => seed.personas[id];

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

// Familias de rol para elegir candidatos parecidos al rol que evalúa la empresa.
const FAMILIAS: Record<string, string[]> = {
  ingenieria: ["desarroll", "backend", "full stack", "frontend", "ingenier", "qa", "software", "devops", "programad"],
  datos: ["datos", "data", "analista", "bi "],
  cliente: ["customer", "success", "cuentas", "soporte", "atencion", "cliente"],
  ventas: ["account", "comercial", "ventas", "sales", "business develop", "headhunt", "seleccion"],
  producto: ["producto", "product", "disen", "ux"],
  negocio: ["ceo", "fundador", "director", "manager", "responsable", "consultor", "cumplimiento", "operaciones"],
};

export function familia(texto: string): string[] {
  const t = norm(texto);
  return Object.entries(FAMILIAS)
    .filter(([, kws]) => kws.some((k) => t.includes(k)))
    .map(([f]) => f);
}

/** Candidatos de la cohorte ordenados por cercanía al rol evaluado (empate: más experiencia). */
export function sugerirCandidatos(empresa: Empresa, rol: string, n = 3): string[] {
  const fr = familia(rol);
  return [...empresa.cohorte]
    .map((id) => {
      const p = persona(id);
      const fp = familia(p.rol + " " + p.sector);
      const score = fp.filter((f) => fr.includes(f)).length * 10 + Math.min(p.anos, 15) / 3;
      return { id, score };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, n)
    .map((x) => x.id);
}

/** Roles sugeridos a partir de los perfiles reales de la cohorte. */
export function rolesSugeridos(empresa: Empresa): string[] {
  const set = new Set<string>();
  const base: Record<string, string> = {
    cliente: "Customer Success Manager",
    ingenieria: "Desarrollador/a backend",
    ventas: "Account Executive",
    datos: "Analista de datos",
    producto: "Product Manager",
    negocio: "Consultor/a de negocio",
  };
  const cuenta: Record<string, number> = {};
  for (const id of empresa.cohorte) for (const f of familia(persona(id).rol)) cuenta[f] = (cuenta[f] ?? 0) + 1;
  Object.entries(cuenta)
    .sort((a, b) => b[1] - a[1])
    .forEach(([f]) => base[f] && set.add(base[f]));
  if (set.size === 0) set.add("Consultor/a de negocio");
  return [...set].slice(0, 4);
}
