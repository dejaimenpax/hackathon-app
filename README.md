# Coincide

Web app estilo iOS para eventos profesionales. Da a cada asistente un motivo personal para hablar con otro: el mismo evento el mismo año, el mismo Erasmus, la misma ciudad. Nunca se muestra el puesto ni la empresa.

Modelo de negocio: B2B, el organizador paga por tenerlo en su evento.

## Arrancar

```bash
npm install
cp .env.example .env   # opcional: pon ANTHROPIC_API_KEY para usar Claude
npm run dev
```

- Web: http://localhost:5173 (también en la IP de tu red, para abrirla desde el móvil)
- API: http://localhost:8787
- `npm test`: test del matching (las coincidencias raras pesan más) y de las reglas por fase y el intercambio de contacto.

Sin clave de Claude todo funciona con reglas. Con clave, Claude (`claude-opus-5-5`, configurable con `CLAUDE_MODEL`) saca facts de lo que cuenta la persona o de su CV/LinkedIn en PDF, busca gente en «Pregúntale a Coincide» y propone cómo romper el hielo.

Para levantar una segunda copia sin pisar la primera (otros puertos y otra base): configuración `coincide-alt` de `.claude/launch.json` (web 5183, API 8797, `server/data/db-alt.json`).

## Flujo

Luma (bloque de Coincide) → bienvenida y permiso → **«Esto es lo que usaremos»**: lo que ya sabemos del registro viene activado; se quita con la X (se borra) y «Vale» → → **una persona propuesta** con foto, nombre y una pista → Buscar → la otra persona recibe un aviso y acepta → chat con todo lo que compartís y sugerencia para saludar → «Ya estamos juntos»: uno ve un código de 4 cifras y el otro lo introduce → +10 puntos a cada uno.

Quien llega sin datos (o sin nombre de Luma) pasa por nombre y **«Cuéntame»**: subir CV o LinkedIn en PDF, pegar portfolio/GitHub, hablar hasta 90 s o escribir; Claude saca los facts (activados, se quitan tocando) y se repregunta el año si falta; «Ver a quién conocer» va directo a la propuesta. En inicio, la tarjeta opcional **«Mejora tus coincidencias»** abre «Cuéntame» y los temas que comparte la sala. «Editar mis facts» (menú) permite revisarlo todo.

- **Puntos e insignias.** +10 por encuentro confirmado, una vez por pareja; nunca bajan. Con 30 se entra en el sorteo del organizador. Insignias visibles para los demás: «Primer encuentro» (1) y «Buen conector» (3). Los puntos solo los ve su dueño. No hay ranking ni valoraciones.
- **«Ahora no»** no se le muestra al que buscó: se le ofrece otra persona.
- **Perfiles del seed** sin sesión abierta aceptan solos a los ~4 s, responden una vez en el chat y enseñan su código en pantalla; todo marcado como simulado.

## Antes y después del evento

El evento tiene una fase, **antes**, **durante** o **después**, que guarda el servidor y que cambia el organizador en la maqueta (`#/luma/organizador`, «Fase del evento», marcado como control de demo). El servidor hace cumplir cada fase (`src/lib/phase.ts`): por ejemplo, validar un código fuera de «durante» devuelve 403. «Reiniciar la demo» vuelve a «antes» y borra todo lo nuevo.

- **Antes, sin apuntarse.** En el selector de la maqueta, **Pablo Herrero** o **Irene Valdés** (o «Visitante sin apuntar»): hasta que envían el formulario, la página de Luma muestra la tarjeta «Inscripción» con «Inscribirme», que lleva al formulario que se rellena solo; al terminarlo pasan a «Estás dentro» (se recuerda en el navegador y «Reiniciar la demo» lo borra). El bloque de Coincide enseña datos agregados reales de la sala (temas que comparten al menos 2 personas) y una prueba: marca hasta 4 cosas (ciudad, afición, estudios, evento) y ve «Al menos N personas que van comparten algo contigo». Sin nombres, fotos ni pistas. Lo marcado se guarda solo en el navegador. «Apuntarme» lleva al formulario de inscripción de la maqueta, que se rellena solo (Pablo o Irene) e incluye lo marcado en la prueba; al entrar y dar permiso, todo pasa a su borrador (lo de la prueba, como «De tu prueba», sin duplicar lo que ya salía de la inscripción).
- **Antes, apuntado.** «También va a ir»: una sola persona con foto, nombre y pista. «Buscar» → la otra acepta → chat con lo que compartís para quedar en el evento. Como máximo una pareja por persona; sin «Pregúntale a Coincide», sin código ni puntos. Al empezar el evento la pareja ya aparece conectada y puede validar el encuentro.
- **Confirmación del día antes.** Aviso en la app y vista previa de correo simulada en la página de Luma: «¿Confirmas que vas?», con cuántas personas que van comparten algo contigo y tu pareja. «No puedo ir» pide confirmación, libera la plaza, deja de aparecer en propuestas y avisa a la pareja, que puede buscar a otra persona.
- **Después.** Sin propuestas nuevas ni códigos; los chats siguen abiertos. Resumen «Conociste a N personas» (o, si no validó ningún encuentro, las personas con las que conectó, sin reproches). En cada chat, «Compartir contacto» (LinkedIn, Instagram o teléfono): el del otro solo se ve cuando los dos han compartido, se puede retirar y se borra con «Borrar mis datos». **Próximo evento** del organizador (ficticio, marcado como simulado): «Me apunto» y quién de tus conocidos va, solo de quienes aceptan que se vea.
- **Informe del organizador.** En la maqueta, datos agregados: apuntados, confirmados, bajas, parejas de antes, encuentros validados, intercambios de contacto y apuntados al siguiente. Sin nombres. No hay check-in en la puerta: «confirmado» no significa que asistiera.

