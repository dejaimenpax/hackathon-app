# AGENTS.md: Coincide

Guía para agentes (y personas) que trabajan en este repo. Léela antes de tocar código.

## Qué es

Coincide es una web app para eventos presenciales. Cada asistente cuenta cosas personales ("facts": dónde ha vivido, eventos a los que fue y en qué año, aficiones, viajes…) y ve a los demás asistentes, con **foto y nombre**, ordenados por lo que tienen en común. Se vende al organizador (B2B) como un motor "headless" que se integra en plataformas de eventos: hay maquetas de Luma, Eventbrite y Meetup. Ninguna está conectada de verdad. Además conecta el evento físico con la app: etiquetas NFC o QR por zona, presencia efímera y una pantalla para proyectar en la sala.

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
- Variables (`.env`, ver `.env.example`): `ANTHROPIC_API_KEY` (opcional; sin ella todo funciona en modo reglas), `CLAUDE_MODEL`, `PORT`, `PRESENCE_TTL_MIN` (minutos que dura un fichaje, 20 por defecto) y `DEMO_CROWD` (`0` apaga la gente simulada en las zonas). Solo `server/config.ts` lee `process.env`. Nunca imprimas ni subas `.env`.

## Arquitectura

Tres capas. Cada pieza está detrás de una interfaz pequeña para poder sustituirla sin tocar el resto.

