# Día Uno

Una simulación online de **tu primer día de trabajo**, en grupo, para procesos de selección. Los candidatos que aspiran a la misma empresa entran en un canal de equipo, reciben un encargo con plazo (3 horas simuladas) y van llegando interrupciones: la responsable pide ayuda, el cliente escribe enfadado, cambian los requisitos. Al cerrar el día:

- **La empresa** (quien paga) recibe un informe por candidato con notas en seis dimensiones parecidas a las de una evaluación tipo Radar (impulso, liderazgo, resolución de problemas, adaptabilidad, comunicación, colaboración), con **citas literales del canal comprobadas una a una contra el registro** y una recomendación.
- **Cada candidato** recibe su cohorte: con quién merece la pena seguir en contacto, por qué (un momento concreto de la sesión más lo que tenéis en común según el dataset) y un borrador de mensaje. Networking con prueba de trabajo.

Hecho para el hackathon «Reinventing Networking in the AI Era» (Claude Community × Nova, Madrid, diciembre de 2026).

## Arrancar

Requisitos: Node 22 o superior.

```bash
npm install
cp .env.example .env      # y pon ANTHROPIC_API_KEY (y ANTHROPIC_WORKSPACE_ID si tu clave es de usuario sk-ant-usr)
npm run dev               # API en http://localhost:8788 y web en http://localhost:5174
```

Sin clave (o con `DIA_UNO_RESPALDO=1`) todo funciona en **modo respaldo**: escenario, respuestas de los candidatos, PNJ e informes salen de guiones y reglas deterministas. La interfaz marca de forma discreta cada contenido con «Claude» o «respaldo», y la cabecera dice si Claude está activo y cuánto se ha gastado.

Comprobaciones: `npx tsc --noEmit` y `npm run build`. Para servir la versión compilada: `npm run build && npm start` (la API sirve también `dist/` en el puerto 8788).

## Cómo funciona

| Pieza | Dónde | Modelo |
|---|---|---|
| Escenario (cultura, proyecto, cliente, entregable, guion de 7-8 eventos) | `server/escenario.ts` | `claude-sonnet-5-5`, salida estructurada con zod |
| Candidatos-agente y PNJ (Pepa, el cliente), con streaming | `server/sala.ts` | `claude-haiku-5-5`, sin razonamiento, máx. 160 tokens por mensaje |
| Informe para la empresa | `server/informe.ts` | `claude-opus-5-5`, esfuerzo bajo, salida estructurada |
| Cohortes y borradores de mensaje | `server/informe.ts` | `claude-sonnet-5-5` |
| Respaldo sin modelo | `server/respaldo.ts`, `server/informe.ts` | reglas |

- **Estado en el servidor.** Cada sala vive en memoria del servidor (reloj, guion, mensajes, borrador) y se difunde por SSE (`/api/salas/:id/eventos`). Por eso abrirla a varios candidatos humanos solo requiere identificar a cada uno al conectarse: es el siguiente paso, no un rediseño.
- **Reloj comprimido.** 3 horas (09:00-12:00) en `DURACION_REAL_MIN` minutos reales (9 por defecto). El presentador puede pausar y «saltar al siguiente evento».
- **Orquestador de turnos.** Cada evento o mensaje humano es un disparo. El orquestador elige 1-3 candidatos (primero los mencionados por su nombre; después quien no ha hablado hace poco, ha hablado menos y está más cómodo tomando la palabra según su respuesta P15), los hace hablar de uno en uno, permite como mucho una réplica entre candidatos y descarta lo pendiente cuando llega un evento nuevo. Si el humano nombra a Pepa o al cliente, contesta ese PNJ. Topes: `MAX_MENSAJES_AGENTES` (36) y 8 mensajes de PNJ por sala; si el canal lleva 35 s en silencio, un candidato comenta cómo va (5 veces como mucho).
- **Agentes fieles a su fila del dataset.** El prompt de cada candidato lleva su rol, seniority, años, formación, trayectoria, últimos puestos (historial_laboral), situación, reto y una frase suya como muestra de tono; su comodidad con el networking (P15) modula lo lanzado que es, y quien respondió en inglés escribe un español más sencillo.
- **Prompt caching.** El bloque común (reglas, escenario y equipo, unos 1.300 tokens) es idéntico para todos los agentes de una sala y lleva `cache_control`; el perfil y el canal van detrás. En las pruebas cada llamada de agente leía esos ~1.300 tokens de caché. La sala muestra los tokens leídos de caché.
- **Turnos que se pueden pasar.** Un agente que no tiene nada nuevo que aportar responde «PASO» y no publica nada (se espera a las primeras letras del streaming para no enseñarlo). Los mensajes se cortan en la última frase completa si llegan al tope de tokens.
- **Citas verificadas.** Cada cita del informe se busca (normalizada) en los mensajes de esa persona. Si aparece, se muestra con su hora y «comprobada en el canal»; si no, se marca «no literal».
- **Señales objetivas sin modelo.** Mensajes, eventos respondidos, reacción media y menciones, calculadas del registro, junto a la nota del modelo.
- **Conexiones con datos reales.** Para cada par de la sala se calculan empresas objetivo en común (P26), ciudad, qué ofrece uno (P22) frente a lo que busca el otro (P10) y si los perfiles son complementarios. Claude escribe el porqué y el borrador a partir de eso y de lo que pasó en la sesión, sin inventar datos personales.

## Rutas (sirven también como red de seguridad de la demo)