Es una hipótesis: no hemos medido que esto aumente la asistencia.

## Privacidad

- Sin aceptar el permiso no se usa ni se muestra ningún dato. La fecha del consentimiento se guarda en el servidor.
- El borrador no lo ve nadie; lo no activado se borra al confirmar.
- Propuestas, pistas y coincidencias se calculan en el servidor. Antes de la aceptación mutua el navegador solo recibe foto, nombre, pista e insignias de otra persona. A Claude, en el chat de búsqueda, solo le llega la pista, no los facts del otro.
- Cada perfil tiene un token secreto (cabecera `x-token`) que se exige para editar, buscar, responder, chatear y validar códigos. Un chat solo lo leen sus dos participantes. Editar el perfil no toca puntos, conexiones ni datos internos.
- Las sugerencias del onboarding y las estadísticas del organizador son agregadas (temas que comparten al menos 2 personas, sin nombres).
- «Borrar mis datos» elimina el perfil, sus solicitudes, chats y contactos compartidos.
- La prueba sin apuntarse no devuelve nada que identifique a nadie: solo una cifra; por debajo de 3 da 0 y el resto se redondea hacia abajo a tramos (3, 5, 10, 20…), para que cambiar las opciones una y otra vez no señale a nadie.
- Los contactos se validan (formato de LinkedIn, Instagram o teléfono), no se registran en logs ni se envían a Claude, y el servidor no envía el del otro hasta que los dos han compartido. En la demo, solo contactos inventados.

## Qué hay

- `server/index.ts`: API Express. Almacenamiento en `server/data/db.json` (se crea desde `seed.json`). `POST /api/reset-demo` lo devuelve al estado inicial, incluidas solicitudes, chats y puntos.
- `server/claude.ts`: extracción de facts (texto, dictado o PDF; el archivo no se guarda) y frase para saludar. `server/ask.ts`: «Pregúntale a Coincide».
- `src/lib/match.ts`: matching. Mismo evento y mismo año pesa más; cada coincidencia se pondera por cuántos asistentes la comparten (tipo IDF). `hintFor` genera la pista.
- `src/screens/`: `Start.tsx` (bienvenida y borrador), `Onboarding.tsx`, `EventScreen.tsx` (propuesta, avisos, conocidos), `Chat.tsx` (chat y encuentro), `LumaMock.tsx`.

## Demo con dos dispositivos

Guion completo (antes → durante → después), con el presentador (Sergio) y Lucía:

1. Botón «Reiniciar demo» (abajo a la izquierda en cualquier vista de la maqueta): borra todo en el servidor y en este navegador, deja la fase en «Antes» y Pablo/Irene vuelven a «Inscribirme».
2. *(Opcional)* En `#/luma`, «Visitante sin apuntar»: enseña los datos de la sala, marca un par de cosas → «Ver cuántos coinciden conmigo» → «Apuntarme» → formulario automático («Rellenar todo») → «Entrar como Pablo» → Coincide → «Acepto y empiezo»: el borrador junta inscripción, LinkedIn, GitHub y prueba. Vuelve a elegir **Sergio González** en el selector para seguir.
3. **Móvil:** `http://<ip-del-portátil>:5173/#/luma`, **Lucía Ortega** → bloque de Coincide → «Acepto y empiezo». Déjalo abierto.
4. **Portátil:** `#/luma`, Sergio → bloque de Coincide → «Acepto y empiezo» → «Vale». Sale **«También va a ir: Lucía»** → Buscar → Lucía acepta en el móvil → chat con lo que compartís. «Sí, voy» en el aviso «¿Confirmas que vas?».
5. Organizador → Fase **«Durante»**. Lucía ya aparece como conexión: chat → «Ya estamos juntos» → código → +10 a cada uno.
6. Organizador → Fase **«Después»**. Sergio ve «Conociste a 1 persona» y el próximo evento («Lucía ya va») → «Me apunto». En el chat, cada uno comparte un contacto inventado: solo al compartir los dos aparece el del otro.
7. Organizador: el informe con las cifras agregadas.

