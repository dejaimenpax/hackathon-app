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

## Novedades: tu perfil y mensajes entre invitados

1. **Tu perfil** (`#/e/:evento/perfil`, desde tu avatar en la sala). Tus puntos y tus encuentros confirmados, calculados en el servidor (con quién, cuándo y por qué os recomendamos hablar: el texto de Claude que ya viste en la ficha o, si no lo hay, el primer motivo calculado), cómo se ganan puntos en una línea, tu código y QR para que otros confirmen el encuentro contigo, acceso a tus mensajes con los no leídos y lo que compartes con un interruptor por tipo de dato. Al apagar algo, el servidor lo borra y deja de usarlo; tu dispositivo lo guarda por si lo vuelves a encender. "Revisar dato por dato" abre la revisión de siempre.
2. **Mensajes 1 a 1** para quedar en la sala ("¿en qué sala estás?", "te espero en la barra del café"). Privacidad primero: solo puedes escribir a quien Coincide te recomienda (las mismas 12 de "Para ti") o a quien ya has saludado, y solo si esa persona tiene encendido "Recibir mensajes" (nuevo interruptor en qué compartes, en la revisión y en el perfil; activo por defecto en el seed). Si lo apagas, tampoco puedes escribir. Se escribe desde la ficha ("Escribirle") o desde la bandeja (`#/e/:evento/mensajes`, icono junto a tu avatar con el número de no leídos), con respuestas rápidas: "¿En qué sala estás?", "¿Nos vemos en el café?", "Te veo en 5 minutos". Desde el chat se confirma el encuentro con el flujo de código de siempre. Los mensajes se guardan en `db.json` y la pantalla se actualiza por sondeo corto (1,5 s en el chat, 3 a 5 s en bandeja y sala), que funciona igual detrás del proxy de Vite y dentro del iframe de Luma.
3. **La otra persona, simulada para la demo.** Solo hay un humano (Natalia), así que los invitados del seed contestan interpretados por Claude (`server/chat.ts`) a partir de lo que han compartido, del motivo por el que os recomendamos y de su pista para encontrarle, con un "escribiendo…" de uno a tres segundos. Si no ha dejado pista, no revela dónde está y propone la barra del café. Cada respuesta lleva una marca discreta ("respuesta simulada con Claude" o "texto de respaldo") y el chat avisa de que es una simulación. Sin clave, con Claude apagado desde `#/demo` o si la API falla, las respuestas son deterministas y usan la pista de ubicación.
4. **Organizador.** El embudo añade "Conversaciones iniciadas en Coincide" y cuánta gente ha escrito, siempre agregado y sin el contenido de los mensajes.
5. **Coste.** Sonnet con `max_tokens` 160 y esfuerzo bajo; el bloque fijo de reglas y el de la persona se cachean juntos (prompt caching) y cada respuesta generada se guarda (`chatCache` en `db.json`) para que el mismo guion de demo no vuelva a pagar. Reiniciar la demo borra mensajes, encuentros y perfiles nuevos pero conserva esas respuestas.

API nueva: `GET /api/events/:code/profile/:meId`, `GET /api/events/:code/inbox/:meId`, `GET|POST /api/events/:code/chat/:meId/:otherId` y `POST /api/demo/claude` (`{ off: true }` para enseñar el modo respaldo; no se guarda).

## Novedades: después del evento

La pregunta es "¿y después del evento qué?". En el kit de Nova, de 415 relaciones, 121 nacieron en eventos; de esas 121, 85 llevan más de seis meses sin contacto y solo 19 permitirían pedir un favor. Y 109 de 200 personas dicen que pueden presentar a gente de su red (P22), pero esas presentaciones casi nunca se hacen. Coincide cierra el hueco entre el saludo y el seguimiento.