```
shared/                      Código isomórfico (lo usan cliente y servidor). Puro: sin React, sin Node, sin E/S.
  domain.ts                  Tipos del dominio: Fact (con `fun`), Attendee (con `work` y `consent`), EventInfo (con `zones`),
                             Category, CATEGORIES, Zone, Presence, PresenceSource
  text.ts                    fold (minúsculas sin tildes), slugify, firstName
  matching/                  Motor de coincidencias. API pública en index.ts
    aliases.ts               Sinónimos canónicos ("mwc" -> "mobile world congress")
    normalize.ts             Clave canónica de un label
    match.ts                 matchFacts: qué comparten dos personas, con puntuación y texto
    rank.ts                  rankAttendees: ordena la sala
    topics.ts                roomTopics: lo que más se repite en una sala (pantalla, quedadas)

server/
  index.ts                   Composición: config + store + IA -> createApp -> listen. Único sitio con efectos al arrancar
  config.ts                  Única lectura de process.env
  app.ts                     createApp(deps): monta los routers y, en producción, sirve dist/
  privacy.ts                 publicView / withVisibleFacts: lo que puede salir hacia el cliente o la IA
  match-cards.ts             matchCards: "personas con las que coincides" listas para pintar (/matches y zonas)
  store/
    types.ts                 Puerto Store (async): getEvent, saveEvent, listAttendees, upsertAttendee, restoreDemoMe, reset
    json-store.ts            Implementación sobre server/data/db.json (se regenera desde seed.json al cambiar seedVersion)
  ai/
    types.ts                 Puerto AiProvider: extractFacts, icebreaker, ask, onboard (onboarding por chat)
    index.ts                 createAi(config): elige el proveedor
    rules/                   Proveedor sin LLM (regex, palabras clave y guion fijo de onboarding). También es el respaldo de Claude
    claude/                  Proveedor Claude: prompts.ts (prompts de sistema) y provider.ts (esquemas Zod y llamadas)
  presence/                  Mundo físico: quién está ahora en qué zona
    types.ts                 Puerto PresenceTracker (async): checkIn, checkOut, list. Los sensores solo llaman a checkIn
    memory.ts                En memoria y con caducidad (no se guarda en disco a propósito)
    demo-crowd.ts            Gente simulada del seed moviéndose por las zonas cada 10 min (DEMO_CROWD=0 la apaga)
    index.ts                 createPresence(config, store)
  routes/
    events.ts                /api/events/:code, .../matches/:id (API headless), POST /api/events, PUT .../attendees{/:id},
                             POST .../ask, POST .../onboard, POST .../restore-demo-me
    assistant.ts             /api/extract, /api/icebreaker
    presence.ts              /api/events/:code/zones[/:zoneId], POST /presence, DELETE /presence/:id, GET /screen
    system.ts                /api/health, /api/reset-demo
  data/seed.json             Datos de demo versionados (generados; no editar a mano)

src/                         SPA React
  main.tsx                   Monta <App/> y los estilos globales
  app/                       App.tsx (elige pantalla) y router.ts (router por hash: parseRoute y useRoute)
                             Rutas: #/ · #/e/:code[/:personId] · #/e/:code/zona/:zoneId · #/e/:code/pantalla
                             · #/e/:code/etiquetas · #/{luma|eventbrite|meetup}[/onboarding|/organizador]
  api/
    client.ts                Único sitio que hace fetch a /api
    session.ts               "Quién soy" en este dispositivo (localStorage). No hay login
  integrations/
    embed.ts                 ¿Va suelto o en un iframe? embedded, embedHost (?embed=luma), leaveApp, assistantEnabled
    plugin.ts                Contrato con la plataforma: estado del plug-in por plataforma y mensaje CLOSE_MSG
    tags.ts                  Contrato con las etiquetas físicas: URL de cada zona (?src=nfc|qr) y consumeTagArrival
  ui/                        Piezas reutilizables sin lógica de negocio: components.tsx (Nav, Sheet, Avatar, Switch…),
                             Typewriter.tsx (texto palabra a palabra), useDictation.ts (voz a texto con el navegador)
                             y QrCode.tsx (QR en SVG con la librería qrcode)
  features/                  Una carpeta por funcionalidad
    landing/                 Portada
    onboarding/              Onboarding clásico de 7 pasos en #/e/:code (con suggestions.ts y photo.ts)
    event/                   Sala del evento: EventScreen, PersonSheet, FactsList
    assistant/               Chat "Pregúntale a Coincide" (AskSheet)
    zones/                   Mundo físico. API pública en index.ts
      ZoneScreen.tsx         Lo que se abre al acercar el móvil a la etiqueta de una zona: fichar y ver con quién coincides
      ScreenWall.tsx         Pantalla para proyectar: gente por zona, temas de la sala y quedadas (sin nombres)
      PrintTags.tsx          Hoja imprimible con el QR de cada zona y la URL para grabar en pegatinas NFC
      ZoneStrip.tsx          Tira de zonas en la sala del evento, para fichar sin etiqueta
      useMe.ts, time.ts      Quién soy (misma regla que EventScreen) y formato de hora
    hosts/                   Coincide headless en Luma, Eventbrite y Meetup. API pública en index.ts
      hosts.ts               Registro de plataformas (HOSTS, isHost) y evento de demo (CODE, TITLE, COVER)
      *Event.tsx             Página de evento de cada plataforma; pintan la respuesta de /matches
      Onboarding.tsx         Onboarding por chat (permiso, texto o voz, resumen) en #/<plataforma>/onboarding
      Organizer.tsx          Panel del organizador (activar, dónde aparece, datos agregados)
      shared.tsx             Frame de la maqueta, useEmbed (bloque + panel con iframe), Cover, About
      useMatches.ts          Pide /matches para el perfil guardado o el de demo
      luma.css, hosts.css    Estilos de las maquetas
  styles/global.css          Identidad visual (variables CSS, `--brand`) y temas por plataforma `[data-host]`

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
  - `app/` y `main.tsx` son la capa de composición: pueden importar cualquier feature, pero solo desde su API pública (`@/features/hosts` y el componente principal de cada carpeta).
  - `features/*` puede usar `api/`, `integrations/`, `ui/` y `shared/`.
  - Una feature solo importa de otra su componente público. Ejemplo existente: `event` usa `onboarding/Onboarding` y `assistant/AskSheet`. Lo que compartan varias features va a `ui/` (como `Typewriter`).
  - `ui/` no importa de `features/` ni de `api/`.
  - Solo `api/client.ts` llama a `fetch`.
  - Solo `integrations/` lee el contexto de embebido (`?embed=`, `window.parent`) y el origen de una etiqueta física (`?src=`). Las plataformas concretas (Luma, Eventbrite, Meetup) solo existen en `features/hosts/`; fuera de ahí aparecen como rutas (`app/`), como enlaces de la portada y como temas `[data-host]` en `global.css`.
- Imports:
  - En `server/` y `shared/`: rutas relativas con extensión `.ts` (`../shared/domain.ts`).
  - En `src/`: alias `@/…` (src) y `@shared/…` (shared), sin extensión. Dentro de la misma feature, relativos (`./FactsList`).
  - Los alias se definen en `tsconfig.json` (`paths`) y en `vite.config.ts` (`resolve.alias`); si añades uno, mantén los dos sincronizados.

## Cómo pivotar cada pieza

| Quiero… | Qué tocar | Qué no tocar |
|---|---|---|
| Cambiar de base de datos (SQLite, Postgres, Supabase…) | Crear `server/store/<nombre>-store.ts` que implemente `Store` y elegirlo en `server/index.ts` (con su config en `config.ts`) | Las rutas, `privacy.ts`, el cliente |
| Usar otro LLM o cambiar prompts | Prompts en `server/ai/claude/prompts.ts` (extracción, rompehielos, chat y onboarding). Otro proveedor: `server/ai/<nombre>/provider.ts` que implemente `AiProvider`, con `rules` como `fallback`, y elegirlo en `server/ai/index.ts` | Las rutas y el cliente (la respuesta mantiene la forma `{…, via}`) |
| Cambiar cómo se puntúan o redactan las coincidencias | `shared/matching/match.ts` (puntuación y texto) y `aliases.ts` (sinónimos) | Nada más: cliente y servidor lo comparten |
| Añadir otra plataforma (p. ej. Hopin) | Su entrada en `features/hosts/hosts.ts` (`HostId` y `HOSTS`), su página `<Nombre>Event.tsx` en `EVENT_PAGE` (`features/hosts/index.ts`) y, si quiere tema propio, un bloque `[data-host="…"]` en `global.css` | Router, `integrations/`, `features/event`, `onboarding`, `assistant` |
| Integrar con una plataforma real (no maqueta) | Sustituir `integrations/plugin.ts` (hoy `localStorage`) por su API o SDK, y consumir `GET /api/events/:code/matches/:id` desde la plataforma | Las features y el servidor |
| Añadir un endpoint | Router en `server/routes/` (recibe `{ store, ai }`), montarlo en `server/app.ts` y añadir el método en `src/api/client.ts` | — |
| Añadir un sensor físico (balizas BLE, torniquetes, lector de acreditaciones…) | Un nuevo valor en `PresenceSource` (`shared/domain.ts`) y que el sensor, o su pasarela, llame a `POST /api/events/:code/presence` con `{ attendeeId, zoneId, source }` | Zonas, pantalla, cliente: leen la presencia igual venga de donde venga |
| Guardar la presencia fuera del proceso (Redis, varios servidores) | Otra implementación de `PresenceTracker` en `server/presence/` y elegirla en `presence/index.ts`. Debe caducar sola | Las rutas |
| Cambiar zonas o puntos de encuentro | `ZONAS` en `scripts/build_seed.py` (subiendo `seedVersion`) o `EventInfo.zones` en el store | El resto |
| Añadir una pantalla | `src/features/<nombre>/`, una ruta en `src/app/router.ts` (`Route` y `parseRoute`) y el `case` en `App.tsx` | — |
| Cambiar el onboarding por chat | Guion y lógica sin LLM en `server/ai/rules/onboard.ts`; con Claude, `ONBOARD_SYSTEM` y `onboard()` en `server/ai/claude/`; la UI en `features/hosts/Onboarding.tsx` | Las rutas (la respuesta mantiene `{ reply, facts, done, via }`) |
| Añadir una categoría de fact | `Category` y `CATEGORIES` en `shared/domain.ts`, icono en `ui/components.tsx` (`ICONS`), `CATS` y los prompts en `server/ai/claude/` y, si hace falta, `PLACE` en `match.ts` | — |
| Añadir login real | Sustituir `src/api/session.ts` y validar identidad en las rutas (hoy se confía en `meId` e `:id`) | Las features (siguen pidiendo `session.getMe`) |

## Invariantes de producto (no romper)

1. **Nunca se muestra el puesto, el cargo, el nivel ni la empresa** de nadie: ni en la UI, ni en las respuestas de la API, ni en lo que genera la IA.
2. `Attendee.work` (datos profesionales) y `Attendee.consent` (permisos) **solo existen en el servidor**. Todo asistente que salga hacia el cliente pasa por `publicView`. La IA del chat puede ver `work`, pero solo responde con el sector en general.
3. Los facts con `visible: false` no salen nunca hacia otros asistentes ni hacia la IA (`withVisibleFacts`).
4. **Todo funciona sin `ANTHROPIC_API_KEY`.** Cada capacidad de IA tiene su versión por reglas, y Claude recurre a ella si se niega o no devuelve una salida válida. La excepción es el onboarding por chat: a mitad de charla Claude no recurre a las reglas, sino que devuelve error y la UI pide repetir la respuesta. No añadas funciones que solo funcionen con LLM.
5. Textos de la UI y de la IA en **español de España, tuteando**, frases cortas y sin tono de LinkedIn. Los comentarios del código también van en español.
6. El matching se calcula igual en cliente y servidor (`shared/matching`). No lo dupliques.
7. El onboarding por chat no guarda datos sensibles (salud, religión, ideología, orientación sexual, contacto, terceros, puesto o empresa) aunque la persona los cuente. Esta regla está en `ONBOARD_SYSTEM`: no la quites.
8. **Presencia física:** es voluntaria (fichar) y caduca sola. Nadie ve la zona de otra persona salvo que coincidan y **los dos** estén fichados en esa misma zona (reciprocidad: antes de fichar solo ves cuántos coinciden contigo). La pantalla de la sala y los recuentos solo muestran números y temas, nunca nombres ni fotos. La presencia no se guarda en disco.

## Datos de demo

- El evento de demo es `nova-claude`, el mismo en las tres plataformas. `seed.json` tiene 41 asistentes: 40 del kit de Nova con `work` y 1 con `demoMe: true` (`demo-sergio`), el perfil del presentador con el que la demo entra directamente.
- El evento de demo tiene 5 zonas (`cafe`, `entrada`, `demos`, `equipos`, `terraza`; las de café y terraza son puntos de quedada). Con `DEMO_CROWD` activo, los asistentes del seed aparecen repartidos por ellas y cambian cada 10 minutos; las personas reales nunca se simulan.
- Guardar desde el onboarding por chat sobrescribe el perfil de demo. Para recuperarlo sin reiniciar la sala: `POST /api/events/nova-claude/restore-demo-me`.
- Para cambiar los datos de demo, edita `scripts/nova_facts.py` o `scripts/build_seed.py`, **sube `seedVersion`** en `build_seed.py` y ejecuta el seed. Al arrancar, el servidor regenera `db.json` si la versión cambió.
- `server/data/db.json`, `kit_hackathon_networking/`, `cadencia/`, `demo/` y `eda/` están en `.gitignore`. No los subas ni dependas de ellos en tiempo de ejecución.

## Antes de terminar un cambio

1. `npm run typecheck` sin errores.
2. `npm run build` correcto.
3. Si tocaste `server/` o `shared/`: arranca la API sin clave (`ANTHROPIC_API_KEY=` vacía) y prueba los endpoints afectados. Al menos `GET /api/events/nova-claude`, `GET /api/events/nova-claude/matches/demo-sergio` y, si aplica, `/api/extract`, `/api/icebreaker`, `/ask` (con `meId: "demo-sergio"`), varios turnos de `/onboard` y, si tocas el mundo físico, `POST /presence` + `GET /zones/:zoneId?me=demo-sergio` + `GET /screen`. Comprueba que ninguna respuesta incluye `work` ni `consent`, y que `/screen` no incluye nombres.
4. Si cambiaste rutas, comandos o estructura, actualiza este archivo y el README.

## Deuda conocida (no la "arregles" de paso sin que te lo pidan)

- Sin autenticación: cualquiera puede sobrescribir un asistente si conoce su id, y `/api/reset-demo`, `/restore-demo-me` y `/matches/:id` son públicos.
- El modo demo entra como `demoMe` en cualquier dispositivo nuevo, así que varias personas pueden acabar editando el mismo perfil.
- No se validan los cuerpos de las peticiones (Zod solo se usa para las respuestas de Claude).
- Las fotos se guardan como data URL dentro de `db.json` y viajan en cada `GET` del evento, que el cliente repite cada 15 s.
- `db.json` se reescribe entero en cada cambio; no soporta varios procesos.
- Las estadísticas del organizador (`features/hosts/Organizer.tsx`) comparan todos los pares en el cliente (O(n²)).
- `useMatches` tiene fijo el id de demo `demo-sergio`.
- La presencia vive en memoria de un solo proceso: se pierde al reiniciar y `POST /api/reset-demo` no la borra.
- `GET /zones/:zoneId?me=` y `POST /presence` se fían del id que llega, como el resto de la demo; con login real habría que validarlo.
- Las URLs de las etiquetas se generan con el origen desde el que se abre `#/e/:code/etiquetas`: imprímelas desde la dirección que usará la gente (IP de la red o dominio público), no desde `localhost`.
