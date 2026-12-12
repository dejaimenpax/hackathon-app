import { z } from "zod";
import type { Empresa, Escenario, Persona } from "../src/lib/types.ts";
import { estructurado, MODELOS, type Uso } from "./claude.ts";
import { DIMENSIONES, escenarioRespaldo } from "./respaldo.ts";

const EscenarioSchema = z.object({
  cultura: z.object({ resumen: z.string(), valores: z.array(z.string()) }),
  proyecto: z.object({ nombre: z.string(), contexto: z.string() }),
  cliente: z.object({ nombre: z.string(), empresa: z.string(), cargo: z.string(), situacion: z.string() }),
  entregable: z.object({ titulo: z.string(), descripcion: z.string(), requisitos: z.array(z.string()) }),
  responsable: z.object({ nombre: z.string(), cargo: z.string(), estilo: z.string() }),
  estiloCliente: z.string(),
  eventos: z.array(
    z.object({
      minuto: z.number().int(),
      de: z.enum(["pepa", "cliente"]),
      tipo: z.enum(["inicio", "peticion", "cliente", "cambio", "recordatorio", "cierre"]),
      titulo: z.string(),
      texto: z.string(),
      requisitoNuevo: z.string().nullable(),
    }),
  ),
});

const SYSTEM = `Diseñas simulaciones de "primer día de trabajo" para procesos de selección. Un grupo de candidatos entra a un canal de chat del equipo y durante 3 horas simuladas resuelve un encargo real con interrupciones. La empresa usará lo que pase en el canal para evaluarlos.

Escribe en español de España, con frases naturales de chat de empresa. Reglas:
- La empresa y su descripción son reales dentro del juego, pero NO tienes datos de su cultura ni de sus proyectos: invéntalos de forma verosímil y coherente con la descripción (se mostrarán marcados como generados).
- El cliente es otra empresa ficticia (inventa un nombre que no sea de una marca real).
- El encargo debe poder resolverse por escrito en un chat en 3 horas, sin herramientas externas, y tener sentido para el rol evaluado y para perfiles variados.
- La responsable del equipo se llama Pepa (inventa el apellido). Es quien escribe la mayoría de eventos (de: "pepa"). El cliente escribe con de: "cliente".
- Entre 7 y 8 eventos, en minutos de 0 a 175 y en orden: 0 inicio (Pepa da la bienvenida y explica el encargo), una petición de ayuda de Pepa que distraiga del encargo, el cliente escribiendo enfadado, un cambio de requisitos (con requisitoNuevo rellenado en una frase), Pepa pidiendo que decidan quién presenta, un recordatorio de que quedan 30 minutos y el cierre. Puedes añadir uno más que encaje con la cultura.
- Cada texto de evento tiene como mucho 55 palabras. titulo: 2 a 5 palabras.
- Tres requisitos de entregable, concretos y comprobables.
- 3 valores de cultura, cortos.`;

export async function crearEscenario(empresa: Empresa, rol: string, candidatos: Persona[]): Promise<{ escenario: Escenario; uso: Uso | null }> {
  const perfiles = candidatos.map((p) => `- ${p.rol} (${p.seniority}, ${p.anos} años, ${p.sector})`).join("\n");
  const r = await estructurado({
    etiqueta: "escenario",
    modelo: MODELOS.escenario,
    schema: EscenarioSchema,
    maxTokens: 6000,
    system: [{ type: "text", text: SYSTEM }],
    usuario: `Empresa: ${empresa.nombre}. ${empresa.descripcion}. Tamaño: ${empresa.tamano}. Área: ${empresa.area}. Sede: ${empresa.ciudad}.
Rol que se evalúa: ${rol}.
Perfiles de los candidatos de la sala (para que el encargo les dé juego a todos):
${perfiles}
- Una persona más que juega en directo con el rol evaluado.`,
  });
  if (!r) return { escenario: escenarioRespaldo(empresa, rol), uso: null };
  const d = r.datos;
  const eventos = d.eventos
    .map((e) => ({ ...e, minuto: Math.max(0, Math.min(176, e.minuto)) }))
    .sort((a, b) => a.minuto - b.minuto)
    .slice(0, 9)
    .map((e, i) => ({ ...e, id: `ev${i}_${e.minuto}`, requisitoNuevo: e.tipo === "cambio" ? e.requisitoNuevo : null }));
  if (eventos[0]) eventos[0].minuto = 0;
  const escenario: Escenario = {
    generadoPor: "claude",
    empresaId: empresa.id,
    rol,
    cultura: { resumen: d.cultura.resumen, valores: d.cultura.valores.slice(0, 4) },
    proyecto: d.proyecto,
    cliente: d.cliente,
    entregable: { ...d.entregable, requisitos: d.entregable.requisitos.slice(0, 4) },
    plazoMin: 180,
    npcs: [
      { id: "pepa", nombre: d.responsable.nombre, cargo: d.responsable.cargo, estilo: d.responsable.estilo },
      { id: "cliente", nombre: d.cliente.nombre, cargo: `${d.cliente.cargo}, ${d.cliente.empresa}`, estilo: d.estiloCliente },
    ],
    eventos,
    dimensiones: DIMENSIONES,
  };
  return { escenario, uso: r.uso };
}
