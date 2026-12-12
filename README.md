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

- `src/screens/Onboarding.tsx`: onboarding de 7 pasos (nombre + foto, sitios, eventos con año, aficiones y viajes, texto libre con Claude, revisión con interruptor por fact).
- `src/screens/EventScreen.tsx`: lista de asistentes ordenada por coincidencias, ficha de cada persona y sugerencia para saludar.
- `src/lib/match.ts`: el matching. Mismo evento y mismo año pesa más ("Los dos estuvisteis en el Mutua Madrid Open 2022"); también cruza origen, sitios vividos y viajes.
- `server/`: API Express con almacenamiento en `server/data/db.json` (se crea a partir de `seed.json`). `POST /api/reset-demo` lo devuelve al estado inicial.
- `scripts/build_seed.py`: genera 36 asistentes de demo a partir del kit de Nova (`npm run seed`).

## Datos de demo

37 personas del kit de Nova. Sus facts de origen, sitios donde vivieron y algunas aficiones están sacados de su trayectoria, cambios recientes, respuestas e historial (`scripts/nova_facts.py`, marcados como `dataset`). El kit no trae eventos concretos, así que **los eventos y parte de las aficiones son sintéticos** (`sintetico`). Las fotos son de randomuser.me.

La demo entra directamente con el perfil del presentador (`DEMO_ME` en `scripts/nova_facts.py`). Tras cambiar los datos, `npm run seed` y sube `seedVersion` en `build_seed.py` para que el servidor recargue.

## Coincide headless: Luma, Eventbrite y Meetup

Un motor y varias plataformas. Cada una tiene tres vistas: `#/luma`, `#/luma/onboarding` y `#/luma/organizador` (igual con `eventbrite` y `meetup`).

- **API:** `GET /api/events/:code/matches/:id` devuelve las coincidencias listas para pintar. Es de demo: no pide autenticación.
- **Plataformas:** `src/hosts/`. Cada página de evento pinta esa respuesta con su diseño. Para añadir otra: una entrada en `hosts.ts`, su página y su ruta en `main.tsx`.
- **Tema:** Coincide embebido (`?embed=luma`) toma color, letra y esquinas de la plataforma con los bloques `[data-host]` de `styles.css`. El color propio de Coincide es `--brand`.

Son maquetas: no están conectadas a ninguna plataforma. La activación del organizador está simulada y se guarda en `localStorage`.

### Onboarding por chat (`#/<plataforma>/onboarding`)

Permiso para compartir datos, charla con Claude (texto o voz) y resumen que la persona revisa antes de guardar. En cada turno, `POST /api/events/:code/onboard` devuelve la respuesta, el perfil completo actualizado, los fun facts y `done` cuando Claude decide terminar (máximo 8 respuestas).

- La voz la transcribe el navegador (Chrome o Safari, en localhost o https). Claude recibe solo el texto.
- Guardar sustituye el perfil de demo. Para recuperarlo: enlace "restaurar el perfil de demo" al final de la pantalla de permiso.
- El nombre viene del perfil de demo; no se lee nada real de las plataformas ni de LinkedIn.

## Después de hablar: código, nota, puntos y perfil

Idea de la rama `jaime`, adaptada: aquí no hay cargos, y todo toma el tema de cada plataforma.

