"""Genera server/data/seed.json a partir del kit del reto (carpeta data/, no versionada).

Uso:  python -I scripts/build_seed.py data server/data/seed.json   (o `npm run seed`)

Solo copia los campos que usa la app. Los eventos y sus listas de asistentes NO
están en el kit: se simulan aquí con subconjuntos deterministas de las 200 personas.
Las cifras de `stats` se calculan sobre el kit completo y se muestran como "X de N".
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

SEED_VERSION = 3


def load(base: Path, name: str):
    with open(base / name, encoding="utf-8") as f:
        return json.load(f)


def split(v):
    return [t.strip() for t in str(v or "").split(";") if t.strip()]


def target_ids(v):
    return re.findall(r"\((E\d+)\)", str(v or ""))


def main(src: str, out: str) -> None:
    base = Path(src)
    resp = load(base, "respuestas.json")
    hist = load(base, "historial_laboral.json")
    emp = load(base, "empresas.json")
    rel = load(base, "relaciones.json")

    emp_by_id = {e["empresa_id"]: e for e in emp}
    hist_by_person = defaultdict(list)
    for h in sorted(hist, key=lambda h: (h["persona_id"], h["orden"])):
        hist_by_person[h["persona_id"]].append(
            {
                "empresa_id": h["empresa_id"],
                "puesto": h["puesto"],
                "inicio": h["inicio"],
                "fin": h["fin"] or "",
                "actual": h["actual"] == "Sí",
            }
        )

    persons = []
    used_companies = set()
    for r in resp:
        pid = r["id"]
        jobs = hist_by_person.get(pid, [])
        targets = target_ids(r["p26_empresas_objetivo"])
        used_companies.update(j["empresa_id"] for j in jobs)
        used_companies.update(targets)
        persons.append(
            {
                "id": pid,
                "nombre": r["nombre_ficticio"],
                "genero": r["genero"],
                "ciudad": r["ciudad"],
                "sector": r["sector"],
                "area": r["area"],
                "rol": r["rol_actual"],
                "seniority": r["seniority"],
                "anos": r["anos_experiencia_total"],
                "tipoEmpresa": r["tipo_empresa"],
                "trayectoria": r["trayectoria"],
                "cambios": r["cambios_recientes"],
                "situacion": r["p01_situacion_laboral"],
                "situacionDetalle": r["p02_situacion_detalle"],
                "canales": split(r["p05_canales"]),
                "reto": r["p09_reto_profesional"],
                "objetivos": split(r["p10_objetivos"]),
                "busca": r["p11_conexiones_que_buscas"],
                "frustracion": r["p12_mayor_frustracion"],
                "comodidad": int(r["p15_comodidad_networking"]),
                "puedeAyudar": split(r["p22_puede_ayudar"]),
                "temaMentoria": r["p22_tema_mentoria"],
                "contratando": r["p23_contratando"],
                "queLeHaceContestar": r["p25_que_te_hace_contestar"],
                "empresasObjetivo": targets,
                "historial": jobs,
            }
        )

    companies = {
        cid: {
            "id": cid,
            "nombre": emp_by_id[cid]["nombre"],
            "descripcion": emp_by_id[cid]["descripcion"],
            "area": emp_by_id[cid]["area"],
            "tamano": emp_by_id[cid]["tamano"],
            "ciudad": emp_by_id[cid]["ciudad"],
        }
        for cid in sorted(used_companies)
        if cid in emp_by_id
    }

    relations = [
        {
            "a": x["persona_a"],
            "b": x["persona_b"],
            "tipo": x["tipo_relacion"],
            "contexto": re.sub(r"\s*\(E\d+\)", "", x["contexto"]),
            "desde": x["desde"],
            "ultimoContacto": x["ultimo_contacto"],
            "cercania": x["cercania"],
            "confianza": x["confianza_para_pedir_ayuda"],
        }
        for x in rel
    ]

    # ---- Cifras del kit (todas con su denominador) ----
    n = len(resp)
    event_channels = {"Eventos presenciales del sector", "Ferias y congresos", "Meetups y quedadas"}
    ev_rel = [x for x in rel if x["tipo_relacion"] == "Se conocieron en eventos o comunidades del sector"]
    stale = {"Hace 6-12 meses", "Hace 1-3 años", "Hace más de 3 años"}
    stats = {
        "personas": n,
        "relaciones": len(rel),
        "vanAEventos": sum(1 for r in resp if event_channels & set(split(r["p05_canales"]))),
        "relacionesEnEventos": len(ev_rel),
        "eventosDebiles": sum(1 for x in ev_rel if x["cercania"] == "Débil"),
        "eventosPedirFavor": sum(1 for x in ev_rel if x["confianza_para_pedir_ayuda"] == "Sí"),
        "eventosSinContacto6m": sum(1 for x in ev_rel if x["ultimo_contacto"] in stale),
        "nombranEmpresas": sum(1 for r in resp if target_ids(r["p26_empresas_objetivo"])),
        "incomodos": sum(1 for r in resp if int(r["p15_comodidad_networking"]) <= 2),
        "recibenMensajesIA": sum(1 for r in resp if r["p21_mensajes_ia"] in ("A menudo", "Casi todos los que recibo")),
        "pagarian": sum(1 for r in resp if str(r["p18_pagaria"]).startswith("Sí")),
    }

    # ---- Eventos simulados (deterministas) ----
    pmap = {p["id"]: p for p in persons}
    current_emp = defaultdict(set)
    for p in persons:
        for j in p["historial"]:
            if j["actual"]:
                current_emp[j["empresa_id"]].add(p["id"])
    recruiters = ["R062", "R151", "R156", "R157", "R167", "R170", "R186", "R198"]

    def fill(seed_ids, pool, size):
        chosen = list(dict.fromkeys(seed_ids))
        # Prioriza a quien trabaja hoy en una empresa que otro asistente quiere conocer.
        while len(chosen) < size:
            wanted = Counter(t for pid in chosen for t in pmap[pid]["empresasObjetivo"])
            best = None
            best_key = None
            for pid in pool:
                if pid in chosen:
                    continue
                p = pmap[pid]
                cur = [j["empresa_id"] for j in p["historial"] if j["actual"]]
                key = (sum(wanted[c] for c in cur), len(p["empresasObjetivo"]), -int(pid[1:]))
                if best_key is None or key > best_key:
                    best, best_key = pid, key
            if best is None:
                break
            chosen.append(best)
        return sorted(chosen)

    hiring = [p["id"] for p in persons if p["contratando"].startswith("Sí")]
    job_seekers = [
        p["id"]
        for p in persons
        if "Cambiar de trabajo" in p["objetivos"] or p["situacion"] in ("Buscando empleo", "Empleado/a y buscando cambio")
    ]
    feria = fill(["R007", "R097", "R021"] + recruiters + hiring, job_seekers + hiring, 64)

    tech_words = re.compile(r"software|tecnolog|fintech|datos|producto|saas|videojuego|digital|ciberseg|ia\b|cloud|desarroll|ingenier", re.I)
    tech_pool = [
        p["id"]
        for p in persons
        if p["area"] == "Tecnología" or tech_words.search(p["sector"] + " " + p["rol"])
    ]
    tech = fill(["R190", "R007", "R157", "R167"], tech_pool, 44)

    events = [
        {
            "id": "feria-empleo",
            "nombre": "Feria de Empleo y Talento",
            "lugar": "IFEMA Madrid, pabellón 12",
            "fecha": "Jueves 14 de enero de 2027",
            "tipo": "Feria de empleo",
            "asistentes": feria,
        },
        {
            "id": "congreso-tech",
            "nombre": "Congreso de Producto y Desarrollo",
            "lugar": "Madrid, sala principal",
            "fecha": "Viernes 5 de febrero de 2027",
            "tipo": "Congreso tecnológico",
            "asistentes": tech,
        },
    ]

    seed = {
        "seedVersion": SEED_VERSION,
        "nota": "Derivado del kit del reto (trayectorias reales anonimizadas, nombres y empresas inventados, respuestas simuladas). Eventos y listas de asistentes simulados.",
        "stats": stats,
        "events": events,
        "persons": persons,
        "companies": companies,
        "relations": relations,
    }
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(seed, f, ensure_ascii=False, separators=(",", ":"))
    print(f"seed: {len(persons)} personas, {len(companies)} empresas, {len(relations)} relaciones")
    print("eventos:", {e["id"]: len(e["asistentes"]) for e in events})
    print("stats:", stats)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data", sys.argv[2] if len(sys.argv) > 2 else "server/data/seed.json")
