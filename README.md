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
- `src/features/zones/` y `server/presence/`: el mundo físico (zonas con etiqueta NFC o QR, presencia y pantalla de la sala; ver más abajo).
- `src/features/hosts/`: maquetas de Luma, Eventbrite y Meetup, onboarding por chat y panel del organizador (ver más abajo).
- `server/`: API Express. Persistencia detrás de `server/store/` (hoy `server/data/db.json`, que se crea a partir de `seed.json`) e IA detrás de `server/ai/` (Claude o reglas). `POST /api/reset-demo` lo devuelve al estado inicial.
- `scripts/build_seed.py`: genera 36 asistentes de demo a partir del kit de Nova (`npm run seed`).

## Datos de demo

37 personas del kit de Nova. Sus facts de origen, sitios donde vivieron y algunas aficiones están sacados de su trayectoria, cambios recientes, respuestas e historial (`scripts/nova_facts.py`, marcados como `dataset`). El kit no trae eventos concretos, así que **los eventos y parte de las aficiones son sintéticos** (`sintetico`). Las fotos son de randomuser.me.

La demo entra directamente con el perfil del presentador (`DEMO_ME` en `scripts/nova_facts.py`). Tras cambiar los datos, `npm run seed` y sube `seedVersion` en `build_seed.py` para que el servidor recargue.

## Mundo físico: zonas con NFC o QR y pantalla de la sala

Cada zona del evento (barra del café, entrada, demos, mesas de equipos, terraza) lleva una etiqueta: una pegatina NFC o un QR impreso con la URL de la zona. Al acercar el móvil se abre `#/e/<evento>/zona/<id>`, la persona ficha sola y ve quién de los que están ahí coincide con ella. Funciona en cualquier móvil sin instalar nada.

- `#/e/nova-claude/zona/cafe`: la zona. Fichar caduca a los 20 minutos (`PRESENCE_TTL_MIN`). Solo ves nombres si tú también has fichado ahí; antes, solo cuántos coinciden contigo.
- `#/e/nova-claude/pantalla`: para proyectar. Gente por zona, lo que más une a la sala y quedadas por tema en los puntos de encuentro, sin nombres.
- `#/e/nova-claude/etiquetas`: hoja para imprimir con el QR de cada zona y la URL para grabar en pegatinas NFC (por ejemplo con NFC Tools). Ábrela desde la dirección que usará la gente, no desde `localhost`.
- API: `GET /api/events/:code/zones`, `GET /api/events/:code/zones/:zoneId?me=<id>`, `POST /api/events/:code/presence` (`{ attendeeId, zoneId, source }`), `DELETE /api/events/:code/presence/:id` y `GET /api/events/:code/screen`. Cualquier sensor nuevo, como balizas BLE, solo tiene que llamar a `POST /presence`.
- En la demo, los asistentes del seed aparecen repartidos por las zonas y cambian cada 10 minutos (`DEMO_CROWD=0` lo apaga). La presencia vive en memoria y no se guarda en disco.

## Foco: poco tiempo, poca atención

Para quien llega a un evento con media hora y no puede escuchar a todo el mundo. Se entra desde la sala del evento (botón «¿Poco tiempo?») o en `#/e/nova-claude/plan`.

- **Plan:** dices cuánto tiempo tienes y, si quieres, qué buscas (escrito o dictado). Coincide calcula unos 10 minutos por persona y te dice con quién hablar, en qué orden, por qué y con qué frase empezar, procurando que cada charla vaya de un tema distinto. Si los dos habéis fichado en la misma zona, te dice que está cerca.
- **En grupo:** tus temas que más se repiten en la sala y la próxima quedada de uno de ellos, para conocer a varias personas de una vez.
- **Notas:** al despedirte, «Ya hemos hablado» y dictas en 20 segundos qué te llevas. Se resume en una frase, hasta 3 ideas y lo que quedó pendiente. También sirve para una conversación en grupo.
- **Resumen:** al final tienes todas tus charlas con lo pendiente y puedes copiarlas.
- API: `POST /api/events/:code/plan` (`{ meId, minutes, goal?, skip? }`) y `POST /api/notes` (`{ text, about? }`). Con o sin `ANTHROPIC_API_KEY`. Las notas no se guardan en el servidor: solo en el móvil de quien las escribe.

