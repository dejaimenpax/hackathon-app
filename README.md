# Coincide

Plug-in para eventos de Luma. Cada invitado elige qué comparte, tiene una conversación corta con Coincide (por escrito o de viva voz) y Coincide le dice a quién saludar en la sala y por qué: un motivo para hablar (lo que busca frente a lo que el otro hace u ofrece) y algo en común para romper el hielo (el mismo concierto, la misma ciudad, la misma afición). El encuentro se confirma con un código de 4 cifras y suma puntos a los dos. El organizador ve en Luma cuánta gente lo usa, cuántas recomendaciones hay y cuántos encuentros se confirman.

Modelo de negocio: B2B, el organizador paga por tenerlo en su evento.

## Arrancar

```bash
npm install
cp .env.example .env   # opcional: ANTHROPIC_API_KEY (y ANTHROPIC_WORKSPACE_ID si es una clave de usuario sk-ant-usr)
npm run dev
```

- Web: http://localhost:5173 (también en la IP de tu red; el dictado por voz solo funciona en `localhost` o con https)
- API: http://localhost:8787
- **Modo demo: http://localhost:5173/#/demo** (accesos directos a cada pantalla, perfil precargado, ayudas para presentar y reinicio)

Sin clave de Claude, o si la API falla, todo funciona con reglas y textos de respaldo; la interfaz marca con discreción si un texto está "Redactado con Claude" o es "Texto de respaldo".

## Qué cambia respecto a la rama `sergio`

Iteración sobre la rama de Sergio (commit 5116df0), no reescritura: se mantienen su estructura, sus componentes de estilo iOS, el matching personal de `src/lib/match.ts`, la maqueta de Luma y el chat "Pregúntale a Coincide".

1. **Qué compartes (consentimiento primero).** La entrada es una pantalla con un interruptor por tipo de dato: tu LinkedIn, tu inscripción en Luma (ciudad), tus respuestas a Coincide y cosas personales. Pegar una URL de LinkedIn "importa" el perfil desde el kit (no se puede leer LinkedIn; la interfaz lo dice). El servidor solo guarda lo que está encendido; `publicView` solo envía a otros lo compartido y nunca el código de encuentro. En la ficha se ve "no comparte su LinkedIn".
2. **Conversación con voz.** Sustituye a los 7 pasos del onboarding: 3 preguntas fijas (qué buscas, en qué puedes ayudar, algo personal) y de 1 a 3 adaptativas que Claude elige según lo que falta, con el porqué visible ("Te lo pregunto porque…"). Se responde por texto o por voz con la Web Speech API del navegador (`es-ES`, resultados intermedios visibles); si no hay soporte, falla o no hay permiso de micrófono, se escribe. Claude no recibe audio: se transcribe en el navegador. Claude extrae con salida estructurada (zod) lo que busca (valores P10 del kit), lo que ofrece (P22), si contrata (P23), empresas y sectores de interés y facts personales. Después, una revisión con interruptor por dato. Los pasos de Sergio para añadir sitios, eventos y aficiones siguen en "Añadir más cosas".
3. **Lo profesional y lo personal juntos.** `server/encaje.ts` (adaptado del motor de la etiqueta `backup/jaime-rompehielos`) puntúa de forma determinista y explicable: empresas a las que quieres llegar (P26) frente al historial laboral del otro, quien conoce a alguien dentro, contratación (P23 frente a P10), mentoría (P22b), afinidad entre lo que buscas (P11) y lo que es el otro, inversión, clientes y socios, sector, caminos por la red (`relaciones.json`) y empresas compartidas. Se suma a las coincidencias personales de Sergio (×5) y a la reciprocidad (lo que el otro gana, hasta 15). Claude solo redacta "Deberías conocer a X porque…" y la frase para saludar; se cachea para no pagar dos veces.
4. **Encontrar a la persona y puntos.** Ficha con foto, nombre, pista de dónde encontrarle (si la ha dado) y "Confirmar que nos hemos visto": se introduce el código de 4 cifras que la otra persona tiene en su perfil, o se escanea su QR (`#/e/:evento/encuentro/:id/:código`). Confirmar da 10 puntos a cada uno y cuenta como encuentro confirmado. Los puntos se ven de forma discreta junto al avatar y en el perfil.
5. **Organizador en Luma.** `#/luma/organizador` muestra un embudo calculado (inscritos en Luma, onboarding hecho "X de N", recomendaciones propuestas, encuentros confirmados), qué buscan y qué ofrecen los invitados (agregado, "de N que han contado qué buscan") y qué comparte la gente. Se actualiza en directo al confirmar un encuentro.
6. **Marca.** Se aplica el brand kit oficial (`brand/brand-kit.html`, copiado tal cual): logos SVG en `brand/logo/` con la geometría del kit, favicon, General Sans empaquetada en `public/fonts/` (gratuita para uso comercial en Fontshare) y el token `--accent-ink`. Terracota solo para lo que tenéis en común y una acción por pantalla. Junto a Luma, Coincide va más pequeño y con filete de 1 px. No se usa Liquid Glass: choca con la marca (sombras, brillos, refracción).
7. **Claude.** Modelo por defecto `claude-sonnet-5-5` (rápido y barato), sin pensamiento extendido (`between_tools`) y esfuerzo bajo; prompt caching en los bloques de sistema fijos; cabecera `anthropic-workspace-id` para claves de usuario. `/api/health` enseña el gasto acumulado de la sesión.

