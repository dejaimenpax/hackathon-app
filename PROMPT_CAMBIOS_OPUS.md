# Prompt para Opus 5.5: nuevas funciones de Coincide

Trabajas en `/Users/ernesto2406/Documents/HackathonClaude/hackathon-app-sergio`. Habla y escribe en español de España.

## 1. Contexto

Coincide es una web app estilo iOS para eventos profesionales (React 19 + Vite + Express 5 + SDK de Anthropic). Da a cada asistente un motivo personal para hablar con otro: mismo evento el mismo año, dos españoles que estudiaron en la misma universidad fuera, la misma ciudad. Cuanto más concreta y "sentimental" es la conexión, mejor. Nunca se muestra puesto ni empresa.

Es un MVP para el hackathon Claude Community × Nova. La demo en vivo es el domingo 13 de diciembre de 2026 a las 15:00. Pesa sobre todo que funcione en vivo, la profundidad, el uso de Claude y el uso de datos.

Ignora `../MVP/` y `../PROMPT_MVP_OPUS.md`: son de otra idea, ya descartada.

## 2. Antes de tocar nada

1. Lee `README.md`, `server/`, `src/` y `scripts/`.
2. Arranca con la configuración `coincide` de `.claude/launch.json` (la API va en 8787 y la web en 5173). Sin `ANTHROPIC_API_KEY` funciona en modo reglas.
3. No hagas copia de seguridad del proyecto: el control de versiones es git. No hagas commits ni push sin pedírmelo.
4. Revisa las skills instaladas y usa todas las que necesites para este trabajo.
5. Escribe un plan corto por fases y ejecútalo. Comprueba cada fase en el navegador antes de pasar a la siguiente.

## 3. Flujo objetivo

Luma (botón Coincide) → bienvenida y permiso → borrador de datos que apruebas → preguntas fijas → preguntas adaptativas → una persona propuesta → Buscar → el otro acepta → chat → os encontráis → código de 4 cifras → puntos e insignias.

## 4. Cambios

### 4.1 Bienvenida y permiso

- Primera pantalla al entrar desde el botón de Luma, para quien aún no ha dado permiso.
- Una frase sobre qué es Coincide, qué datos usa, quién los ve y que puedes borrarlos.
- Botón "Acepto y empiezo" y opción de salir. Sin aceptar no se usa ni se muestra ningún dato.
- Guarda la fecha del consentimiento en el servidor.

### 4.2 Borrador de datos

- Si hay datos previos de la persona (facts `dataset` o `sintetico` del seed), muéstralos con el título "Hemos encontrado esto de ti".
- Todos empiezan **desactivados**. La persona activa los que quiera; el resto se borra al confirmar.
- Nada de estos datos lo ve nadie antes de esa confirmación.
- No hagas consultas en vivo al MCP de Nova ni uses datos de personas reales nuevas. Usa el kit ya preparado.
- Si no hay datos, se salta el paso.

### 4.3 Onboarding: preguntas fijas y después adaptativas

- Mantén los pasos actuales de sitios, eventos, aficiones y viajes, incluidos los estudios (universidad o programa, ciudad y año).
- Sustituye el paso de texto libre "¿Algo más?" por un chat con Claude:
  - Primero, 2 preguntas que **profundizan** en lo ya contado. Ejemplo: "Viviste en Bolonia. ¿Qué estudiaste allí y en qué año?"
  - Después, 1 o 2 preguntas sobre **cosas que comparten otros asistentes**. Ejemplo: "¿Has hecho el Camino de Santiago?" Nunca reveles quién.
  - Todas se pueden saltar. Debajo de cada respuesta aparecen los facts extraídos, para aceptarlos o quitarlos.
- Micrófono en el chat con la Web Speech API del navegador. El texto dictado se puede editar antes de enviar. Si el navegador no la soporta o la página no está en un contexto seguro (un móvil entrando por `http://<ip>` no lo es), oculta el botón. El chat de texto es la base.
- Sin clave de Claude, usa preguntas fijas de repuesto con el mismo flujo.
- Mantén la pantalla final de revisión con un interruptor por fact.

### 4.4 Una persona cada vez

- Sustituye la lista de coincidencias por **una propuesta**: foto, nombre y **una pista** ("Compartís algo de Bolonia", "Coincidisteis en un evento", "Tenéis una afición en común"). No se ve nada más.
- Botones "Buscar" y "Ver otra persona".
- Debajo, "Personas que has conocido".
- Elige la propuesta por puntuación de coincidencia. **Las coincidencias raras pesan más**: pondera cada una según cuántos asistentes del evento la comparten (`src/lib/match.ts`). Deja un test pequeño.
- El bloque de la página de Luma (`src/screens/LumaMock.tsx`) muestra la misma propuesta con su pista, no las 3 coincidencias completas.
- El chat "Pregúntale a Coincide" se mantiene, pero sus tarjetas enseñan solo foto, nombre, pista y "Buscar". Sus respuestas no pueden revelar facts ocultos hasta la aceptación.

