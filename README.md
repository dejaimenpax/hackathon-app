# Rompehielos

**Gravity, dentro del evento.** Una app para ferias de empleo, congresos y talleres que te dice con quién de la sala te conviene hablar por motivos **profesionales**, por qué, y cómo empezar la conversación. Después, te ayuda a que el contacto no muera.

Hecha para el hackathon *Reinventing Networking in the AI Era* (Claude Community × Nova, Madrid, 11-13 de diciembre de 2026).

## El problema, con datos del kit

| Dato | Cifra |
|---|---|
| Personas que van a eventos, ferias o meetups (P5) | 112 de 200 |
| Relaciones que nacieron en eventos o comunidades | 121 de 415 |
| De esas, débiles | 81 de 121 |
| De esas, con confianza para pedir un favor | 19 de 121 |
| De esas, sin contacto desde hace más de seis meses | 85 de 121 |
| Personas que nombran empresas donde querrían conocer a alguien (P26) | 191 de 200 |
| Personas que puntúan con 1-2 su comodidad haciendo networking (P15) | 63 de 200 |

Todas se calculan en `scripts/build_seed.py` y la app las muestra siempre como «X de N».

## Qué hace

1. **Antes.** Eliges evento y entras como un asistente del kit (o creas tu perfil). La app puntúa a todos los asistentes frente a ti con reglas fijas y explicables y te propone cinco personas. Para cada una: el puente que os une (una empresa, un conocido, un objetivo), el porqué y una frase para empezar adaptada a lo que hace contestar a esa persona (P25).
2. **Ensayo.** Practicas la conversación con esa persona, interpretada por Claude a partir de su fila del kit (primera persona, no contradice sus datos, no te da la razón por educación, respuestas cortas), en streaming.
3. **En la sala.** Las cinco personas con su estado. Deslizas «ya hemos hablado» y la app pasa al seguimiento. La **presentación mutua** es una pantalla para enseñar a la otra persona: lo que gana cada uno, calculado con el mismo motor desde los dos perfiles.
4. **Después.** Apuntas en una línea de qué hablasteis, Claude redacta el mensaje de seguimiento (con un siguiente paso concreto y en el tono que esa persona valora) y la app te lo recuerda.
5. **Vista B2B** (organizador o empresa expositora): qué empresas busca la gente de este evento (P26), quién quiere conocer a cada una, si hay alguien de la empresa en la sala, y métricas del evento. Es lo que sostiene quién paga.

### Cómo se puntúa (determinista)

`server/match.ts`. Cada razón suma puntos fijos y lleva el dato que la justifica:

| Razón | Puntos | Fuente |
|---|---|---|
| Trabaja hoy en una de tus empresas objetivo | 40 | P26 + historial laboral |
| Trabajó en una de tus empresas objetivo | 18 | P26 + historial |
| Conoce a alguien que trabaja en una de tus empresas objetivo | 9 (16 si ofrece presentar) | relaciones + historial + P22 |
| Contrata en tu área / en otra área | 24 / 12 | P23 + P10 |
| Se dedica a selección | 14 | rol |
| Mentoría en lo que buscas | 10-19 | P22 + P11 (palabras en común) |
| Encaja con lo que buscas | 8-16 | P11 frente a rol, sector y tema de mentoría |
| Preparar entrevistas (y es de dentro) | 6 (14) | P10 + P22 |
| Clientes, socios, inversión, talento | 8-20 | P10 de uno + P10/P22 del otro |
| Camino cálido: os une un conocido | 7-12 | relaciones (cercanía y confianza) |
| Ya os conocéis pero hace más de 6 meses | 10 | relaciones |
| Coincidisteis en una empresa | 6-12 | historial (fechas solapadas) |
| Misma ciudad, si es un objetivo | 6 | P10 + ciudad |

Hace falta al menos una razón profesional (la ciudad sola no basta). La reciprocidad (lo que la otra persona gana contigo) suma un 30 % de su puntuación, con un máximo de 15.