1. **Nota de voz tras el encuentro.** Al confirmar un encuentro (desde la ficha o desde el chat), la misma hoja pregunta "¿De qué habéis hablado?". Se responde con el dictado del navegador (`src/lib/speech.ts`, con el mismo respaldo a texto) o escribiendo, o se salta con "Ahora no". Claude extrae con salida estructurada (zod) un resumen de una línea, los temas y los compromisos con su dueño (tú o la otra persona: "pasarle el contacto de Marta", "revisarte el deck"). Sin Claude, reglas deterministas (verbos en primera o tercera persona). La nota se guarda en el servidor ligada al encuentro y es privada: solo la ve quien la escribió; el organizador solo ve recuentos. También se puede añadir después desde "Al día siguiente".
2. **Al día siguiente** (`#/e/:evento/despues`, desde tu perfil y desde `#/demo`). "Ayer conociste a N personas" y, por cada encuentro: qué hablasteis, los compromisos marcables como hechos, y un mensaje de seguimiento redactado por Claude que cumple tus compromisos en el propio mensaje (con huecos entre corchetes para lo que no sabe, como `[correo de Marta]`), recuerda con tacto los de la otra persona y se adapta a lo que le hace contestar (P25) y al canal. Se edita, se copia, se "envía por" LinkedIn o email si esa persona comparte su LinkedIn o su inscripción de Luma (en la demo es simulado y lo dice) o se envía de verdad por el chat de Coincide (el chat de siempre; la otra persona contesta simulada, ya en modo "día siguiente"). Además, "¿Te sirvió conocer a X?" de un toque, "Volvéis a coincidir" con eventos futuros de Luma **simulados** (marcados en la interfaz) y un recordatorio único a 60 días solo si quedan compromisos pendientes.
3. **Organizador post-evento.** En `#/luma/organizador`, la sección "Después del evento": encuentros confirmados, notas tomadas, compromisos registrados y cumplidos, seguimientos enviados (y por qué canal) y el agregado de "¿Te sirvió conocer a esta persona?". Solo recuentos, nunca el contenido de notas, compromisos ni mensajes. Incluye las cifras del kit.
4. **Puente con Nova.** Una línea al final de "Al día siguiente": quien tiene encuentro y seguimiento se puede proponer como presentación de Gravity en Nova (o invitar a Nova a quien no es miembro). El botón es simulado: no hay integración.
5. **Modo demo.** "Al día siguiente (precargado)" deja a Natalia con tres encuentros de ayer: Carla V. con su nota (cinco compromisos), Camille D. con la suya y Pilar C. sin nota, más el chat del evento con Carla. "Pasar al día siguiente" mueve a ayer lo confirmado hoy, para el recorrido en directo (también aparece como enlace en la propia pantalla con las ayudas activadas). Con las ayudas, la hoja de la nota ofrece una "Nota de ejemplo".
6. **Coste.** Sonnet, esfuerzo bajo, `max_tokens` 600 para la nota y 300 para el seguimiento, bloque de sistema fijo con prompt caching. Las extracciones (`noteCache`) y los seguimientos (`followCache`, por versión del prompt) se guardan en `db.json` y sobreviven al reinicio de la demo: el guion no vuelve a pagar. Con Claude apagado en `#/demo` se enseña siempre el respaldo.

API nueva: `POST /api/events/:code/notes` (`{ meId, otherId, text }`), `POST /api/events/:code/notes/:meId/:otherId/commitments/:cid` (`{ done }`), `GET /api/events/:code/after/:meId`, `POST /api/events/:code/followup` (`{ meId, otherId }`), `POST /api/events/:code/followup/send` (`{ meId, otherId, channel: "chat" | "LinkedIn" | "email" | "copiado", text }`), `POST /api/events/:code/rating` (`{ meId, otherId, value: "si" | "algo" | "no" }`), `POST /api/events/:code/reminder` (`{ meId, otherId, on }`) y `POST /api/demo/next-day` (`{ preload }`). `GET /api/events/:code/stats` añade `after`.

## Novedades: la sala, antes y ahora

Una sección nueva en `#/luma/organizador` (acceso directo: `#/luma/organizador/sala`, o "La sala, antes y ahora" en `#/demo`): el mapa de relaciones de la sala, dibujado en canvas sin librerías.