Detalle de la parte «durante»:

1. Antes de empezar: en `#/luma/organizador`, «Reiniciar la demo».
2. **Móvil (segundo perfil):** abre `http://<ip-del-portátil>:5173/#/luma`, elige **Lucía Ortega** en el selector de arriba («Entrar como»), pulsa el bloque de Coincide y «Acepto y empiezo». Deja la app abierta: ya está lista y esperando.
   - Con dos ventanas en el mismo ordenador: la segunda tiene que ser privada (la sesión va en `localStorage`).
3. **Portátil (presentador, Sergio González):** `#/luma` → bloque de Coincide → bienvenida → «Esto es lo que usaremos» → «Vale» (no quites **Erasmus en Bolonia**). La primera propuesta es Lucía: «Compartís algo de Bolonia».
4. Buscar → a Lucía le salta el aviso en el móvil → Aceptar → los dos ven «Los dos hicisteis Erasmus en Bolonia en 2016» y el resto → chat → «Ya estamos juntos» → código → +10 en los dos.
5. Si el móvil no está abierto, Lucía acepta sola (respuesta simulada) y su código aparece en pantalla marcado como demo. Después, si Sergio comparte su contacto, ella responde con un LinkedIn inventado marcado como simulado.

Nota: leer un PDF necesita clave de Claude; sin ella, la app pide pegar el texto. El dictado por voz necesita contexto seguro. En el móvil por `http://<ip>` no lo es, así que el botón del micrófono no aparece; en el portátil (`localhost`) sí.

## Datos de demo

37 personas del kit de Nova. Sus facts de origen, sitios donde vivieron y algunas aficiones están sacados de su trayectoria, cambios recientes, respuestas e historial (`scripts/nova_facts.py`, marcados como `dataset`). El kit no trae eventos concretos, así que **los eventos y parte de las aficiones son sintéticos** (`sintetico`). Las fotos son de randomuser.me. Sus consentimientos son simulados.

Lucía y alrededor de un tercio de los perfiles del seed ya están apuntados al próximo evento y dejan que lo vean sus conocidos (simulado).

Perfiles de demo (`DEMO_ME` y `DEMO_GUEST` en `scripts/nova_facts.py`): el presentador empieza sin permiso y con sus datos como borrador; Lucía ya está lista. **Pablo Herrero** (`DEMO_REGISTRANT`, ficticio) es una persona inscrita en Luma: tiene las respuestas del formulario de inscripción y un LinkedIn y un GitHub **simulados** a partir de sus URL (no se descarga nada; LinkedIn no permite leer perfiles por URL). Al pulsar «Acepto», `server/registration.ts` convierte eso en su borrador: LinkedIn se traduce tal cual (estudios, ciudades con año, voluntariados; nunca cargos ni empresas) y Claude saca facts de las respuestas libres y de los repos de GitHub, cada uno marcado con su origen. Sin clave, se usan reglas. **Irene Valdés** (`DEMO_REGISTRANT_2`, ficticia) es otra inscrita afín a Pablo (Erasmus en Helsinki 2013, HackUPC 2015, Transvulcania, trail, Picos de Europa): para probar el flujo real en dos dispositivos, uno entra como Pablo y otro como Irene; al aceptar los dos, cada uno es la primera propuesta del otro. Tras cambiar los datos: `npm run seed` y sube `seedVersion` en `build_seed.py`.

## Maqueta de Luma

Pestaña **Inscripción** (`#/luma/inscripcion`, `src/screens/LumaSignup.tsx`): el formulario de inscripción de Pablo o Irene se rellena campo a campo con «Avanzar» (o «Rellenar todo»), seguido de lo que se sabría de su LinkedIn y su GitHub. Cada dato dice si Coincide lo usa, solo una parte (ciudad y año de un trabajo) o no lo usa (contacto, trabajo, datos para el organizador). Al final, «Entrar como…» lleva a la página del evento con esa persona.

- `#/luma`: página del evento con el bloque de Coincide (la misma propuesta y su pista). El selector «Entrar como» simula la cuenta de Luma con la que entras.
- `#/luma/organizador`: activación, datos agregados de la sala, encuentros confirmados, personas en el sorteo, premio y reinicio de la demo.

Es una maqueta: no está conectada a Luma y el organizador no tiene login. Siguiente paso: integración con calendario.
