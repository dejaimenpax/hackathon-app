# AGENTS.md: Coincide

Guía para agentes (y personas) que trabajan en este repo. Léela antes de tocar código.

## Qué es

Coincide es una web app para eventos presenciales. Cada asistente cuenta cosas personales ("facts": dónde ha vivido, eventos a los que fue y en qué año, aficiones, viajes…) y ve a los demás asistentes, con **foto y nombre**, ordenados por lo que tienen en común. Se presenta como un plug-in de Luma vendido al organizador (B2B). La integración con Luma es una maqueta.

Stack: React 19 + Vite 8 (cliente), Express 5 ejecutado con `tsx` (servidor), TypeScript 7 en modo `strict`, Zod 4, `@anthropic-ai/sdk`. La persistencia es un archivo JSON. Los datos de demo se generan con Python 3 (solo librería estándar).

## Comandos

```bash
npm install
npm run dev        # API en :8787 (tsx watch) + web en :5173 (Vite, con proxy de /api)
npm run typecheck  # tsc -p . sobre src/, server/ y shared/
npm run build      # vite build -> dist/
npm run seed       # regenera server/data/seed.json desde kit_hackathon_networking/
```

- No hay tests ni linter. **La verificación mínima es `npm run typecheck` y `npm run build`**, y además levantar la API y probar los endpoints afectados (ver "Antes de terminar").
- Windows: `npm start` no funciona tal cual, porque `NODE_ENV=production` en línea es sintaxis de sh. Usa `$env:NODE_ENV="production"; npx tsx server/index.ts` después de `npm run build`. Si `python3` no existe, ejecuta `python scripts/build_seed.py kit_hackathon_networking`.
- Restablecer los datos de demo: `POST /api/reset-demo`.
- Variables (`.env`, ver `.env.example`): `ANTHROPIC_API_KEY` (opcional; sin ella todo funciona en modo reglas), `CLAUDE_MODEL`, `PORT`. Solo `server/config.ts` lee `process.env`. Nunca imprimas ni subas `.env`.

## Arquitectura

Tres capas. Cada pieza está detrás de una interfaz pequeña para poder sustituirla sin tocar el resto.

```
shared/                      Código isomórfico (lo usan cliente y servidor). Puro: sin React, sin Node, sin E/S.
  domain.ts                  Tipos del dominio: Fact, Attendee, EventInfo, Category, CATEGORIES
  text.ts                    fold (minúsculas sin tildes), slugify, firstName
  matching/                  Motor de coincidencias. API pública en index.ts
    aliases.ts               Sinónimos canónicos ("mwc" -> "mobile world congress")
    normalize.ts             Clave canónica de un label
    match.ts                 matchFacts: qué comparten dos personas, con puntuación y texto
    rank.ts                  rankAttendees: ordena la sala

server/
  index.ts                   Composición: config + store + IA -> createApp -> listen. Único sitio con efectos al arrancar
  config.ts                  Única lectura de process.env
  app.ts                     createApp(deps): monta los routers y, en producción, sirve dist/
  privacy.ts                 publicView / withVisibleFacts: lo que puede salir hacia el cliente o la IA
  store/
    types.ts                 Puerto Store (async): getEvent, saveEvent, listAttendees, upsertAttendee, reset
    json-store.ts            Implementación sobre server/data/db.json (se regenera desde seed.json al cambiar seedVersion)
  ai/
    types.ts                 Puerto AiProvider: extractFacts, icebreaker, ask
    index.ts                 createAi(config): elige el proveedor
    rules/                   Proveedor sin LLM (regex y palabras clave). También es el respaldo de Claude
    claude/                  Proveedor Claude: prompts.ts (prompts de sistema) y provider.ts (esquemas Zod y llamadas)
  routes/
    events.ts                /api/events/:code, POST /api/events, PUT .../attendees{/:id}, POST .../ask
    assistant.ts             /api/extract, /api/icebreaker
    system.ts                /api/health, /api/reset-demo
  data/seed.json             Datos de demo versionados (generados; no editar a mano)

src/                         SPA React
  main.tsx                   Monta <App/> y los estilos globales
  app/                       App.tsx (elige pantalla) y router.ts (router por hash: parseRoute y useRoute)
  api/
    client.ts                Único sitio que hace fetch a /api
    session.ts               "Quién soy" en este dispositivo (localStorage). No hay login
  integrations/
    embed.ts                 ¿Va suelto o dentro de un iframe anfitrión? leaveApp, assistantEnabled
    luma/plugin.ts           Contrato con Luma: estado del plug-in y mensaje CLOSE_MSG
  ui/components.tsx          Piezas visuales reutilizables (Nav, Sheet, Avatar, Switch…). Sin lógica de negocio
  features/                  Una carpeta por funcionalidad
    landing/                 Portada
    onboarding/              Asistente de 7 pasos (con suggestions.ts y photo.ts)
    event/                   Sala del evento: EventScreen, PersonSheet, FactsList
    assistant/               Chat "Pregúntale a Coincide" (AskSheet)
    luma/                    Maqueta de Luma: LumaEvent, LumaHost, CoincideBlock, CoincidePanel, room.ts, constants.ts
  styles/global.css          Identidad visual (variables CSS). luma.css vive en features/luma/

scripts/                     Generación del seed (Python): build_seed.py + nova_facts.py
```