### 4.5 Buscar, aviso y chat

- "Buscar" crea una solicitud. A la otra persona le aparece un aviso dentro de la app con foto, nombre y pista, con "Aceptar" y "Ahora no".
- Sin notificaciones push. Basta con consultar al servidor cada 2 o 3 segundos.
- Al aceptar, se abre un chat entre las dos personas y ambas ven **todo lo que comparten**. El botón de romper el hielo (`/api/icebreaker`) pasa a esta pantalla.
- "Ahora no" no muestra rechazo explícito al que buscó: se le ofrece otra persona.
- Si la persona buscada es un perfil del seed sin sesión abierta, acepta sola a los pocos segundos y la pantalla indica "respuesta simulada".

### 4.6 Encuentro, puntos e insignias

- Desde el chat, "Ya estamos juntos": una persona ve un código de 4 cifras y la otra lo introduce. Lo valida el servidor, con un máximo de 5 intentos.
- Para perfiles simulados, muestra su código en pantalla marcado como demo.
- **+10 puntos** a cada persona por encuentro confirmado, una sola vez por pareja. Los puntos nunca bajan.
- Con **30 puntos** se entra en el sorteo del organizador.
- Insignias que ven los demás: "Primer encuentro" (1 conexión) y "Buen conector" (3 conexiones). **El número de puntos solo lo ve su dueño.**
- No hay ranking, notas entre personas, estrellas ni validación de datos por parte de otros.
- En la maqueta del organizador, añade encuentros confirmados y personas en el sorteo, y un campo de texto para describir el premio.

### 4.7 Privacidad y seguridad (imprescindible)

Ahora mismo `GET /api/events/:code` envía todos los facts visibles de todos, el matching se calcula en el navegador y `PUT .../attendees/:id` deja sobrescribir cualquier perfil. Con este flujo eso no sirve:

- Calcula propuestas, pistas y coincidencias **en el servidor**. El navegador no recibe facts de otra persona hasta que haya aceptación mutua.
- Cambia lo que hoy depende de tener todos los facts en el cliente: sugerencias del onboarding, estadísticas del organizador, búsqueda por nombre y fichas de persona. Elimina la pestaña "Todos".
- Da a cada perfil un token secreto y exígelo para editar el perfil, buscar, responder, chatear y validar códigos. Solo los dos participantes leen un chat.
- Al editar un perfil, no borres `work`, `demoMe`, `seed`, puntos ni conexiones (hoy el `PUT` reemplaza el registro entero).
- `POST /api/reset-demo` debe limpiar también solicitudes, chats y puntos.

## 5. Demo con dos dispositivos

- Tiene que poder hacerse entera con dos personas reales: un portátil y un móvil, o dos ventanas con sesiones separadas (el perfil se guarda en `localStorage`, así que una ventana normal y otra privada).
- Añade una forma sencilla de entrar como un segundo perfil de demo, preparado para coincidir en algo concreto y emotivo con el presentador.
- El presentador de demo debe poder recorrer la bienvenida y el borrador (hoy entra directo). El reset lo devuelve a ese estado.
- Si cambias el seed, edita `scripts/`, ejecuta `npm run seed` y sube `seedVersion`.

## 6. Fuera de alcance

Integración con calendario, notificaciones push, cuentas y contraseñas, integración real con Luma, ranking y validación de datos entre usuarios. El calendario se puede mencionar en el pitch como siguiente paso.

## 7. Criterios de aceptación

1. Un usuario nuevo va de Luma a su primera propuesta sin errores de consola.
2. Antes de aceptar, las respuestas de la API no contienen facts de la otra persona (compruébalo mirando la red).
3. Con dos sesiones: buscar, recibir aviso, aceptar, chatear, introducir el código y ver los puntos en ambas.
4. Todo funciona sin clave de Claude y también con ella.
5. `npx tsc --noEmit` y `npm run build` pasan.
6. Se ve bien a 375 px de ancho y en escritorio, con el estilo actual.
7. `README.md` actualizado.

## 8. Límites

- No introduzcas claves ni contraseñas. Si hace falta `ANTHROPIC_API_KEY`, pídeme que la ponga yo en `.env`.
- No publiques, no subas nada a GitHub y no envíes mensajes reales.
- Modelo por defecto: `claude-opus-5-5`, configurable con `CLAUDE_MODEL`.
- Si falta tiempo, recorta en este orden: micrófono, preguntas sobre la sala, cambios en la maqueta del organizador. El flujo de 4.4 a 4.7 no se recorta.
- Al terminar, di qué funciona, qué está simulado y qué no has podido comprobar.
