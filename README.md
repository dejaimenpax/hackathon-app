# Coincide

Web app estilo iOS para eventos profesionales. Cada asistente hace un onboarding con facts personales (dónde ha vivido, de dónde es, eventos a los que fue y en qué año, aficiones, viajes, Erasmus…). En la pantalla del evento ve a los demás asistentes con **foto y nombre** (para encontrarlos en la sala) y **lo que tiene en común con cada uno**. Nunca se muestra el puesto ni la empresa.

Modelo de negocio: B2B, el organizador paga por tenerlo en su evento.

## Arrancar

```bash
npm install
cp .env.example .env   # opcional: pon ANTHROPIC_API_KEY para usar Claude
npm run dev
```

- Web: http://localhost:5173 (también en la IP de tu red, para abrirla desde el móvil)
- API: http://localhost:8787

Sin clave de Claude todo funciona con reglas simples. Con clave, Claude (`claude-opus-5-5`) saca los facts del texto libre del onboarding y propone una frase para romper el hielo.

## Qué hay

La arquitectura por módulos y las reglas para trabajar en el repo están en [AGENTS.md](AGENTS.md).

- `src/features/onboarding/Onboarding.tsx`: onboarding de 7 pasos (nombre + foto, sitios, eventos con año, aficiones y viajes, texto libre con Claude, revisión con interruptor por fact).
- `src/features/event/EventScreen.tsx`: lista de asistentes ordenada por coincidencias, ficha de cada persona y sugerencia para saludar.
- `shared/matching/`: el matching (lo usan cliente y servidor). Mismo evento y mismo año pesa más ("Los dos estuvisteis en el Mutua Madrid Open 2022"); también cruza origen, sitios vividos y viajes.
- `src/features/hosts/`: maquetas de Luma, Eventbrite y Meetup, onboarding por chat y panel del organizador (ver más abajo).
- `server/`: API Express. Persistencia detrás de `server/store/` (hoy `server/data/db.json`, que se crea a partir de `seed.json`) e IA detrás de `server/ai/` (Claude o reglas). `POST /api/reset-demo` lo devuelve al estado inicial.
- `scripts/build_seed.py`: genera 36 asistentes de demo a partir del kit de Nova (`npm run seed`).

## Datos de demo

37 personas del kit de Nova. Sus facts de origen, sitios donde vivieron y algunas aficiones están sacados de su trayectoria, cambios recientes, respuestas e historial (`scripts/nova_facts.py`, marcados como `dataset`). El kit no trae eventos concretos, así que **los eventos y parte de las aficiones son sintéticos** (`sintetico`). Las fotos son de randomuser.me.

La demo entra directamente con el perfil del presentador (`DEMO_ME` en `scripts/nova_facts.py`). Tras cambiar los datos, `npm run seed` y sube `seedVersion` en `build_seed.py` para que el servidor recargue.

## Coincide headless: Luma, Eventbrite y Meetup

Un motor y varias plataformas. Cada una tiene tres vistas: `#/luma`, `#/luma/onboarding` y `#/luma/organizador` (igual con `eventbrite` y `meetup`).

- **API:** `GET /api/events/:code/matches/:id` devuelve las coincidencias listas para pintar. Es de demo: no pide autenticación.
- **Plataformas:** `src/features/hosts/`. Cada página de evento pinta esa respuesta con su diseño. Para añadir otra: una entrada en `hosts.ts` y su página en `EVENT_PAGE` (`src/features/hosts/index.ts`); el router la reconoce solo.
- **Tema:** Coincide embebido (`?embed=luma`) toma color, letra y esquinas de la plataforma con los bloques `[data-host]` de `src/styles/global.css`. El color propio de Coincide es `--brand`.

Son maquetas: no están conectadas a ninguna plataforma. La activación del organizador está simulada y se guarda en `localStorage`.

### Onboarding por chat (`#/<plataforma>/onboarding`)

Permiso para compartir datos, charla con Claude (texto o voz) y resumen que la persona revisa antes de guardar. En cada turno, `POST /api/events/:code/onboard` devuelve la respuesta, el perfil completo actualizado, los fun facts y `done` cuando Claude decide terminar (máximo 8 respuestas).

- La voz la transcribe el navegador (Chrome o Safari, en localhost o https). Claude recibe solo el texto.
- Guardar sustituye el perfil de demo. Para recuperarlo: enlace "restaurar el perfil de demo" al final de la pantalla de permiso.
- El nombre viene del perfil de demo; no se lee nada real de las plataformas ni de LinkedIn.
