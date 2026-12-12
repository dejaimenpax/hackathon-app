# Prompt para Opus 5.5: pre evento y post evento de Coincide

Trabajas en `/Users/ernesto2406/Documents/HackathonClaude/hackathon-app-sergio`. Habla y escribe en español de España.

## 1. Contexto

Coincide es una web app estilo iOS para eventos profesionales (React 19 + Vite + Express 5 + SDK de Anthropic). El flujo **durante** el evento ya está hecho: permiso, borrador de datos, onboarding, una persona propuesta con pista, Buscar, aceptación, chat, código de 4 cifras, puntos e insignias. Está descrito en `README.md` y en `PROMPT_CAMBIOS_OPUS.md`. No lo rehagas ni lo rompas.

Ahora toca añadir el **antes** y el **después**:

- **Antes:** que más gente se apunte (que la timidez o no conocer a nadie no frene) y que los apuntados vayan.
- **Después:** que la relación siga y que la gente vuelva al siguiente evento del organizador.

Es un MVP para el hackathon Claude Community × Nova. La demo en vivo es el domingo 13 de diciembre de 2026 a las 15:00, así que prima lo que se ve y funciona en directo. No afirmes en la app ni en el README que esto aumenta la asistencia: es una hipótesis sin probar.

## 2. Antes de tocar nada

1. Lee `README.md`, `server/`, `src/` y `scripts/`.
2. Arranca con la configuración `coincide` de `.claude/launch.json` (web 5173, API 8787). Comprueba que `npx tsc --noEmit` y `npm test` pasan antes de empezar.
3. No hagas copia de seguridad del proyecto. No inicialices git, ni hagas commits o push, sin pedírmelo.
4. Revisa las skills instaladas y usa todas las que necesites.
5. Escribe un plan corto por fases y comprueba cada fase en el navegador antes de seguir.

## 3. Fases del evento

- El evento tiene una fase: **antes**, **durante** o **después**. La guarda el servidor.
- En la maqueta del organizador, un control de tres posiciones la cambia. Márcalo como control de demo.
- El servidor hace cumplir lo que se puede hacer en cada fase, no solo la interfaz.
- El reinicio de la demo vuelve a "antes" y limpia todos los datos nuevos.

## 4. Antes del evento

### 4.1 Página de Luma, sin apuntarse

- Añade en el selector de la maqueta un visitante **sin apuntar**.
- El bloque de Coincide enseña **datos agregados reales** de la sala (por ejemplo, cuántos han estudiado fuera o comparten una afición). Calcula solo lo que exista en los datos y muestra un grupo solo si tiene al menos 2 personas. No inventes cifras.
- **Prueba personal:** la persona marca 3 o 4 cosas (ciudad, afición, estudios, evento) y ve "N personas comparten algo contigo". Sin nombres, fotos ni pistas individuales.
- Si N es 0, enseña un mensaje amable con los datos agregados, sin forzar un número.
- Botón "Apuntarme". Lo marcado se guarda solo en el navegador hasta que se apunta y da permiso; entonces pasa a su borrador para que no lo repita.

### 4.2 Alguien te espera

- Para quien está apuntado, con permiso y perfil listo: **una sola persona** con foto, nombre y pista, con el texto "También va a ir".
- "Buscar" envía la solicitud. Si la otra persona acepta, se abre el chat y ambas ven lo que comparten. Quedan en verse en el evento.
- Antes del evento hay como máximo una pareja por persona. No hay más propuestas, ni "Pregúntale a Coincide", ni código de encuentro.
- El código de encuentro y los puntos solo funcionan en la fase "durante". La pareja de antes aparece ya conectada al empezar y puede validar el encuentro.

### 4.3 Confirmación el día antes

- En "antes", un aviso en la app y una vista previa de correo simulada: "¿Confirmas que vas?", con cuántas personas que van comparten algo contigo y, si la tienes, tu pareja.
- "Sí, voy": queda marcado como confirmado.
- "No puedo ir": pide confirmación, libera la plaza, deja de aparecer en propuestas y avisa a su pareja, que puede buscar a otra persona.

