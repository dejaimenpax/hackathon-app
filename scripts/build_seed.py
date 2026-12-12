"""Genera server/data/seed.json a partir del kit del hackathon (carpeta data/, que no se sube).

Uso:  python -I scripts/build_seed.py data server/data/seed.json

Solo copia los campos que usa la app y calcula aquí todas las cifras de la pantalla de negocio,
para que ninguna cifra de la interfaz esté escrita a mano.
"""
import json
import re
import sys
from collections import defaultdict
from itertools import combinations
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
out = Path(sys.argv[2] if len(sys.argv) > 2 else "server/data/seed.json")


def load(name):
    return json.loads((src / name).read_text(encoding="utf-8"))


respuestas = load("respuestas.json")
empresas = {e["empresa_id"]: e for e in load("empresas.json")}
historial = load("historial_laboral.json")
relaciones = load("relaciones.json")
N = len(respuestas)

RE_EMP = re.compile(r"\((E\d+)\)")


def objetivos(p):
    return [s.strip() for s in (p.get("p10_objetivos") or "").split(";") if s.strip()]


def quiere_cambiar(p):
    o = objetivos(p)
    return "Cambiar de trabajo" in o or "Cambiar de sector" in o


# Cohortes: aspirantes que quieren cambiar de trabajo o de sector y nombran la empresa en P26.
cohortes = defaultdict(list)
for p in respuestas:
    if quiere_cambiar(p):
        for eid in RE_EMP.findall(p.get("p26_empresas_objetivo") or ""):
            if p["id"] not in cohortes[eid]:
                cohortes[eid].append(p["id"])

pares = {}
for r in relaciones:
    a, b = sorted((r["persona_a"], r["persona_b"]))
    pares[(a, b)] = r


def rels_dentro(ids):
    s = sorted(ids)
    return [pares[(a, b)] for a, b in combinations(s, 2) if (a, b) in pares]


cohortes_grandes = {k: v for k, v in cohortes.items() if len(v) >= 3}
orden = sorted(cohortes_grandes, key=lambda k: (-len(cohortes_grandes[k]), empresas[k]["nombre"]))

# Personas: las de las cohortes grandes más las citadas en la pantalla de negocio.
CITADAS = ["R151", "R069"]
ids_personas = sorted({i for k in orden for i in cohortes_grandes[k]} | set(CITADAS))
por_id = {p["id"]: p for p in respuestas}

hist_por = defaultdict(list)
for h in historial:
    hist_por[h["persona_id"]].append(h)


def persona(pid):
    p = por_id[pid]
    hs = sorted(hist_por[pid], key=lambda h: h["orden"])
    return {
        "id": pid,
        "nombre": p["nombre_ficticio"],
        "genero": p["genero"],
        "edad": p["edad_rango"],
        "ciudad": p["ciudad"],
        "area": p["area"],
        "sector": p["sector"],
        "rol": p["rol_actual"],
        "seniority": p["seniority"],
        "anos": p["anos_experiencia_total"],
        "formacion": p["formacion"],
        "trayectoria": p["trayectoria"],
        "situacion": p["p01_situacion_laboral"],
        "situacionDetalle": p["p02_situacion_detalle"],
        "reto": p["p09_reto_profesional"],
        "objetivos": objetivos(p),
        "buscaConexiones": p["p11_conexiones_que_buscas"],
        "frustracion": p["p12_mayor_frustracion"],
        "herramientaIdeal": p.get("p17_herramienta_ideal") or "",
        "comodidadNetworking": p["p15_comodidad_networking"],
        "puedeAyudar": [s.strip() for s in (p.get("p22_puede_ayudar") or "").split(";") if s.strip()],
        "temaMentoria": p.get("p22_tema_mentoria") or "",
        "queLeHaceContestar": p.get("p25_que_te_hace_contestar") or "",
        "empresasObjetivo": RE_EMP.findall(p.get("p26_empresas_objetivo") or ""),
        "idioma": p.get("idioma_respuesta") or "es",
        "contratando": p["p23_contratando"],
        "historial": [
            {"puesto": h["puesto"], "empresa": h["empresa"], "inicio": h["inicio"], "fin": h["fin"], "actual": h["actual"] == "Sí"}
            for h in hs[-4:]
        ],
    }


def empresa(eid):
    e = empresas[eid]
    ids = cohortes_grandes[eid]
    rs = rels_dentro(ids)
    return {
        "id": eid,
        "nombre": e["nombre"],
        "descripcion": e["descripcion"],
        "area": e["area"],
        "tamano": e["tamano"],
        "ciudad": e["ciudad"],
        "tipo": e["tipo"],
        "cohorte": ids,
        "relaciones": [
            {"a": r["persona_a"], "b": r["persona_b"], "tipo": r["tipo_relacion"], "cercania": r["cercania"]} for r in rs
        ],
        "paresPosibles": len(ids) * (len(ids) - 1) // 2,
    }


# ---- Cifras de negocio (todas "X de N") ----
def cuenta(f):
    return sum(1 for p in respuestas if f(p))


contr = [p for p in respuestas if p["p23_contratando"].startswith("Sí")]
kw = re.compile(r"contrat|candidat|selecci|fichar|talento|entrevist|evaluar|reclut|currícul|\bCV\b|perfil", re.I)
quejas = [
    p["id"]
    for p in contr
    if kw.search(" ".join(p.get(k) or "" for k in ["p09_reto_profesional", "p12_mayor_frustracion", "p17_herramienta_ideal"]))
]
pagaria = defaultdict(int)
for p in respuestas:
    pagaria[p["p18_pagaria"]] += 1

stats = {
    "personas": N,
    "relaciones": len(relaciones),
    "empresasFicticias": len(empresas),
    "contratanAhora": cuenta(lambda p: p["p23_contratando"] == "Sí, ahora mismo"),
    "contratan6m": cuenta(lambda p: p["p23_contratando"] == "Sí, en los próximos 6 meses"),
    "influyen": cuenta(lambda p: p["p23_contratando"] == "No decido yo, pero influyo"),
    "contratanConQueja": len(quejas),
    "contratanConQuejaIds": quejas,
    "quierenCambiar": cuenta(quiere_cambiar),
    "quierenCambiarTrabajo": cuenta(lambda p: "Cambiar de trabajo" in objetivos(p)),
    "prepararEntrevistas": cuenta(lambda p: "Preparar entrevistas con alguien de dentro" in objetivos(p)),
    "conEmpresasObjetivo": cuenta(lambda p: bool(RE_EMP.findall(p.get("p26_empresas_objetivo") or ""))),
    "empresasConCohorte3": len(cohortes_grandes),
    "pagaria": dict(pagaria),
    "comodidadBaja": cuenta(lambda p: (p["p15_comodidad_networking"] or 0) <= 2),
}

seed = {
    "fuente": "Kit del hackathon Reinventing Networking (Claude Community x Nova, dic. 2026). Trayectorias reales anonimizadas, nombres y empresas ficticios, respuestas simuladas.",
    "definicionCohorte": "Personas que en P10 marcan 'Cambiar de trabajo' o 'Cambiar de sector' y nombran la empresa en P26 (empresas objetivo).",
    "stats": stats,
    "empresas": [empresa(k) for k in orden],
    "personas": {pid: persona(pid) for pid in ids_personas},
}

out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(seed, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{out}: {len(seed['empresas'])} empresas, {len(seed['personas'])} personas")
print({k: v for k, v in stats.items() if k != "contratanConQuejaIds"})