### Evolución respecto al brand kit (para validar con el equipo)

El kit dice "nunca hablamos de cargo, empresa ni sector en la vista del asistente". Jaime decidió añadir lo profesional, siempre con permiso explícito. Lo resolvemos así:

- En la lista de la sala y en el bloque de Luma, ni cargo ni empresa de la otra persona. El motivo se expresa como necesidades y ofertas ("Busca un cambio y encaja con quien quieres contratar", "Puede presentarte a alguien de Grupo Telar", donde Grupo Telar es la empresa a la que tú quieres llegar).
- Lo profesional solo cuenta si las dos personas comparten algo profesional (su LinkedIn o sus respuestas).
- La empresa y el cargo concretos solo aparecen en la ficha de la persona, y solo si las dos han compartido su LinkedIn. Cada motivo tiene dos textos en el código: `corto` (lista) y `texto` (ficha).
- En textos y código usamos "en común" y "os viene bien hablar", no "sinergias" ni "match".

## Recorrido de la demo

| Paso | URL |
|---|---|
| Accesos directos y reinicio | `#/demo` |
| Página del evento en Luma (sin perfil) y botón "Abrir Coincide" | `#/luma` |
| Qué compartes, LinkedIn, conversación, revisión | se abre en el panel desde `#/luma`, o en `#/e/nova-claude` sin perfil |
| La sala con los motivos | `#/e/nova-claude` |
| Ficha, frase para saludar y confirmar encuentro | `#/e/nova-claude/R037` (Carla V.) |
| Organizador | `#/luma/organizador` |

Con "Ayudas de presentación" activadas en `#/demo` aparecen el LinkedIn de ejemplo, respuestas de ejemplo en la conversación y el código de la persona de demo con la que confirmas el encuentro (no tenemos su móvil).

## Datos de demo: qué es real y qué es simulado

Todo sale del kit de Nova (trayectorias reales anonimizadas, nombres y empresas inventados, respuestas simuladas). `scripts/build_seed.py` genera `server/data/seed.json` (el kit no está en el repo):

```bash
python -I scripts/build_seed.py <ruta>/kit_hackathon_networking
```

| Dato | Origen |
|---|---|
| 48 invitados que han hecho el onboarding (los 40 de Sergio + 8 con motivos profesionales con la persona de demo) y 24 inscritos más | Personas del kit; qué personas van al evento es una decisión de la demo (el kit no trae eventos) |
| Perfil "de LinkedIn": rol, sector, área, trayectoria, historial laboral | Kit (`respuestas.json`, `historial_laboral.json`) |
| Qué busca y ofrece: P10, P11, P22, P22b, P23, P25, P26 | Kit (en producción saldría de la conversación) |
| Quién conoce a quién | Kit (`relaciones.json`) |
| Empresas | Kit (`empresas.json`, nombres ficticios) |
| Origen, sitios vividos y parte de las aficiones | Sacados del kit por Sergio (`scripts/nova_facts.py`, `dataset`) |
| Eventos a los que fueron, parte de las aficiones, detalles | Sintéticos (`sintetico`) |
| Qué comparte cada invitado, pistas para encontrarle, códigos de encuentro, fotos (randomuser.me) | Sintéticos |
| Persona de demo: Natalia V. (R017), CEO que prepara la serie A y contrata un head of sales | Kit; sus facts personales son sintéticos salvo origen y ciudad |
| Encuentros confirmados | Solo los que se confirman en la demo (empieza en 0) |

Tras cambiar los datos, sube `SEED_VERSION` en `build_seed.py` para que el servidor recargue. `POST /api/reset-demo` (o el botón de `#/demo`) vuelve al estado inicial y conserva los textos de Claude ya generados.

## Qué hay

- `src/screens/Onboarding.tsx`: qué compartes, conversación con voz (`src/lib/speech.ts`), revisión con interruptor por dato y añadir cosas personales a mano.
- `src/screens/EventScreen.tsx`: la sala, la ficha (por qué, cómo encontrarle, motivos con sus puntos) y la confirmación del encuentro con código o QR.
- `src/screens/LumaMock.tsx`: maqueta de Luma (página del evento con el bloque y el panel; organizador con métricas).
- `src/screens/DemoHub.tsx`: modo demo.
- `src/lib/match.ts`: coincidencias personales (Sergio). `server/encaje.ts`: motivos profesionales y puntuación total.
- `server/claude.ts`: conversación y redacción con Claude, con reglas de respaldo. `server/ask.ts`: chat "Pregúntale a Coincide".
- `server/index.ts`: API Express con almacenamiento en `server/data/db.json` (se crea a partir de `seed.json`).

Es una maqueta: no está conectada a Luma ni a LinkedIn. La activación del plug-in y el correo están simulados; su estado se guarda en `localStorage`.