### Reglas de dependencia (obligatorias)

```
shared  <-  server
shared  <-  src
```

- `shared/` no importa nada de `server/` ni de `src/`, ni React, ni módulos de Node.
- `server/` y `src/` no se importan entre sí. Lo que necesiten los dos va a `shared/`.
- En el servidor, las rutas solo conocen las interfaces `Store` y `AiProvider` que reciben por parámetro. No importan `json-store.ts` ni `claude/` directamente: eso solo lo hace `server/index.ts` (y `server/ai/index.ts` para elegir proveedor).
- En el cliente:
  - `features/*` puede usar `api/`, `integrations/`, `ui/` y `shared/`.
  - Una feature solo importa de otra su componente público. Ejemplo existente: `event` usa `onboarding/Onboarding` y `assistant/AskSheet`.
  - `ui/` no importa de `features/` ni de `api/`.
  - Solo `api/client.ts` llama a `fetch`.
  - Solo `integrations/` sabe que existe un anfitrión (Luma) o un iframe. Fuera de ahí y de `features/luma/`, Luma solo aparece como rutas (`app/`) y como enlaces de la portada.
- Imports:
  - En `server/` y `shared/`: rutas relativas con extensión `.ts` (`../shared/domain.ts`).
  - En `src/`: alias `@/…` (src) y `@shared/…` (shared), sin extensión. Dentro de la misma feature, relativos (`./FactsList`).
  - Los alias se definen en `tsconfig.json` (`paths`) y en `vite.config.ts` (`resolve.alias`); si añades uno, mantén los dos sincronizados.

## Cómo pivotar cada pieza

| Quiero… | Qué tocar | Qué no tocar |
|---|---|---|
| Cambiar de base de datos (SQLite, Postgres, Supabase…) | Crear `server/store/<nombre>-store.ts` que implemente `Store` y elegirlo en `server/index.ts` (con su config en `config.ts`) | Las rutas, `privacy.ts`, el cliente |
| Usar otro LLM o cambiar prompts | Prompts en `server/ai/claude/prompts.ts`. Otro proveedor: `server/ai/<nombre>/provider.ts` que implemente `AiProvider`, con `rules` como `fallback`, y elegirlo en `server/ai/index.ts` | Las rutas y el cliente (la respuesta mantiene la forma `{…, via}`) |
| Cambiar cómo se puntúan o redactan las coincidencias | `shared/matching/match.ts` (puntuación y texto) y `aliases.ts` (sinónimos) | Nada más: cliente y servidor lo comparten |
| Integrarse con otra plataforma (no Luma) o ir sin anfitrión | `src/integrations/` (nuevo `<plataforma>/` + `embed.ts`) y la maqueta en `features/<plataforma>/` | `features/event`, `onboarding`, `assistant` |
| Añadir un endpoint | Router en `server/routes/` (recibe `{ store, ai }`), montarlo en `server/app.ts` y añadir el método en `src/api/client.ts` | — |
| Añadir una pantalla | `src/features/<nombre>/`, una ruta en `src/app/router.ts` (`Route` y `parseRoute`) y el `case` en `App.tsx` | — |
| Añadir una categoría de fact | `Category` y `CATEGORIES` en `shared/domain.ts`, icono en `ui/components.tsx` (`ICONS`), `CATS` y el prompt en `server/ai/claude/` y, si hace falta, `PLACE` en `match.ts` | — |
| Añadir login real | Sustituir `src/api/session.ts` y validar identidad en las rutas (hoy se confía en `meId` e `:id`) | Las features (siguen pidiendo `session.getMe`) |

