import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Fact } from "../../shared/domain.ts";
import { fold } from "../../shared/text.ts";
import { createMcpClient } from "./mcp-client.ts";
import type { EnrichResult, ProfileEnricher } from "./types.ts";

// El MCP de Nova tiene 165 herramientas, entre ellas enviar mensajes, lanzar campañas o revelar contactos (con coste).
// Coincide solo usa estas, de lectura salvo crear y borrar la búsqueda temporal que hace falta para encontrar a alguien.
const TOOLS = { create: "search_create", execute: "search_execute", results: "search_results", profile: "profile_get", remove: "search_delete" } as const;
const POLL_MS = 10_000;
const MAX_WAIT_MS = 4 * 60_000;
const EMPTY = { general: {}, roles: {}, companies: {}, languages: {}, educations: {} };

const CATS = ["origen", "vivido", "viaje", "hobby", "estudios", "evento", "otro"] as const;
const Schema = z.object({
  facts: z.array(z.object({ category: z.enum(CATS), label: z.string(), year: z.number().int().nullable(), detail: z.string() })),
  work: z.object({ sector: z.string(), area: z.string(), rol: z.string(), trayectoria: z.string() }).nullable(),
  summary: z.string(),
});

export const NOVA_SYSTEM = `Eres Coincide, una app de networking para eventos que une a la gente por cosas personales que tienen en común, no por su cargo. Recibes el perfil profesional público de una persona (JSON de Nova Recruiter). Ella ha dado permiso para usarlo.

- "facts": como mucho 6 hechos personales que salgan del perfil: ciudades o países donde vivió o trabajó ("vivido"), de dónde es si consta ("origen"), dónde estudió, Erasmus o intercambios ("estudios"), idiomas, voluntariados o aficiones que figuren ("hobby" u "otro"). label corto, canónico, en español y sin año ("Londres", "Universidad de Sevilla", "Erasmus en Bolonia"). Si equivale a una etiqueta de la lista de la sala, usa exactamente esa. year solo si consta. detail: el matiz en menos de 12 palabras, o cadena vacía.
- Nunca pongas en facts ni en summary el puesto, el cargo, el nivel ni el nombre de una empresa.
- "work": sector y área en general, rol y una trayectoria de una o dos frases. Es interno (sirve para el buscador de la app) y nunca se enseña.
- "summary": una frase para la persona, en español de España y tuteando, sobre qué has encontrado. Sin cargo ni empresa.
- No incluyas salud, religión, ideología, orientación sexual ni datos de contacto. No inventes nada que no esté en el perfil.`;

const pick = (o: any, ...keys: string[]) => keys.map((k) => o?.[k]).find((v) => v != null && v !== "");
const rowsOf = (r: any): any[] => r?.data ?? r?.results ?? r?.profiles ?? r?.items ?? [];
const profileIdOf = (row: any): string | undefined => pick(row, "slug", "profileId", "publicIdentifier", "id") ?? pick(row?.profile, "slug", "profileId", "id");
const text = (row: any) => fold(JSON.stringify(row ?? {}));

/** Sin Claude: lo evidente del perfil (estudios, ciudades, idiomas) a partir de campos con nombres habituales. */
function ruleFacts(p: any): Fact[] {
  const out: { category: Fact["category"]; label: string; year: number | null }[] = [];
  const add = (category: Fact["category"], label: unknown, year: unknown = null) => {
    if (typeof label !== "string" || label.trim().length < 2) return;
    const l = label.split(",")[0].trim();
    if (!out.some((f) => fold(f.label) === fold(l))) out.push({ category, label: l, year: typeof year === "number" ? year : null });
  };
  for (const e of [].concat(pick(p, "educations", "education") ?? [])) add("estudios", pick(e, "school", "institution", "schoolName", "name"), pick(e, "endYear"));
  add("vivido", pick(p, "location", "city"));
  for (const x of [].concat(pick(p, "experiences", "experience") ?? [])) add("vivido", pick(x, "location", "city"));
  for (const l of [].concat(pick(p, "languages") ?? [])) add("otro", typeof l === "string" ? `Habla ${l}` : pick(l, "name", "language") && `Habla ${pick(l, "name", "language")}`);
  const stamp = Date.now().toString(36);
  return out.slice(0, 6).map((f, i) => ({ id: `nova-${stamp}-${i}`, ...f, visible: true, source: "nova" }));
}