## 5. Después del evento

En "después" no hay propuestas nuevas ni códigos. Los chats siguen abiertos.

### 5.1 Resumen personal

- "Conociste a N personas", con foto, nombre, lo que compartís y acceso al chat.
- Quien no conoció a nadie ve a las personas con las que llegó a conectar y la invitación al siguiente evento, sin reproches.

### 5.2 Intercambiar contacto

- En cada conversación, "Compartir contacto": cada uno elige qué comparte (LinkedIn, Instagram o teléfono).
- El contacto del otro **solo se ve cuando los dos han compartido**. Hasta entonces el servidor no lo envía.
- Lo compartido se puede retirar y se borra con "Borrar mis datos".

### 5.3 Próximo evento

- Un próximo evento **ficticio** del mismo organizador, marcado como simulado.
- "Me apunto" y, entre las personas que has conocido, quién va. Solo se muestra de quienes hayan aceptado que sus conocidos lo vean.
- Para la demo, al menos un perfil del seed ya está apuntado.

### 5.4 Informe del organizador

Una pantalla en la maqueta con datos agregados: apuntados, confirmados, bajas, parejas de antes del evento, encuentros validados, intercambios de contacto y apuntados al siguiente. Sin nombres ni parejas concretas.

No hay check-in en la puerta, así que no presentes los "confirmados" como asistentes reales.

## 6. Privacidad y seguridad

- Se mantiene todo lo actual: cálculo en el servidor, token por perfil y nada de facts ajenos antes de la aceptación mutua.
- La prueba personal no devuelve ningún dato que identifique a nadie, tampoco al cambiar las opciones una y otra vez: devuelve cifras redondeadas a tramos cuando sean pequeñas.
- Los contactos son datos personales: valida el formato, no los registres en logs y no los envíes a Claude.
- En la demo usa solo contactos inventados.

## 7. Perfiles de demo

- El recorrido completo debe poder hacerse con el presentador (Sergio) y Lucía en dos dispositivos o dos ventanas: antes (buscar y aceptar), cambiar a durante (código), cambiar a después (resumen, contacto y próximo evento).
- Los perfiles del seed sin sesión abierta siguen respondiendo solos, marcados como simulados, también para compartir un contacto inventado.
- Si cambias el seed, edita `scripts/`, ejecuta `npm run seed` y sube `seedVersion`.

## 8. Orden y recorte

Construye en este orden y, si falta tiempo, corta por el final:

1. Control de fases.
2. Prueba personal en Luma.
3. Alguien te espera.
4. Resumen "Conociste a N personas".
5. Intercambio de contacto.
6. Confirmación y baja.
7. Próximo evento.
8. Informe del organizador.

## 9. Fuera de alcance

Correos y notificaciones reales, integración real con Luma, calendario, lista de espera, check-in en la puerta, cuentas y contraseñas.

## 10. Criterios de aceptación

1. Un visitante sin apuntar hace la prueba, se apunta y sus respuestas aparecen en el borrador.
2. Con dos sesiones se completa antes, durante y después sin errores de consola.
3. La API rechaza lo que no toca en cada fase (por ejemplo, validar un código en "antes").
4. Antes de que ambos compartan, ninguna respuesta de la API contiene el contacto del otro.
5. Funciona con y sin clave de Claude.
6. `npx tsc --noEmit`, `npm test` y `npm run build` pasan. Añade un test pequeño para las reglas por fase y para el intercambio de contacto.
7. Se ve bien a 375 px y en escritorio, con el estilo actual.
8. `README.md` actualizado, incluido el guion de la demo.

## 11. Límites

- No introduzcas claves ni contraseñas. Hay un `.env` local: no lo muestres ni lo modifiques.
- No publiques, no subas nada a GitHub y no envíes mensajes reales.
- Modelo por defecto: `claude-opus-5-5`, configurable con `CLAUDE_MODEL`.
- Al terminar, di qué funciona, qué está simulado y qué no has podido comprobar.
