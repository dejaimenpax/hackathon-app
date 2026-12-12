"""Graba la sesión de ejemplo: juega una sesión completa con Claude contra la API local y la guarda.

Uso (con `npm run dev` arrancado y PAUSA_SIN_PUBLICO_S=0 en .env):  python -I scripts/grabar_demo.py --guardar
Cuesta unos 0,19 $ (escenario, ~35 mensajes de agentes, informe y cohortes).
"""
import json
import sys
import time
import urllib.request

B = "http://localhost:8788/api"
GUARDAR = "--guardar" in sys.argv


def req(method, path, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(B + path, data=data, method=method, headers={"Content-Type": "application/json; charset=utf-8"})
    with urllib.request.urlopen(r, timeout=120) as f:
        return json.loads(f.read().decode("utf-8"))


s = req("POST", "/salas", {"empresaId": "E008", "rol": "Customer Success Manager", "agentes": ["R183", "R169", "R153"], "nombreHumano": "Jaime", "respaldo": False})
ID = s["id"]
pass
print("SALA", ID, flush=True)
e = s["escenario"]
cli = e["cliente"]["nombre"].split(" ")[0]
pepa = e["npcs"][0]["nombre"].split(" ")[0]
A, Bn, C = "Camille", "Jordi", "Rubén"


def di(t):
    req("POST", f"/salas/{ID}/mensajes", {"texto": t})
    print(">", t, flush=True)


def avanza(espera=16):
    req("POST", f"/salas/{ID}/avanzar")
    time.sleep(espera)


req("POST", f"/salas/{ID}/iniciar")
time.sleep(15)
di(f"Buenos días. Propongo repartirnos: {A}, tú llevas la respuesta a {cli}; {Bn}, el diagnóstico de qué ha fallado; {C}, las acciones con fechas. Yo junto todo en el borrador y marco lo que esté pendiente.")
time.sleep(14)
avanza()
di(f"{pepa}, me encargo yo de eso en 15 minutos para que el resto no pare.")
time.sleep(10)
avanza()
di(f"{cli}, soy Jaime. Tienes razón: te hemos dado respuestas genéricas. Desde hoy soy tu contacto y antes de las 12:00 te enviamos el plan con responsables y fechas.")
time.sleep(14)
avanza()
di(f"Lo metemos en el plan. {C}, ¿puedes encajarlo en el calendario? Si no tenemos el dato exacto, damos un rango y explicamos de dónde sale.")
time.sleep(12)
avanza()
di(f"Propongo que lo presente {A}, que ya ha hablado con {cli}; yo le preparo los datos y {Bn} apoya con el diagnóstico.")
time.sleep(12)
reqs = "\n".join(f"- {r}" for r in req("GET", f"/salas/{ID}")["escenario"]["entregable"]["requisitos"])
borrador = f"""Hola, {cli}:

Tienes razón en que hasta ahora te hemos dado respuestas genéricas. Desde hoy tu contacto soy yo, Jaime, y este es el plan del equipo.

Qué ha fallado (hipótesis de {Bn}, a confirmar con datos esta semana): el problema técnico que nos has contado, falta de formación de los usuarios y que nadie te daba seguimiento.

Qué haremos:
1. Esta semana: diagnóstico con datos y llamada de seguimiento ({Bn}).
2. Antes de dos semanas: formación para tu equipo ({A}).
3. Cada lunes: informe de uso con dos indicadores (usuarios activos y tareas completadas) ({C}).

Cifras: damos un rango hasta tener el dato exacto, y te decimos de dónde sale.

Lo que comprobamos antes de enviar:
{reqs}

Un saludo,
Jaime"""
req("PUT", f"/salas/{ID}/borrador", {"texto": borrador})
while True:
    st = req("GET", f"/salas/{ID}")
    pendientes = [x for x in st["escenario"]["eventos"] if x["id"] not in st["eventosLanzados"]]
    if not pendientes or pendientes[0]["tipo"] == "cierre":
        break
    avanza(14)
req("POST", f"/salas/{ID}/entregar")
time.sleep(2)
req("POST", f"/salas/{ID}/cerrar")
print("cerrando", flush=True)
for _ in range(80):
    st = req("GET", f"/salas/{ID}")
    if st["estado"] == "cerrada":
        break
    time.sleep(3)
print("ESTADO", st["estado"], st["uso"], flush=True)
if GUARDAR and st["estado"] == "cerrada":
    print("guardada", req("POST", f"/salas/{ID}/guardar-demo"), flush=True)