### Dónde entra Claude

`server/claude.ts`, con `@anthropic-ai/sdk`:

- **Porqué y frase de apertura**: una llamada por persona usuaria con las cinco sugerencias, con structured outputs (zod). Claude no elige a nadie: solo redacta a partir de las razones calculadas.
- **Ensayo**: streaming, con la ficha de la persona en el `system` y prompt caching (a partir del segundo turno se lee de caché).
- **Seguimiento**: structured outputs.

Modelo por defecto `claude-sonnet-5-5` (configurable con `CLAUDE_MODEL` y `CLAUDE_MODEL_ENSAYO`), esfuerzo bajo, `max_tokens` acotados. Los textos generados se guardan en `server/data/state.json` para que la demo sea instantánea y no pague dos veces lo mismo.

**Respaldo**: sin clave, con `CLAUDE_DISABLED=1`, con `?respaldo=1` en la URL, si la API falla o si el modelo rechaza la petición, la app usa reglas y plantillas deterministas. La interfaz indica discretamente «Redactado con Claude» o «Texto de respaldo, sin Claude».

## Arrancar

Requisitos: Node 22 o superior (probado con Node 24) y npm.

```bash
npm install
cp .env.example .env     # y pon tu ANTHROPIC_API_KEY (opcional: sin clave funciona en modo respaldo)
npm run dev
```

- Web: http://localhost:5173 (también en la IP de tu red, para abrirla desde el móvil)
- API: http://localhost:8787

Variables de `.env` (ver `.env.example`): `ANTHROPIC_API_KEY`; `ANTHROPIC_WORKSPACE_ID` solo si la clave es de usuario (`sk-ant-usr...`) sin workspace, y entonces se envía como cabecera `anthropic-workspace-id`; `CLAUDE_MODEL`, `CLAUDE_MODEL_ENSAYO`, `CLAUDE_DISABLED`, `API_PORT` (si cambias el puerto de la API, la web lo lee de la misma variable). La clave nunca llega al navegador.

Otros comandos: `npm run typecheck`, `npm run build` (la web en `dist/`), `npm start` (la API sirve también `dist/`, todo en el puerto 8787).

## Regenerar el seed

`server/data/seed.json` se genera a partir del kit del reto, que **no está en el repo** (es público). Copia las tablas del kit (`respuestas.json`, `historial_laboral.json`, `empresas.json`, `relaciones.json`) en `data/` y ejecuta:

```bash
npm run seed      # = python -I scripts/build_seed.py data server/data/seed.json
```

El script solo copia los campos que usa la app, limpia los ids de empresa de los contextos de relación, calcula las cifras del kit y construye los dos eventos simulados. Si cambias algo, sube `SEED_VERSION`: el servidor descarta entonces el estado de la demo.

## Guion de demo (5 minutos)

Abre http://localhost:5173 en el portátil (a 1440 px se ve la app en un marco de móvil con la explicación de cada paso a la izquierda). Antes de empezar: **Reiniciar demo** (abajo a la izquierda) y abre una vez la pantalla 2 para que los textos de Claude queden en caché.