1. **Dos capas.** En gris fino, las relaciones que ya existían antes del evento (`relaciones.json` del kit, solo entre invitados que comparten su LinkedIn, porque la red va con el LinkedIn; de quien no ha hecho el onboarding no se dibuja ninguna). En terracota, los encuentros confirmados: más gruesos los confirmados en directo y más finos los **simulados para la demo**. El control "Antes / Ahora" pasa de una vista a otra: los enlaces terracota crecen uno tras otro (el único momento animado; con `prefers-reduced-motion` el cambio es inmediato).
2. **Agrupado por lo que busca y ofrece la gente** (`server/sala.ts`, `groupOf`): Inversión (levanta inversión o invierte), Contratar (P23 "Sí" o contratar talento), Clientes y socios, Cambio de trabajo, Cambio de sector, Aprender y mentoría (incluye conocer gente y visibilidad), "No ha contado qué busca" (quien no comparte sus respuestas) y, aparte y más tenues, los inscritos sin onboarding. Los grupos van en un anillo con un círculo de fondo suave y su etiqueta; los enlaces entre grupos se curvan hacia el centro. El layout de cada grupo es de fuerzas, se calcula en el servidor con semilla fija (sale igual en cada recarga) y no depende de los encuentros, así que nadie se mueve al confirmar uno.
3. **Privacidad primero.** Los nodos no llevan nombre ni id real (van numerados). Nuevo interruptor "Aparecer con mi nombre en el mapa de la sala" en qué compartes, en la revisión y en el perfil (`consent.mapName`, apagado por defecto); en el seed lo tienen activado Carla V., Mateo H., Pilar C., Camille D., Xavi M. y la persona de demo. Solo ellos muestran su nombre al pasar el ratón o tocar. Nunca se envía contenido de notas ni mensajes.
4. **Qué hacer.** Al lado del mapa (debajo en pantallas estrechas): "N invitados sin ningún encuentro todavía" (con onboarding hecho y ningún encuentro, "X de N", círculos vacíos en el mapa) con "Enviarles su recomendación" (**simulado**, la interfaz lo dice) o presentarlos en persona; "N encuentros han unido grupos que antes no se hablaban" (de grupos distintos y ninguno de los dos conocía a nadie del grupo del otro), con los pares de grupos; y quién hace de puente (sus encuentros llegan a dos o más grupos distintos del suyo y alguno abre un grupo nuevo; anillo terracota).
5. **Accesible.** El canvas lleva un texto alternativo con el resumen de la vista, la cifra principal se anuncia al cambiar de vista y "Ver el mapa como tabla" da los mismos datos por grupo.
6. **Encuentros simulados.** Hoy solo Natalia confirma encuentros de verdad, así que el estado inicial de la demo trae 28 encuentros simulados entre otros invitados del seed (`simulateMeetings` en `server/sala.ts`): solo parejas que `encaje.ts` recomienda a alguno de los dos (entre sus 12), elegidas por puntuación con un azar fijo, como mucho 3 por persona y con algo de prioridad para quien aún no ha saludado a nadie. Van en `db.meetings` con `simulated: true`, los añade el servidor al cargar y al reiniciar la demo, y suman puntos a esas personas. **En el embudo sí cuentan** y se dice ("1 en directo y 28 simulados para la demo"); en "Después del evento" no, porque no tienen notas, seguimientos ni valoraciones (la sección solo usa los confirmados en directo y lo dice). La persona de demo entra en la sala del organizador en cuanto tiene un encuentro.

API nueva: `GET /api/events/:code/map` (grupos, nodos con posición local, enlaces de antes y de ahora, y el resumen con las cifras). `GET /api/events/:code/stats` añade `meetingsSimulated` y `live`.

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
| Ficha, frase para saludar y "Escribirle" | `#/e/nova-claude/R037` (Carla V.) |
| Chat con Carla: "¿En qué sala estás?" y confirmar el encuentro desde el chat | `#/e/nova-claude/chat/R037` |
| Tu perfil: puntos, encuentros, código y QR, lo que compartes | `#/e/nova-claude/perfil` |
| Bandeja de mensajes | `#/e/nova-claude/mensajes` |
| Nota tras el encuentro ("¿De qué habéis hablado?") | al confirmar el encuentro en la ficha o en el chat |
| Al día siguiente, precargado | `#/demo` → "Al día siguiente (precargado)", o `#/e/nova-claude/despues` |
| Organizador (con conversaciones iniciadas y después del evento) | `#/luma/organizador` |
| La sala, antes y ahora (cierre) | `#/luma/organizador/sala`, o `#/demo` → "La sala, antes y ahora" |

Guion sugerido: en la ficha de Carla, "Escribirle"; toca la respuesta rápida "¿En qué sala estás?" y espera a que conteste (te dirá que está junto a la mesa del café, con su blazer azul marino); "Te veo en 5 minutos"; "Confirmar encuentro" en la cabecera del chat e introduce su código (visible con las ayudas de presentación); termina en tu perfil (10 puntos y el encuentro con su porqué) y en el organizador (1 conversación, 1 encuentro). 

Cierre "al día siguiente": nada más confirmar con Carla, la hoja pregunta "¿De qué habéis hablado?"; dicta (o toca "Nota de ejemplo") y "Guardar nota": salen el resumen, los temas y los cinco compromisos. Después, en `#/demo`, "Pasar al día siguiente": "Ayer conociste a 1 persona", con el mensaje para Carla ya redactado (le pasa el contacto de Marta y el deck, le recuerda la revisión y la presentación, y el pádel). Marca un compromiso, toca "Sí" en "¿Te sirvió conocer a Carla?", "Enviar por el chat" y "Ver conversación": Carla contesta. Termina en el organizador, sección "Después del evento", con las cifras del kit. Si vas justo de tiempo, salta directamente con "Al día siguiente (precargado)".