/**
 * Enriquecimiento con el MCP de Nova Recruiter: busca a la persona por nombre (y ciudad si la da), elige el
 * perfil solo si no hay duda, lo lee y lo traduce a facts con Claude (o con reglas si no hay clave).
 * Siempre borra la búsqueda temporal. Puede tardar minutos: la ruta lo ejecuta en segundo plano.
 */
export function createNovaEnricher({ url, accessToken, model, useClaude }: { url: string; accessToken: () => Promise<string>; model: string; useClaude: boolean }): ProfileEnricher {
  const mcp = createMcpClient({ url, token: accessToken });
  let client: Anthropic | null = null;

  async function toResult(profile: any, known: string[]): Promise<EnrichResult> {
    if (useClaude) {
      const res = await (client ??= new Anthropic()).messages.parse({
        model,
        max_tokens: 4000,
        output_config: { effort: "low", format: zodOutputFormat(Schema) },
        system: NOVA_SYSTEM,
        messages: [{ role: "user", content: `Etiquetas de la sala: ${known.slice(0, 200).join(" · ") || "(ninguna)"}\n\nPerfil (JSON):\n${JSON.stringify(profile).slice(0, 30_000)}` }],
      });
      const out = res.parsed_output;
      if (res.stop_reason !== "refusal" && out) {
        const stamp = Date.now().toString(36);
        const facts: Fact[] = out.facts.slice(0, 6).map((f, i) => ({ id: `nova-${stamp}-${i}`, category: f.category, label: f.label, year: f.year, ...(f.detail && { detail: f.detail }), visible: true, source: "nova" }));
        return { found: true, facts, work: out.work, summary: out.summary, via: "nova+claude" };
      }
    }
    const facts = ruleFacts(profile);
    return { found: true, facts, work: null, summary: facts.length ? `He encontrado tu perfil: te propongo ${facts.length} ${facts.length === 1 ? "cosa" : "cosas"}.` : "He encontrado tu perfil, pero no veo nada personal que proponerte.", via: "nova" };
  }

  return {
    name: "nova",
    enabled: true,
    async enrich({ name, hints }, known) {
      const city = hints?.match(/\b(?:en|de)\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)?)/)?.[1] ?? (hints && !/https?:/.test(hints) ? hints.trim() : undefined);
      const linkedin = hints?.match(/linkedin\.com\/in\/([\w-]+)/i)?.[1]?.toLowerCase();
      const general = { profileNames: [name], ...(city && { locations: [{ value: city }] }) };
      const search = await mcp.call(TOOLS.create, { title: "Coincide · enriquecer perfil (temporal)", searchCriteria: { ...EMPTY, general } });
      const searchId = search?.id;
      if (typeof searchId !== "number") throw new Error("Nova no ha creado la búsqueda");
      try {
        // search_execute espera a que termine, pero puede tardar más que nuestra conexión: si corta, seguimos preguntando.
        let rows = rowsOf(await mcp.call(TOOLS.execute, { searchId, limit: 10 }).catch(() => null));
        for (const t0 = Date.now(); !rows.length && Date.now() - t0 < MAX_WAIT_MS;) {
          await new Promise((r) => setTimeout(r, POLL_MS));
          rows = rowsOf(await mcp.call(TOOLS.results, { searchId, limit: 10 }).catch(() => null));
        }
        // Elegimos solo si no hay duda: por su LinkedIn, o porque es la única con ese nombre (y ciudad).
        const byLinkedin = linkedin && rows.filter((r) => text(r).includes(linkedin));
        const match = byLinkedin && byLinkedin.length === 1 ? byLinkedin[0] : rows.length === 1 ? rows[0] : null;
        if (!match)
          return { found: false, facts: [], work: null, via: "nova",
            summary: rows.length ? `Hay ${rows.length} perfiles con tu nombre. Añade tu ciudad o la URL de tu LinkedIn para saber cuál eres.` : "No he encontrado tu perfil público. Prueba añadiendo tu ciudad o la URL de tu LinkedIn." };
        const id = profileIdOf(match);
        const profile = id ? await mcp.call(TOOLS.profile, { profileId: id }) : match;
        return toResult(profile?.profile ?? profile, known);
      } finally {
        await mcp.call(TOOLS.remove, { searchId }).catch((e) => console.error("No he podido borrar la búsqueda temporal de Nova", e));
      }
    },
  };
}