## Invariantes de producto (no romper)

1. **Nunca se muestra el puesto, el cargo, el nivel ni la empresa** de nadie: ni en la UI, ni en las respuestas de la API, ni en lo que genera la IA.
2. `Attendee.work` (datos profesionales) **solo existe en el servidor**. Todo asistente que salga hacia el cliente pasa por `publicView`. La IA del chat puede ver `work`, pero solo responde con el sector en general.
3. Los facts con `visible: false` no salen nunca hacia otros asistentes ni hacia la IA (`withVisibleFacts`).
4. **Todo funciona sin `ANTHROPIC_API_KEY`.** Cada capacidad de IA tiene su versión por reglas, y Claude recurre a ella si se niega o no devuelve una salida válida. No añadas funciones que solo funcionen con LLM.
5. Textos de la UI y de la IA en **español de España, tuteando**, frases cortas y sin tono de LinkedIn. Los comentarios del código también van en español.
6. El matching se calcula igual en cliente y servidor (`shared/matching`). No lo dupliques.

## Datos de demo

- El evento de demo es `nova-claude`. `seed.json` tiene 41 asistentes: 40 del kit de Nova con `work` y 1 con `demoMe: true`, el perfil del presentador con el que la demo entra directamente.
- Para cambiar los datos de demo, edita `scripts/nova_facts.py` o `scripts/build_seed.py`, **sube `seedVersion`** en `build_seed.py` y ejecuta el seed. Al arrancar, el servidor regenera `db.json` si la versión cambió.
- `server/data/db.json`, `kit_hackathon_networking/`, `cadencia/`, `demo/` y `eda/` están en `.gitignore`. No los subas ni dependas de ellos en tiempo de ejecución.

## Antes de terminar un cambio

1. `npm run typecheck` sin errores.
2. `npm run build` correcto.
3. Si tocaste `server/` o `shared/`: arranca la API sin clave (`ANTHROPIC_API_KEY=` vacía) y prueba los endpoints afectados. Al menos `GET /api/events/nova-claude` y, si aplica, `/api/extract`, `/api/icebreaker` y `/api/events/nova-claude/ask` con `meId` del `demoMe`. Comprueba que ninguna respuesta incluye `work`.
4. Si cambiaste rutas, comandos o estructura, actualiza este archivo y el README.

## Deuda conocida (no la "arregles" de paso sin que te lo pidan)

- Sin autenticación: cualquiera puede sobrescribir un asistente si conoce su id, y `/api/reset-demo` es público.
- El modo demo entra como `demoMe` en cualquier dispositivo nuevo, así que varias personas pueden acabar editando el mismo perfil.
- No se validan los cuerpos de las peticiones (Zod solo se usa para las respuestas de Claude).
- Las fotos se guardan como data URL dentro de `db.json` y viajan en cada `GET` del evento, que el cliente repite cada 15 s.
- `db.json` se reescribe entero en cada cambio; no soporta varios procesos.
- Las estadísticas del organizador (`LumaHost`) comparan todos los pares en el cliente (O(n²)).