1. **El problema (30 s).** `http://localhost:5173/`. La columna izquierda trae las cifras: 112 de 200 van a eventos y no conectan; 191 de 200 nombran empresas donde querrían conocer a alguien; 63 de 200 están incómodos haciendo networking.
2. **Antes (1 min).** `http://localhost:5173/e/congreso-tech/p/R190`. Álvaro N., backend junior en Indarta, quiere cambiar de trabajo y prepararse entrevistas técnicas. Primera sugerencia: Diego F., CTO de Bransera (empresa objetivo de Álvaro), contrata ahora y se ofrece a preparar entrevistas; les une Rafael C. Abre «Cómo lo hemos calculado»: cada punto sale de una respuesta. La frase de apertura está escrita para lo que le hace contestar a Diego («un candidato que me escribe él primero»).
3. **Ensayo (1 min).** Botón **Ensayar** (`/e/congreso-tech/p/R190/ensayo/R022`). Escribe primero algo genérico («Hola, me encantaría conectar y explorar sinergias») y Diego responde con frialdad. Luego usa la frase sugerida: responde y pide concreción.
4. **En la sala (45 s).** Pestaña **En la sala** (`/e/congreso-tech/p/R190/sala`). Enseña la **presentación mutua** (`/e/congreso-tech/p/R190/intro/R022`): lo que gana cada uno. Vuelve y desliza **«ya hemos hablado»**.
5. **Después (45 s).** Se abre el seguimiento (`/e/congreso-tech/p/R190/despues/R022`). Escribe una línea («Me contó que la prueba técnica es una API para hacer en casa y me pidió mi GitHub»), **Redactar el mensaje**, elige «En 3 días» y **Guardar**. Dato: 85 de 121 relaciones nacidas en eventos llevan más de seis meses sin contacto.
6. **Quién paga (1 min).** `http://localhost:5173/e/feria-empleo/organizador`: en la feria, qué empresas busca la gente, cuántos asistentes quieren conocer a cada una, si hay alguien de esa empresa en la sala, y las conversaciones registradas en la demo. Cambia de evento con las pestañas de arriba.

Plan B: `http://localhost:5173/e/congreso-tech/p/R190?respaldo=1` hace todo el recorrido sin Claude. Para la feria de empleo, prueba `/e/feria-empleo/p/R097` (Claudia G., programadora de videojuegos). Para usar tu propio perfil: `/e/congreso-tech/perfil` y «Rellenar con el perfil de ejemplo del presentador».

## Datos: qué es real y qué es simulado

- **Del kit** (trayectorias reales anonimizadas, nombres y empresas inventados, respuestas simuladas): las 200 personas, su historial laboral, las 655 empresas y las 415 relaciones. Todas las razones, puntuaciones y cifras salen de ahí.
- **Simulado**: los dos eventos (Feria de Empleo y Talento en IFEMA, 64 asistentes; Congreso de Producto y Desarrollo, 44 asistentes) y sus listas de asistentes, que son subconjuntos deterministas de las 200 personas elegidos en `build_seed.py` (en la feria entran los 8 recruiters, quien contrata y quien busca cambio; en el congreso, perfiles de tecnología y producto). Sus fechas y lugares son de ejemplo.
- **De la demo**: los perfiles creados en `/perfil`, las conversaciones marcadas, los mensajes y los recordatorios (en `server/data/state.json`, fuera de git). Las métricas de conexiones del panel B2B cuentan solo eso.
- Los textos que redacta Claude son generados; las respuestas del ensayo son una interpretación de la fila del kit, no de la persona real.

## Limitaciones

- Sin cuentas ni autenticación: cualquiera puede entrar como cualquier asistente. El estado se guarda en un fichero JSON local.
- Los recordatorios se guardan, pero no se envían notificaciones.
- El emparejamiento por texto libre (P11) usa palabras en común con una lista de palabras vacías; es simple y a veces se pierde sinónimos.
- No hay localización en la sala (quién está cerca); la sala ordena por sinergia, no por distancia.
- El ensayo usa los últimos 12 turnos y no guarda la conversación.
- La identidad visual y los componentes son propios; Liquid Glass UI (MIT) se usa tal cual en `src/components/liquid-glass/`.

## Estructura

```
scripts/build_seed.py     genera server/data/seed.json desde data/ (kit, no versionado)
server/index.ts           API Express 5
server/match.ts           motor de sinergias determinista
server/claude.ts          Claude (structured outputs, streaming, caching) y respaldo
server/data.ts            carga del seed y estado de la demo
src/screens/              pantallas (Inicio, Sugerencias, Ensayo, Sala, Intro, Despues, Perfil, Organizador)
src/components/ui.tsx     piezas propias (puente, razones, avatar...)
```
