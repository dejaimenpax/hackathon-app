import "dotenv/config";
import express from "express";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { claudeActivo, MODELOS, usoGlobal } from "./claude.ts";
import { relacionesEntre } from "./informe.ts";
import {
  actualizarBorrador,
  avanzar,
  cargarDemo,
  cerrar,
  clonarDemo,
  crearSala,
  entregar,
  guardarDemo,
  iniciar,
  mensajeHumano,
  pausar,
  salaPublica,
  suscribir,
} from "./sala.ts";
import { empresaPorId, persona, rolesSugeridos, seed, sugerirCandidatos } from "./seed.ts";

const app = express();
app.use(express.json({ limit: "200kb" }));

app.get("/api/estado", (_req, res) => {
  res.json({ claude: claudeActivo(), modelos: MODELOS, uso: { llamadas: usoGlobal.llamadas, costeUsd: Math.round(usoGlobal.costeUsd * 1000) / 1000 } });
});

app.get("/api/empresas", (_req, res) => {
  res.json(
    seed.empresas.map((e) => ({
      id: e.id,
      nombre: e.nombre,
      descripcion: e.descripcion,
      area: e.area,
      tamano: e.tamano,
      aspirantes: e.cohorte.length,
      relaciones: e.relaciones.length,
      paresPosibles: e.paresPosibles,
    })),
  );
});

app.get("/api/empresas/:id", (req, res) => {
  const e = empresaPorId(req.params.id);
  if (!e) return void res.status(404).json({ error: "Empresa no encontrada" });
  const roles = rolesSugeridos(e);
  const rol = typeof req.query.rol === "string" && req.query.rol ? req.query.rol : roles[0];
  res.json({ empresa: e, personas: e.cohorte.map(persona), roles, rol, sugeridos: sugerirCandidatos(e, rol) });
});

app.get("/api/negocio", (_req, res) => {
  res.json({
    fuente: seed.fuente,
    definicionCohorte: seed.definicionCohorte,
    stats: seed.stats,
    empresas: seed.empresas.map((e) => ({ id: e.id, nombre: e.nombre, descripcion: e.descripcion, aspirantes: e.cohorte.length, relaciones: e.relaciones.length, paresPosibles: e.paresPosibles })),
    demo: (() => {
      const d = salaPublica("demo");
      return d ? { costeUsd: d.uso.costeUsd, llamadas: d.uso.llamadas, mensajes: d.mensajes.length, participantes: d.participantes.length } : null;
    })(),
    citas: ["R151", "R069"].map((id) => {
      const p = persona(id);
      return { id, nombre: p.nombre, rol: p.rol, contratando: p.contratando, herramientaIdeal: p.herramientaIdeal, frustracion: p.frustracion };
    }),
  });
});

app.post("/api/salas", async (req, res) => {
  const { empresaId, rol, agentes, nombreHumano, respaldo } = req.body ?? {};
  const e = empresaPorId(String(empresaId));
  if (!e || !Array.isArray(agentes) || agentes.length === 0)
    return void res.status(400).json({ error: "Elige una empresa y al menos un candidato de su cohorte." });
  const sala = await crearSala({ empresaId: e.id, rol: String(rol || rolesSugeridos(e)[0]).slice(0, 80), agentes: agentes.map(String), nombreHumano: String(nombreHumano ?? ""), respaldo: Boolean(respaldo) });
  res.json(sala);
});

app.get("/api/salas/:id", (req, res) => {
  const s = salaPublica(req.params.id);
  if (!s) return void res.status(404).json({ error: "Esta sala ya no existe (el servidor se reinició). Abre la sesión de ejemplo o crea otra." });
  res.json({ ...s, relacionesAntes: relacionesEntre(s.participantes.map((p) => p.id)).length });
});

app.get("/api/salas/:id/eventos", (req, res) => {
  if (!suscribir(req.params.id, res)) res.status(404).end();
});

app.post("/api/salas/:id/iniciar", (req, res) => {
  iniciar(req.params.id);
  res.json({ ok: true });
});
app.post("/api/salas/:id/pausar", (req, res) => {
  pausar(req.params.id);
  res.json({ ok: true });
});
app.post("/api/salas/:id/avanzar", (req, res) => {
  avanzar(req.params.id);
  res.json({ ok: true });
});
app.post("/api/salas/:id/mensajes", (req, res) => {
  const texto = String(req.body?.texto ?? "").trim();
  if (!texto) return void res.status(400).json({ error: "Mensaje vacío" });
  const m = mensajeHumano(req.params.id, texto);
  if (!m) return void res.status(409).json({ error: "La sala no admite mensajes ahora." });
  res.json(m);
});
app.put("/api/salas/:id/borrador", (req, res) => {
  actualizarBorrador(req.params.id, String(req.body?.texto ?? ""));
  res.json({ ok: true });
});
app.post("/api/salas/:id/entregar", (req, res) => {
  entregar(req.params.id);
  res.json({ ok: true });
});
app.post("/api/salas/:id/cerrar", async (req, res) => {
  void cerrar(req.params.id);
  res.json({ ok: true });
});
app.post("/api/salas/:id/guardar-demo", (req, res) => {
  res.json({ ok: guardarDemo(req.params.id) });
});
app.post("/api/demo/clonar", (req, res) => {
  const s = clonarDemo(Number(req.query.minuto ?? 120));
  if (!s) return void res.status(404).json({ error: "No hay sesión de ejemplo guardada." });
  res.json(s);
});

// En producción (npm run build && npm start) sirve también la web compilada.
const dist = fileURLToPath(new URL("../dist", import.meta.url));
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(`${dist}/index.html`));
}

cargarDemo();
const PORT = Number(process.env.PORT || 8788);
app.listen(PORT, () => {
  console.log(`Día Uno API en http://localhost:${PORT} · Claude ${claudeActivo() ? "activo" : "desactivado (modo respaldo)"} · sala=${MODELOS.sala}`);
});