1. **Código.** En la ficha de alguien, "Ya hemos hablado" pide las 4 cifras que esa persona tiene en su perfil. Tras 5 fallos hay que esperar un minuto.
2. **Charla con la IA** (`#/e/:code/hablado/:id`, `server/debrief.ts`). Por texto o voz, cuenta de qué habéis hablado y en qué habéis quedado. Claude saca la nota y los próximos pasos con responsable y fecha, y termina la charla. No se guarda nada hasta que la persona lo revisa.
3. **Pasos compartidos.** Al guardar, los pasos que le tocan a la otra persona o a los dos aparecen también en su perfil, escritos para ella, y se le recuerdan el día que toca. El resumen no se comparte. Si no es verdad, puede eliminarlos: dejan de recordarse a los dos y quien los apuntó ve que se han eliminado.
4. **Recordatorios.** El día que toca, salen en la sala, en el perfil y en el bloque de cada plataforma. Aún no se envían por correo ni como aviso al móvil.
5. **Puntos.** 10 para cada uno al confirmar, 5 por contar de qué hablasteis y 5 por cumplir al menos un paso con esa persona.
6. **Perfil** (`#/e/:code/perfil`). Puntos, tu código, lo pendiente y la gente con la que has hablado.
7. **Editar facts con un chat** (`#/e/:code/facts`). Desde el perfil, le dices a Claude qué añadir, corregir, quitar u ocultar. Revisas la lista y guardas; hasta entonces nadie ve los cambios.
8. **Perfil completo** (`src/lib/complete.ts`). La barra suma nueve facetas hasta 100: estudios, trabajo, fun facts (hasta tres) y hobbies (15 cada una), temas que te interesan, eventos y ciudades donde has vivido (10), viajes y origen (5). Debajo da ejemplos de qué contar. Sitios, eventos y viajes sin año valen dos tercios. Del trabajo se guarda dónde, nunca el cargo. Claude recibe lo que falta y lleva la charla hacia ahí. Lo que la persona prefiere no contar no se vuelve a preguntar (se recuerda en su dispositivo), y antes de terminar Claude pregunta si quiere añadir algo más.
9. **Encontrar a alguien en la sala** (idea de la rama `ernesto2604`). "Buscar a…" manda un aviso; si la otra persona acepta, os decís por chat dónde estáis, y "Ya estamos juntos" lo marca en los dos móviles. El código no se pide hasta pulsar "Ya hemos hablado". Un "ahora no" no se le cuenta a quien buscaba. Los avisos caducan a los 10 minutos y se puede apagar que te busquen. Los asistentes de demo aceptan solos y contestan con Claude a lo que les dices (si vienes, te esperan; si dices dónde estás, van ellos), con reglas de respaldo y marcado como simulado. No hay localización automática.
10. **Escenarios** (`#/demo`, idea de la rama `jaime`). Ocho momentos para enseñar la demo en Luma, Eventbrite o Meetup. Al entrar en uno, tu perfil, tus conversaciones y tus búsquedas se guardan aparte; "Volver a lo mío" los recupera y descarta lo hecho en el escenario.
11. **Panel de quien organiza** (`#/luma/organizador`, idea de la rama `jaime`). Mapa de la sala (antes, con Coincide, ya han hablado), qué hacer ahora, mejor hora, temas y lo que queda después. `GET /api/events/:code/insights` devuelve solo recuentos, sin nombres ni ids, y ningún tema con menos de 3 personas. **Real:** perfiles de la sala, coincidencias, relaciones previas (kit de Nova, `server/data/known.json`) y los encuentros confirmados en la demo. **Simulado y marcado en pantalla:** unos 30 encuentros entre asistentes de demo, con su hora, notas y pasos; se calculan al vuelo con azar fijo y no se guardan. El aviso a quien no ha hablado con nadie no se envía.
12. **Encontraros con dos móviles** (`#/demo`). Un móvil entra como Sergio y otro como Clara, contra el mismo servidor. Los mensajes y el código son reales: Clara deja de contestar sola mientras dura. Sin autenticación, solo para la demo.
13. **Antes de apuntarse** (`#/luma/antes`, idea de la rama `ernesto2604`). Quien mira el evento sin estar apuntado marca lo que va con él y ve cuánta gente de la que va lo comparte. `GET` y `POST /api/events/:code/preview` devuelven solo recuentos: temas con 3 personas o más y totales redondeados hacia abajo, sin nombres, fotos ni cargos. El sector sale de los datos del kit de Nova. Lo marcado se queda en la pestaña hasta apuntarse y dar permiso; entonces pasa al perfil, menos el sector. La inscripción es simulada.

API: `GET /api/events/:code/people/:meId`, `POST .../people/:meId/:otherId` (`{ pin }`), `POST .../debrief`, `PUT .../note` `PATCH .../steps/:stepId` y `DELETE .../steps/:stepId` (solo pasos apuntados por la otra persona). Código en `server/people.ts`.

Solo para la demo: la ficha enseña el código de los asistentes simulados, y al final del perfil se puede saltar al día del siguiente recordatorio o borrar las conversaciones. **Antes de usarlo con gente real hace falta inicio de sesión:** hoy la API no comprueba quién pregunta, así que las notas y los códigos no están protegidos.
