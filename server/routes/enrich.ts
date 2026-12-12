import { randomUUID } from "node:crypto";
import { Router } from "express";
import type { ProfileEnricher } from "../enrich/index.ts";
import { publicView } from "../privacy.ts";
import type { Store } from "../store/types.ts";

const TTL = 30 * 60_000;

/**
 * Datos profesionales encontrados y aún sin guardar. No viajan al cliente (invariante 2): el cliente
 * recibe un `enrichId` y lo manda al guardar su perfil; entonces se adjuntan como `work`. Caducan solos.
 */
export function createPendingWork() {
  const items = new Map<string, { work: Record<string, string>; until: number }>();
  return {
    put(work: Record<string, string>) {
      const now = Date.now();
      for (const [k, v] of items) if (v.until < now) items.delete(k);
      const id = randomUUID();
      items.set(id, { work, until: now + TTL });
      return id;
    },
    take(id: unknown) {
      if (typeof id !== "string") return null;
      const it = items.get(id);
      items.delete(id);
      return it && it.until >= Date.now() ? it.work : null;
    },
  };
}
export type PendingWork = ReturnType<typeof createPendingWork>;

type Job =
  | { status: "buscando"; until: number }
  | { status: "listo"; until: number; result: { found: boolean; facts: unknown[]; summary: string; via: string; enrichId: string | null } }
  | { status: "error"; until: number; error: string };

/**
 * Completar el perfil con el perfil público (Nova Recruiter), con permiso. Buscar en Nova tarda de segundos a
 * un par de minutos, así que va en segundo plano: POST arranca la búsqueda y GET dice cómo va.
 */
export function enrichRouter({ store, enricher, pending }: { store: Store; enricher: ProfileEnricher; pending: PendingWork }) {
  const r = Router();
  const jobs = new Map<string, Job>();
  const sweep = () => { const now = Date.now(); for (const [k, j] of jobs) if (j.until < now) jobs.delete(k); };

  r.post("/events/:code/enrich", async (req, res) => {
    if (!enricher.enabled) return res.status(503).json({ error: "La búsqueda de perfil público no está disponible" });
    const { name, hints, consent } = (req.body ?? {}) as { name?: string; hints?: string; consent?: boolean };
    if (consent !== true) return res.status(400).json({ error: "Necesitamos tu permiso para buscar tu perfil público" });
    if (typeof name !== "string" || name.trim().length < 3) return res.status(400).json({ error: "Falta tu nombre completo" });
    const ev = await store.getEvent(req.params.code);
    if (!ev) return res.status(404).json({ error: "Evento no encontrado" });
    const known = [...new Set((await store.listAttendees(ev.code)).map(publicView).flatMap((a) => a.facts.map((f) => f.label)))];

    sweep();
    const jobId = randomUUID();
    jobs.set(jobId, { status: "buscando", until: Date.now() + TTL });
    enricher.enrich({ name: name.trim(), hints: typeof hints === "string" ? hints.slice(0, 300) : undefined }, known)
      .then((out) => jobs.set(jobId, { status: "listo", until: Date.now() + TTL, result: { found: out.found, facts: out.facts, summary: out.summary, via: out.via, enrichId: out.work ? pending.put(out.work) : null } }))
      .catch((e) => { console.error(e); jobs.set(jobId, { status: "error", until: Date.now() + TTL, error: "No he podido consultar tu perfil público ahora mismo" }); });
    res.status(202).json({ jobId, status: "buscando" });
  });

  r.get("/events/:code/enrich/:jobId", (req, res) => {
    const job = jobs.get(req.params.jobId);
    if (!job) return res.status(404).json({ error: "Esta búsqueda ya no existe" });
    if (job.status === "listo") jobs.delete(req.params.jobId); // el enrichId se entrega una sola vez
    const { until: _u, ...out } = job;
    res.json(out);
  });
  return r;
}