| URL | Qué abre |
|---|---|
| `/empresa/E008` | Vista empresa con Lumio y su cohorte real |
| `/empresa/E008?sala=<id>` | La misma vista con el escenario generado de esa sala |
| `/sala/<id>` | La sala en directo |
| `/demo?minuto=120` | Copia la sesión de ejemplo hasta las 11:00 y abre una sala en pausa lista para seguir **en directo** |
| `/sala/demo` | La sesión de ejemplo completa (solo lectura) |
| `/informe/demo` · `/informe/demo?vista=candidatos&c=R183` | Informes de la sesión de ejemplo |
| `/negocio` | Valor de negocio con cifras del dataset |

Añadir `?captura=1` a una sala la carga sin SSE (para capturas con Chrome headless). La sesión de ejemplo está en `server/data/demo-sesion.json` y es una ejecución real de la app con Claude (Lumio, Customer Success Manager, con Camille D., Jordi R. y Rubén C.); costó 0,19 $ en 38 llamadas. Se regenera con `python -I scripts/grabar_demo.py --guardar` (con `PAUSA_SIN_PUBLICO_S=0`, porque el script no abre la sala en un navegador) o cerrando cualquier sala y llamando a `POST /api/salas/<id>/guardar-demo`. Lo único retocado a mano en el fichero fue quitar el prefijo «Nombre (empresa):» de un mensaje del cliente, limpieza que ahora hace el código.

Para no gastar sin querer, una sala en curso se pausa sola si nadie la tiene abierta durante 60 s (`PAUSA_SIN_PUBLICO_S`).

## Guion de demo (5 minutos)

Antes: `npm run dev`, abrir `http://localhost:5174/empresa/E008` y escribir tu nombre en «Tu nombre en la sala». Tener abierta en otra pestaña `http://localhost:5174/demo?minuto=120` por si algo falla.

1. **(0:00-0:45) El problema.** Pestaña Negocio (`/negocio`): «32 de 200 personas contratan ahora o en seis meses y no saben distinguir a quien hace números de quien lo pone en el perfil (R151). Y quienes aspiran a la misma empresa no se conocen: en Lumio son 11 y solo hay 3 relaciones de 55 posibles».
2. **(0:45-1:30) La empresa configura.** Pestaña Empresa, Lumio. Elegir «Customer Success Manager»: se preseleccionan Camille D., Jordi R. y Amparo T., personas reales del dataset que quieren entrar en Lumio (se pueden cambiar en la tabla). «Generar el primer día»: Claude escribe cultura (marcada como generada), cliente, entregable y guion. «Abrir la sala».
3. **(1:30-3:30) El primer día.** «Empezar el día». Pepa da la bienvenida y los candidatos-agente reaccionan en streaming, cada uno con su voz. Escribe tú: «Propongo repartirnos: Camille, tú respondes a la clienta; Jordi, el diagnóstico; yo junto todo en el borrador». Pulsa «Siguiente» para traer a la clienta enfadada y contéstale nombrándola («Marta, soy …, desde hoy soy tu responsable…»): responde ella. Otro «Siguiente»: cambio de requisitos, aparece marcado como nuevo en el entregable. Pega dos líneas en el borrador y desliza para entregar.
4. **(3:30-4:30) Los informes.** «Cerrar el día y evaluar» (unos 30-60 s; mientras, explica que cada cita se comprueba contra el registro). Si tarda, abre `/informe/demo`. Para la empresa: tabla comparativa, detalle con citas y su hora, señales medidas. Para los candidatos: la cohorte de Camille con el porqué y el borrador.
5. **(4:30-5:00) Cierre.** Quién paga (la empresa, por proceso), por qué ahora (CV y mensajes hechos con IA; un equipo de práctica cuesta céntimos: la sesión de ejemplo costó lo que indica la pantalla de negocio) y cómo encaja en un producto de selección agéntico y de emparejamiento entre miembros.

Plan B: si la API falla, marcar «Modo respaldo» antes de generar, o abrir `/demo?minuto=120` y seguir desde las 11:00.

## Datos: qué es real y qué no

- **Del kit (reales dentro del reto):** personas (trayectorias reales anonimizadas, nombres ficticios), historial laboral, empresas (ficticias), relaciones y respuestas al cuestionario (simuladas). Las cohortes son las personas que en P10 marcan «Cambiar de trabajo» o «Cambiar de sector» y nombran la empresa en P26; con esa definición salen 21 empresas con 3 o más aspirantes y Lumio tiene 11 con 3 relaciones entre ellos.
- **Calculado:** todas las cifras de la interfaz salen de `scripts/build_seed.py` («X de N»). La cifra de quienes contratan y se quejan de encontrar o evaluar gente es una búsqueda por palabras clave en P09, P12 y P17 (16 de 32), y así se dice en pantalla.
- **Generado por Claude (y marcado):** cultura y proyectos de la empresa (el kit no los trae), cliente, encargo y guion, los mensajes de los candidatos-agente y de los PNJ, las notas y los textos de los informes.
- **Simulado:** los candidatos de la sala son agentes que interpretan a personas del dataset; no son esas personas.

### Regenerar el seed

El kit original va en `data/` (ignorado por git; el repo es público). El seed derivado, con solo los campos que usa la app, se sube en `server/data/seed.json`:

```bash
python -I scripts/build_seed.py data server/data/seed.json   # o: npm run seed
```

## Limitaciones

- Un solo humano por sala; el resto son agentes. El estado ya está en el servidor, pero falta identificar a cada participante y repartir turnos entre varios humanos.
- Las salas viven en memoria: si el servidor se reinicia se pierden (la sesión de ejemplo se recarga desde disco).
- El entregable es un borrador de texto compartido que escribe el humano; los agentes lo leen pero no lo editan.
- La evaluación de seis dimensiones es orientativa: no está calibrada con evaluadores humanos ni validada frente a desempeño real. Debe usarse como apoyo, con la persona al tanto de cómo se la evalúa.
- Las cifras de negocio salen de respuestas simuladas: son hipótesis para validar, no mercado medido.
