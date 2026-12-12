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
- `server/`: API Express. Persistencia detrás de `server/store/` (hoy `server/data/db.json`, que se crea a partir de `seed.json`) e IA detrás de `server/ai/` (Claude o reglas). `POST /api/reset-demo` lo devuelve al estado inicial.
- `scripts/build_seed.py`: genera 36 asistentes de demo a partir del kit de Nova (`npm run seed`).

## Datos de demo

37 personas del kit de Nova. Sus facts de origen, sitios donde vivieron y algunas aficiones están sacados de su trayectoria, cambios recientes, respuestas e historial (`scripts/nova_facts.py`, marcados como `dataset`). El kit no trae eventos concretos, así que **los eventos y parte de las aficiones son sintéticos** (`sintetico`). Las fotos son de randomuser.me.

La demo entra directamente con el perfil del presentador (`DEMO_ME` en `scripts/nova_facts.py`). Tras cambiar los datos, `npm run seed` y sube `seedVersion` en `build_seed.py` para que el servidor recargue.

## Maqueta de Luma

- `#/luma`: recreación de la página del evento con el bloque de Coincide dentro. Al pulsarlo se abre Coincide en un panel (iframe).
- `#/luma/organizador`: pantalla donde el organizador lo activa, elige dónde aparece y ve datos agregados de la sala.

Es una maqueta: no está conectada a Luma. La activación y el correo están simulados; los datos de la sala salen de la demo. El estado del plug-in se guarda en `localStorage`.