## Nova Recruiter (MCP): completar el perfil

En el paso «¿Algo más?» del onboarding, la persona puede dar permiso para buscar su perfil profesional público en Nova Recruiter (opcionalmente con su ciudad o la URL de su LinkedIn). Coincide crea una búsqueda temporal en Nova por su nombre, lee el perfil solo si no hay duda de que es ella, borra la búsqueda y propone hasta 6 facts personales (dónde vivió, dónde estudió, idiomas...) que la persona activa o descarta. Lo profesional (sector, rol, trayectoria) se guarda solo en el servidor para «Pregúntale a Coincide» y el plan de Foco; nunca se enseña.

- Configuración: `NOVA_MCP_URL` en `.env` (Settings › MCP en Nova) y, una vez, `npm run nova:login`: abre el navegador, inicias sesión en Nova, pulsas «Allow» y la sesión se guarda en `server/data/nova-oauth.json` (no se sube). El MCP no acepta la API key de Nova. Con `ANTHROPIC_API_KEY`, los facts los redacta Claude; sin ella, reglas.
- API: `POST /api/events/:code/enrich` con `{ name, hints?, consent: true }` → `{ jobId }`; `GET /api/events/:code/enrich/:jobId` → `{ status: "buscando" | "listo" | "error", result? }`. Al guardar el perfil, manda `result.enrichId` en `PUT /api/events/:code/attendees`.
- Una búsqueda en Nova tarda de segundos a minutos, así que va en segundo plano y la tarjeta pregunta cada 4 s.
- Coincide solo llama a 5 de las 165 herramientas del MCP: `search_create`, `search_execute`, `search_results`, `profile_get` y `search_delete`. Nunca envía mensajes, lanza campañas ni revela contactos.

## Datos personales (PII)

Si alguien escribe o dicta un correo, un teléfono, su DNI, una cuenta bancaria, una tarjeta, una dirección o un perfil de redes, se tapa antes de que llegue a ningún sitio (`[correo]`, `[teléfono]`…) y la app avisa con «Quitado por privacidad».

- **En el navegador:** `src/api/client.ts` pasa todo lo que envía por las reglas de `shared/pii.ts`. El dato no sale del dispositivo.
- **En el servidor:** un filtro (`server/pii/middleware.ts`) revisa cada petición a `/api` antes que cualquier ruta, así que el store, Claude y Nova ya reciben el texto limpio. Con [Presidio](https://github.com/data-privacy-stack/presidio) configurado, suma su análisis a las reglas; si Presidio no responde, quedan las reglas. Todas las respuestas pasan también por las reglas.
- **En los facts:** se quita la frase entera. De «Pádel, escríbeme a ana@x.com» queda «Pádel».
- **Si alguien pide datos de otra persona** en «Pregúntale a Coincide» («dame el móvil de Laura», «¿dónde vive Ana?»), la pregunta no llega a la IA y se responde con una negativa fija.
- Nombres y ciudades **no** se tapan por defecto: la app funciona con ellos. Se pueden añadir con `PII_ENTITIES=…,PERSON,LOCATION`.
- Presidio en local, sin Docker: `pip install presidio-analyzer`, el modelo `es_core_news_md` (URL en `scripts/presidio_server.py`), `python scripts/presidio_server.py` y `PRESIDIO_URL=http://127.0.0.1:5002` en `.env`. Con Docker sirve la imagen oficial del analizador, configurada para español, porque solo se usa `POST /analyze`.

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