Cierre de la demo en el organizador: después de confirmar el encuentro con Carla, abre "La sala, antes y ahora". En "Antes" se ve la sala como llega: grupos por lo que buscan, pocas relaciones previas y "Clientes y socios" sin ninguna. Pasa a "Ahora": aparecen los encuentros en terracota (el de Natalia con Carla, más grueso, y los simulados, marcados en la leyenda) y a la derecha las tres lecturas: cuántos siguen sin encuentro (con la acción sugerida), cuántos encuentros han unido grupos que no se hablaban y quién hace de puente. Pasa el ratón por un punto: casi todos son "Invitado sin nombre"; Carla, Mateo o Pilar salen con su nombre porque lo han elegido.

Para enseñar el respaldo, apaga "Usar Claude" en `#/demo` y escribe a alguien sin pista, como Íñigo S. (`#/e/nova-claude/chat/R106`).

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
| Encuentros confirmados | Los que se confirman en la demo y 28 **simulados** entre otros invitados (`server/sala.ts`, parejas con buen encaje según `encaje.ts`), marcados con `simulated: true`, en la leyenda del mapa y en el embudo |
| Quién aparece con su nombre en el mapa de la sala | Sintético: cinco invitados del seed (`MAP_NAME` en `build_seed.py`) y la persona de demo |
| Mensajes | Los que escribe la persona de demo; las respuestas de los demás son simuladas (Claude o reglas) y se marcan |
| Notas, compromisos, seguimientos y valoraciones | Los que crea la persona de demo; el estado "al día siguiente" precargado (tres encuentros de Natalia, dos notas y el chat con Carla) es sintético |
| Eventos futuros de Luma ("Volvéis a coincidir") | Simulados (`server/after.ts`): cuatro eventos inventados y quién va a cada uno, fijo para Natalia y Carla y por hash para el resto |
| Cifras de "después del evento" (415, 121, 85, 19; 109 de 200) | Kit (relaciones y P22) |

Tras cambiar los datos, sube `SEED_VERSION` en `build_seed.py` para que el servidor recargue. `POST /api/reset-demo` (o el botón de `#/demo`) vuelve al estado inicial (sin perfiles nuevos, encuentros en directo, mensajes, notas, seguimientos ni valoraciones, con los encuentros simulados del mapa) y conserva los textos y respuestas de Claude ya generados. Al subir `SEED_VERSION` también se conservan esas cachés.

## Qué hay

- `src/screens/Onboarding.tsx`: qué compartes, conversación con voz (`src/lib/speech.ts`), revisión con interruptor por dato y añadir cosas personales a mano.
- `src/screens/EventScreen.tsx`: la sala, la ficha (por qué, cómo encontrarle, motivos con sus puntos) y la confirmación del encuentro con código o QR.
- `src/screens/LumaMock.tsx`: maqueta de Luma (página del evento con el bloque y el panel; organizador con métricas).
- `src/screens/Profile.tsx`: tu perfil. `src/screens/Messages.tsx`: bandeja y chat 1 a 1. `src/components/Meet.tsx`: tu código con QR y la confirmación del encuentro (compartidos por la ficha y el chat).
- `src/screens/After.tsx`: al día siguiente. `src/components/Note.tsx`: la nota tras el encuentro y la lista de compromisos.
- `src/screens/DemoHub.tsx`: modo demo.
- `server/sala.ts`: grupos, encuentros simulados, layout y cifras del mapa de la sala. `src/components/SalaMap.tsx`: el canvas (anillo de grupos, transición Antes / Ahora, nombres al pasar). La sección está en `src/screens/LumaMock.tsx` (`Sala`).
- `src/lib/match.ts`: coincidencias personales (Sergio). `server/encaje.ts`: motivos profesionales y puntuación total.
- `server/claude.ts`: conversación y redacción con Claude, con reglas de respaldo. `server/ask.ts`: chat "Pregúntale a Coincide". `server/chat.ts`: respuestas simuladas de la otra persona en los mensajes. `server/after.ts`: extracción de la nota, mensaje de seguimiento (Claude y respaldo) y eventos futuros simulados.
- `server/index.ts`: API Express con almacenamiento en `server/data/db.json` (se crea a partir de `seed.json`).

Es una maqueta: no está conectada a Luma ni a LinkedIn. La activación del plug-in y el correo están simulados; su estado se guarda en `localStorage`.
