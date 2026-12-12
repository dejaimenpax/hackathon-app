// Cierre de la sesión: informe para la empresa (puntuación por dimensión con evidencias citadas del
// canal y comprobadas contra el registro) e informe de cohorte para cada candidato.
import { z } from "zod";
import type { Conexion, Evidencia, Informe, InformeCandidato, InformeCohorte, Mensaje, SalaPublica } from "../src/lib/types.ts";
import { estructurado, MODELOS, type Uso } from "./claude.ts";
import { DIMENSIONES } from "./respaldo.ts";
import { empresaPorId, familia, norm, persona, seed } from "./seed.ts";

const hora = (min: number) => {
  const t = 9 * 60 + Math.floor(min);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

// ---------- Señales objetivas (sin modelo) ----------
function senales(s: SalaPublica, pid: string): InformeCandidato["senales"] {
  const mios = s.mensajes.filter((m) => m.autor.id === pid);
  const eventos = s.escenario.eventos.filter((e) => s.eventosLanzados.includes(e.id) && e.tipo !== "cierre");
  const reacciones: number[] = [];
  eventos.forEach((e, i) => {
    const fin = eventos[i + 1]?.minuto ?? 999;
    const r = mios.find((m) => m.minuto >= e.minuto && m.minuto < fin);
    if (r) reacciones.push(r.minuto - e.minuto);
  });
  const otros = s.participantes.filter((p) => p.id !== pid).map((p) => norm(p.nombre.split(" ")[0]));
  const npcs = s.escenario.npcs.map((n) => norm(n.nombre.split(" ")[0]));
  return {
    mensajes: mios.length,
    reaccionMediaMin: reacciones.length ? Math.round((reacciones.reduce((a, b) => a + b, 0) / reacciones.length) * 10) / 10 : null,
    eventosRespondidos: reacciones.length,
    eventosTotales: eventos.length,
    menciones: mios.filter((m) => [...otros, ...npcs].some((n) => new RegExp(`\\b${n}\\b`).test(norm(m.texto)))).length,
  };
}

// ---------- Datos en común entre dos personas reales del dataset ----------
const AYUDA_A_OBJETIVO: Record<string, string[]> = {
  "Preparar entrevistas": ["Preparar entrevistas con alguien de dentro", "Cambiar de trabajo"],
  "Mentoría en mi campo": ["Encontrar mentor/a", "Aprender de gente de mi sector"],
  "Presentar a gente de mi red": ["Cambiar de trabajo", "Cambiar de sector", "Conseguir clientes"],
  "Revisar CV, portfolio o perfil": ["Cambiar de trabajo", "Cambiar de sector"],
};

export function enComun(aId: string, bId: string, empresaId: string): string[] {
  const out: string[] = [];
  const emp = empresaPorId(empresaId);
  const a = persona(aId);
  const b = persona(bId);
  if (!b) return emp ? [`Los dos queréis entrar en ${emp.nombre}`] : [];
  if (!a) {
    out.push(`Los dos queréis entrar en ${emp?.nombre}`);
    return out;
  }
  const compartidas = a.empresasObjetivo.filter((e) => b.empresasObjetivo.includes(e)).map((e) => empresaPorId(e)?.nombre ?? e);
  if (compartidas.length) out.push(`Empresas objetivo en común: ${compartidas.slice(0, 3).join(", ")}`);
  if (a.ciudad === b.ciudad) out.push(`Los dos vivís en ${a.ciudad}`);
  for (const ayuda of b.puedeAyudar) {
    const obj = (AYUDA_A_OBJETIVO[ayuda] ?? []).find((o) => a.objetivos.includes(o));
    if (obj) {
      out.push(`${b.nombre} ofrece «${ayuda}» y tú buscas «${obj}»`);
      break;
    }
  }
  for (const ayuda of a.puedeAyudar) {
    const obj = (AYUDA_A_OBJETIVO[ayuda] ?? []).find((o) => b.objetivos.includes(o));
    if (obj) {
      out.push(`Tú ofreces «${ayuda}» y ${b.nombre} busca «${obj}»`);
      break;
    }
  }
  const fa = familia(a.rol);
  const fb = familia(b.rol);
  if (fa.length && fb.length && !fa.some((f) => fb.includes(f))) out.push(`Perfiles complementarios: ${a.rol} y ${b.rol}`);
  else if (a.sector === b.sector) out.push(`Mismo sector: ${a.sector}`);
  return out.slice(0, 4);
}

export function relacionesEntre(ids: string[]) {
  const set = new Set(ids);
  const emp = seed.empresas.flatMap((e) => e.relaciones);
  const vistos = new Set<string>();
  return emp.filter((r) => {
    const k = [r.a, r.b].sort().join("-");
    if (vistos.has(k) || !set.has(r.a) || !set.has(r.b)) return false;
    vistos.add(k);
    return true;
  });
}

// ---------- Verificación de citas ----------
function verificar(cita: string, mensajes: Mensaje[], pid: string): Evidencia["minuto"] | undefined {
  const c = norm(cita).replace(/[«»"“”.…]/g, "").replace(/\s+/g, " ").trim();
  if (c.length < 8) return undefined;
  const m = mensajes.find((x) => x.autor.id === pid && norm(x.texto).replace(/[«»"“”.…]/g, "").replace(/\s+/g, " ").includes(c));
  return m ? m.minuto : undefined;
}

// ---------- Claude ----------
const EmpresaSchema = z.object({
  resumen: z.string(),
  candidatos: z.array(
    z.object({
      id: z.string(),
      puntuaciones: z.array(
        z.object({
          dimension: z.enum(["impulso", "liderazgo", "resolucion", "adaptabilidad", "comunicacion", "colaboracion"]),
          nota: z.number().int(),
          evidencias: z.array(z.object({ cita: z.string(), comentario: z.string() })),
        }),
      ),
      fortalezas: z.array(z.string()),
      riesgos: z.array(z.string()),
      recomendacion: z.enum(["avanzar", "dudas", "no_avanzar"]),
      justificacion: z.string(),
    }),
  ),
});

const CohorteSchema = z.object({
  personas: z.array(
    z.object({
      id: z.string(),
      comoTrabajaste: z.string(),
      conexiones: z.array(z.object({ conId: z.string(), porQue: z.string(), borradorMensaje: z.string() })),
    }),
  ),
});

const SYSTEM_EVAL = `Eres evaluador/a senior de selección. Evalúas a candidatos que han hecho juntos una simulación de "primer día de trabajo" en un canal de chat. Solo cuenta lo que hicieron y escribieron en el canal: el perfil es contexto, no evidencia.

Dimensiones (nota entera de 1 a 5; 3 = lo esperable en alguien competente):
${DIMENSIONES.map((d) => `- ${d.id} (${d.nombre}): ${d.queObservar}`).join("\n")}

Reglas:
- Para cada candidato, las 6 dimensiones. Para cada una, 1 o 2 evidencias: "cita" es un fragmento LITERAL (copiado carácter a carácter, de 6 a 25 palabras) de un mensaje de ESE candidato; "comentario" explica en una frase qué demuestra. Si no hay evidencia, deja evidencias vacía y pon nota 2 como mucho.
- Quien escribió poco no puede sacar notas altas. Sé exigente y concreto; nada de frases genéricas.
- fortalezas y riesgos: 2 cada uno, en una frase corta.
- recomendacion: avanzar, dudas o no_avanzar; justificacion en 2 frases como mucho.
- resumen: 2 o 3 frases sobre cómo funcionó el equipo y quién destacó.
- Escribe en español de España.`;

const SYSTEM_COHORTE = `Ayudas a candidatos que acaban de trabajar juntos en una simulación de "primer día" a seguir en contacto aunque no les contraten. Para cada persona propones con quién del grupo merece la pena mantener el contacto y por qué.

Reglas:
- Para cada persona, 2 conexiones (las mejores del grupo, nunca ella misma).
- porQue: 1 o 2 frases que combinen un momento concreto de la sesión (cómo trabajó la otra persona) con los datos en común que te doy. No inventes datos personales que no estén en la lista.
- borradorMensaje: mensaje de LinkedIn o similar de la persona a su conexión, tuteando, como mucho 55 palabras, que mencione algo concreto de la sesión y proponga algo pequeño (un café, una llamada de 15 minutos, revisar algo). Sin frases de plantilla, sin emojis.
- comoTrabajaste: 1 o 2 frases a la persona, en segunda persona, sobre cómo trabajó (útil y honesto).
- Escribe en español de España.`;

function transcriptNumerado(s: SalaPublica) {
  return s.mensajes
    .filter((m) => m.autor.tipo !== "sistema")
    .map((m) => `[${hora(m.minuto)}] ${m.autor.nombre}${m.autor.tipo === "npc" ? " (empresa)" : ` (id ${m.autor.id})`}: ${m.texto}`)
    .join("\n");
}

function contexto(s: SalaPublica) {
  const e = s.escenario;
  return `Empresa: ${s.empresa.nombre} (${s.empresa.descripcion}). Rol evaluado: ${s.rol}.
Encargo: «${e.entregable.titulo}». ${e.entregable.descripcion} Requisitos: ${e.entregable.requisitos.join("; ")}.
Eventos del guion: ${e.eventos.map((x) => `${hora(x.minuto)} ${x.titulo}`).join("; ")}.
${s.entregadoMin != null ? `Entregado a las ${hora(s.entregadoMin)}.` : "No se llegó a entregar formalmente."}
Borrador final del entregable:
${s.borrador.trim() || "(vacío)"}`;
}

export async function generarInforme(s: SalaPublica, respaldo: boolean): Promise<{ informe: Informe; uso: (Uso | null)[] }> {
  const cands = s.participantes;
  const sen = Object.fromEntries(cands.map((p) => [p.id, senales(s, p.id)]));
  const agentesIds = cands.filter((p) => p.tipo === "agente").map((p) => p.id);
  const relacionesAntes = relacionesEntre(agentesIds).length;

  const perfiles = cands
    .map((p) => {
      const per = persona(p.id);
      const x = sen[p.id];
      return `- id ${p.id}: ${p.nombre}. ${per ? `${per.rol}, ${per.anos} años.` : "Candidato/a en directo."} Señales: ${x.mensajes} mensajes, respondió a ${x.eventosRespondidos} de ${x.eventosTotales} eventos.`;
    })
    .join("\n");

  const comunes = cands
    .flatMap((a) =>
      cands
        .filter((b) => b.id !== a.id)
        .map((b) => `- ${a.id} con ${b.id}: ${enComun(a.id, b.id, s.empresa.id).join(" | ") || "nada destacable en los datos"}`),
    )
    .join("\n");

  const [rEmp, rCoh] = respaldo
    ? [null, null]
    : await Promise.all([
        estructurado({
          etiqueta: "informe empresa",
          modelo: MODELOS.informe,
          schema: EmpresaSchema,
          maxTokens: 12000,
          effort: "low",
          system: [{ type: "text", text: SYSTEM_EVAL }],
          usuario: `${contexto(s)}\n\nCandidatos:\n${perfiles}\n\nCanal completo:\n${transcriptNumerado(s)}`,
        }),
        estructurado({
          etiqueta: "cohortes",
          modelo: MODELOS.escenario,
          schema: CohorteSchema,
          maxTokens: 6000,
          effort: "low",
          system: [{ type: "text", text: SYSTEM_COHORTE }],
          usuario: `${contexto(s)}\n\nPersonas (ids):\n${perfiles}\n\nDatos en común (del dataset; "tú" es la primera persona del par):\n${comunes}\n\nCanal completo:\n${transcriptNumerado(s)}`,
        }),
      ]);

  // --- Informe empresa ---
  let candidatos: InformeCandidato[];
  let resumen: string;
  if (rEmp) {
    resumen = rEmp.datos.resumen;
    candidatos = cands.map((p) => {
      const c = rEmp.datos.candidatos.find((x) => x.id === p.id);
      if (!c) return candidatoRespaldo(s, p.id, sen[p.id]);
      return {
        id: p.id,
        nombre: p.nombre,
        puntuaciones: DIMENSIONES.map((d) => {
          const pu = c.puntuaciones.find((x) => x.dimension === d.id);
          const evidencias = (pu?.evidencias ?? []).slice(0, 2).map((ev) => {
            const min = verificar(ev.cita, s.mensajes, p.id);
            return { cita: ev.cita, comentario: ev.comentario, minuto: min ?? null, verificada: min !== undefined };
          });
          return { dimension: d.id, nota: Math.max(1, Math.min(5, pu?.nota ?? 1)), evidencias };
        }),
        fortalezas: c.fortalezas.slice(0, 3),
        riesgos: c.riesgos.slice(0, 3),
        recomendacion: c.recomendacion,
        justificacion: c.justificacion,
        senales: sen[p.id],
      };
    });
  } else {
    candidatos = cands.map((p) => candidatoRespaldo(s, p.id, sen[p.id]));
    const mejor = [...candidatos].sort((a, b) => media(b) - media(a))[0];
    resumen = `Informe calculado con reglas (sin modelo): cuenta compromisos, propuestas y reacciones a los eventos en el canal. Quien más señales dio fue ${mejor.nombre.replace(/\.$/, "")}.`;
  }

  // --- Cohortes ---
  let cohortes: InformeCohorte[];
  if (rCoh) {
    cohortes = cands.map((p) => {
      const c = rCoh.datos.personas.find((x) => x.id === p.id);
      if (!c) return cohorteRespaldo(s, p.id, candidatos);
      return {
        id: p.id,
        nombre: p.nombre,
        comoTrabajaste: c.comoTrabajaste,
        conexiones: c.conexiones
          .filter((x) => x.conId !== p.id && cands.some((o) => o.id === x.conId))
          .slice(0, 3)
          .map((x) => ({
            conId: x.conId,
            nombre: cands.find((o) => o.id === x.conId)!.nombre,
            porQue: x.porQue,
            enComun: enComun(p.id, x.conId, s.empresa.id),
            borradorMensaje: x.borradorMensaje,
          })),
      };
    });
  } else cohortes = cands.map((p) => cohorteRespaldo(s, p.id, candidatos));

  return {
    informe: {
      generadoPor: rEmp ? "claude" : "respaldo",
      modelo: rEmp ? MODELOS.informe : null,
      cohorteFuente: rCoh ? "claude" : "respaldo",
      resumen,
      candidatos,
      cohortes,
      relacionesAntes,
      creadoEn: new Date().toISOString(),
    },
    uso: respaldo ? [] : [rEmp?.uso ?? null, rCoh?.uso ?? null],
  };
}

const media = (c: InformeCandidato) => c.puntuaciones.reduce((a, b) => a + b.nota, 0) / c.puntuaciones.length;

// ---------- Respaldo por reglas ----------
const CLAVES: Record<string, RegExp> = {
  impulso: /me (lo )?(encargo|quedo)|lo cojo|yo (puedo|me|arranco|lo)|propongo|arranco|voy (a|cerrando)|te paso/i,
  liderazgo: /repart|organiz|prioric|decid|primero|quién|quien hace|propongo que|hagamos|vamos a/i,
  resolucion: /causa|soluci|plan|porque|dato|estimaci|rango|riesgo|cifra|diagn/i,
  adaptabilidad: /cambio|reorden|en vez de|ahora|ajust|adapt|prioric/i,
  comunicacion: /tono|mensaje|contest|explic|claro|resumen|se entiende/i,
  colaboracion: /gracias|de acuerdo|sumo|ayud|reviso|complement|buena idea|bien visto|os parece/i,
};

function candidatoRespaldo(s: SalaPublica, pid: string, sen: InformeCandidato["senales"]): InformeCandidato {
  const p = s.participantes.find((x) => x.id === pid)!;
  const mios = s.mensajes.filter((m) => m.autor.id === pid);
  const puntuaciones = DIMENSIONES.map((d) => {
    const hits = mios.filter((m) => CLAVES[d.id].test(m.texto));
    const nota = Math.max(1, Math.min(5, 1 + hits.length + (sen.mensajes >= 5 ? 1 : 0)));
    return {
      dimension: d.id,
      nota: mios.length === 0 ? 1 : nota,
      evidencias: hits.slice(0, 2).map((m) => ({
        cita: m.texto.length > 160 ? m.texto.slice(0, 157) + "…" : m.texto,
        minuto: m.minuto,
        verificada: true,
        comentario: `Mensaje de las ${hora(m.minuto)} que encaja con «${d.nombre.toLowerCase()}».`,
      })),
    };
  });
  const c: InformeCandidato = {
    id: pid,
    nombre: p.nombre,
    puntuaciones,
    fortalezas: [],
    riesgos: [],
    recomendacion: "dudas",
    justificacion: "",
    senales: sen,
  };
  const m = media(c);
  const orden = [...puntuaciones].sort((a, b) => b.nota - a.nota);
  const nombre = (id: string) => DIMENSIONES.find((d) => d.id === id)!.nombre.toLowerCase();
  c.fortalezas = orden.slice(0, 2).map((x) => `Señales de ${nombre(x.dimension)} en el canal`);
  c.riesgos = orden.slice(-2).map((x) => `Pocas señales de ${nombre(x.dimension)}`);
  c.recomendacion = m >= 3 ? "avanzar" : m >= 2 ? "dudas" : "no_avanzar";
  c.justificacion = `${sen.mensajes} ${sen.mensajes === 1 ? "mensaje" : "mensajes"} y respuesta a ${sen.eventosRespondidos} de ${sen.eventosTotales} eventos. Nota media ${m.toFixed(1)} sobre 5 calculada por reglas.`;
  return c;
}

function cohorteRespaldo(s: SalaPublica, pid: string, candidatos: InformeCandidato[]): InformeCohorte {
  const p = s.participantes.find((x) => x.id === pid)!;
  const otros = s.participantes.filter((x) => x.id !== pid);
  const conexiones: Conexion[] = otros
    .map((o) => ({ o, comun: enComun(pid, o.id, s.empresa.id), c: candidatos.find((x) => x.id === o.id) }))
    .sort((a, b) => b.comun.length - a.comun.length || (b.c ? media(b.c) : 0) - (a.c ? media(a.c) : 0))
    .slice(0, 2)
    .map(({ o, comun, c }) => {
      const mejor = c ? [...c.puntuaciones].sort((a, b) => b.nota - a.nota)[0] : null;
      const ev = mejor?.evidencias[0];
      const pila = o.nombre.split(" ")[0];
      return {
        conId: o.id,
        nombre: o.nombre,
        porQue: `${ev ? `En la sesión destacó en ${DIMENSIONES.find((d) => d.id === mejor!.dimension)!.nombre.toLowerCase()} («${ev.cita.slice(0, 80)}»). ` : ""}${comun[0] ?? `Los dos queréis entrar en ${s.empresa.nombre}.`}`,
        enComun: comun,
        borradorMensaje: `Hola, ${pila}. Coincidimos en el primer día de ${s.empresa.nombre} con el encargo de «${s.escenario.entregable.titulo}». Me gustó cómo trabajaste. ¿Te apetece una llamada de 15 minutos para contarnos cómo llevamos el proceso?`,
      };
    });
  const sen = candidatos.find((c) => c.id === pid)?.senales;
  return {
    id: pid,
    nombre: p.nombre,
    comoTrabajaste: sen ? `Escribiste ${sen.mensajes} ${sen.mensajes === 1 ? "mensaje" : "mensajes"} y reaccionaste a ${sen.eventosRespondidos} de ${sen.eventosTotales} eventos del día.` : "",
    conexiones,
  };
}
