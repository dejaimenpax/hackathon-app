"""Genera server/data/seed.json con los asistentes de la demo.

- Personas: 48 perfiles reales (anonimizados) del kit de Nova que han hecho el onboarding
  de Coincide (los 40 de nova_facts.NOVA_FACTS + EXTRA_ROSTER) y 24 inscritos más en Luma
  que todavía no lo han hecho. Qué asistentes van al evento es una decisión de la demo:
  el kit no trae eventos.
- Facts personales "dataset": sacados de su trayectoria, cambios recientes, respuestas e historial.
- Facts personales "sintetico": el kit no trae eventos ni aficiones concretas, así que añadimos
  1-2 eventos (con año) y a veces una afición, de forma determinista por id.
- Perfil profesional ("pro", lo que daría LinkedIn) y lo que busca y ofrece ("intent", lo que
  saldría de la conversación): campos del kit tal cual (respuestas + historial laboral).
- Consentimientos (incluido aparecer con nombre en el mapa de la sala, solo MAP_NAME), pistas para encontrar a la persona y códigos de encuentro: sintéticos.
- Relaciones (quién conoce a quién) y empresas: del kit, solo las que tocan a la sala.
- Incluye el perfil de demo (DEMO_ME, Natalia V. = R017), que no entra solo: se carga desde #/demo.

Uso: python -I scripts/build_seed.py <ruta a kit_hackathon_networking>
"""
import hashlib
import json
import random
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nova_facts import CURATED, DEMO_ME, EXTRA_ROSTER, HINTS, NOVA_FACTS, PHOTOS  # noqa: E402

SEED_VERSION = 7
KIT = Path(sys.argv[1] if len(sys.argv) > 1 else "../kit_hackathon_networking")
OUT = Path(__file__).resolve().parent.parent / "server" / "data" / "seed.json"
CODE = "nova-claude"


def load(name):
    return json.loads((KIT / "json" / name).read_text(encoding="utf-8"))


resp = {p["id"]: p for p in load("respuestas.json")}
hist_all = load("historial_laboral.json")
empresas = {e["empresa_id"]: e for e in load("empresas.json")}
relaciones = load("relaciones.json")

EVENTOS = [  # (label, años, peso) · sin Mutua Madrid Open ni Mad Cool: esos van en CURATED
    ("Mobile World Congress", [2023, 2024, 2025, 2026], 3),
    ("South Summit", [2023, 2024, 2025], 4),
    ("Web Summit Lisboa", [2022, 2023, 2024], 3),
    ("Maratón de Madrid", [2023, 2024, 2025], 3),
    ("Primavera Sound", [2023, 2024, 2025], 2),
    ("Final de la Champions en Madrid", [2019], 2),
    ("Sanfermines", [2022, 2023, 2024], 2),
]
AFICIONES = [("Running", 4), ("Escalada", 3), ("Surf", 2), ("Yoga", 3),
             ("Montañismo", 3), ("Ajedrez", 2), ("Fotografía analógica", 2), ("Cerámica", 1)]
# Gente clave en el recorrido de la demo: comparten todo (para que el ejemplo se vea entero).
ALWAYS_SHARE = {"R037", "R171", "R096", "R111", "R183", "R132", "R023", "R018", "R092"}
# "Aparecer con mi nombre en el mapa de la sala" (organizador): apagado por defecto. Lo activan solo
# unos pocos de los que lo comparten todo (y la persona de demo), para enseñar los dos casos.
MAP_NAME = {"R037", "R171", "R096", "R183", "R023"}


def weighted(rng, items, k):
    pool, out = list(items), []
    for _ in range(min(k, len(pool))):
        x, acc = rng.uniform(0, sum(w for _, w in pool)), 0
        for i, (it, w) in enumerate(pool):
            acc += w
            if x <= acc:
                out.append(it)
                pool.pop(i)
                break
    return out


def split(v):
    return [t.strip() for t in str(v or "").split(";") if t.strip()]


def pin(pid):
    return str(int(hashlib.sha256(f"coincide-{pid}".encode()).hexdigest(), 16) % 9000 + 1000)


hist = defaultdict(list)
for h in sorted(hist_all, key=lambda h: (h["persona_id"], h["orden"])):
    hist[h["persona_id"]].append({
        "empresaId": h["empresa_id"] or "", "empresa": h["empresa"], "puesto": h["puesto"],
        "inicio": h["inicio"] or "", "fin": h["fin"] or "", "actual": h["actual"] == "Sí",
    })


def pro_of(p):
    """Lo que en producción vendría de LinkedIn. En la demo, del kit."""
    return {"kitId": p["id"], "rol": p["rol_actual"], "sector": p["sector"], "area": p["area"],
            "seniority": p["seniority"], "trayectoria": p["trayectoria"], "historial": hist[p["id"]],
            "source": "dataset"}


def intent_of(p):
    """Lo que en producción saldría de la conversación con Coincide. En la demo, sus respuestas al kit."""
    targets = [{"id": m.group(2), "nombre": m.group(1).strip()}
               for m in re.finditer(r"([^;()]+)\((E\d+)\)", p["p26_empresas_objetivo"] or "")]
    return {"objetivos": split(p["p10_objetivos"]), "busca": p["p11_conexiones_que_buscas"] or "",
            "puedeAyudar": split(p["p22_puede_ayudar"]), "temaMentoria": p["p22_tema_mentoria"] or "",
            "contratando": p["p23_contratando"] or "No", "empresasObjetivo": targets, "sectoresInteres": [],
            "queLeHaceContestar": p["p25_que_te_hace_contestar"] or "", "source": "dataset"}


def consent_of(pid, rng):
    if pid in ALWAYS_SHARE:
        return {"linkedin": True, "luma": True, "chat": True, "personal": True, "messages": True,
                "mapName": pid in MAP_NAME}
    return {"linkedin": rng.random() > 0.15, "luma": rng.random() > 0.1,
            "chat": rng.random() > 0.06, "personal": rng.random() > 0.08, "messages": True, "mapName": False}


attendees = []
roster = list(NOVA_FACTS.keys()) + EXTRA_ROSTER
for pid in roster:
    p = resp[pid]
    rng = random.Random(pid)
    facts = []

    def add(cat, label, year, source, detail=None):
        if any(f["label"] == label and f["category"] == cat for f in facts):
            return
        f = {"id": f"{pid}-{len(facts)}", "category": cat, "label": label,
             "year": year, "visible": True, "source": source}
        if detail:
            f["detail"] = detail
        facts.append(f)

    for cat, label, year, detail in CURATED.get(pid, []):
        add(cat, label, year, "sintetico", detail)
    for cat, label, year in NOVA_FACTS.get(pid, []):
        if cat == "vivido" and label == "Reino Unido" and any(f["label"] == "Londres" for f in facts):
            continue
        add(cat, label, year, "dataset")
    for label, years in weighted(rng, [((e[0], e[1]), e[2]) for e in EVENTOS], rng.choice([1, 1, 2])):
        add("evento", label, rng.choice(years), "sintetico")
    if not any(f["category"] == "hobby" for f in facts) and rng.random() < 0.7:
        add("hobby", weighted(rng, AFICIONES, 1)[0], None, "sintetico")

    a = {"id": pid, "eventCode": CODE, "name": p["nombre_ficticio"],
         "photo": f"https://randomuser.me/api/portraits/{PHOTOS[pid]}.jpg",
         "facts": facts, "seed": True, "consent": consent_of(pid, rng),
         "luma": {"ciudad": p["ciudad"], "source": "dataset"},
         "pro": pro_of(p), "intent": intent_of(p), "meetCode": pin(pid)}
    if pid in HINTS:
        a["findHint"] = HINTS[pid]
    attendees.append(a)

# Perfil de demo: Natalia V. (R017), con todo compartido.
nat = resp[DEMO_ME["kit_id"]]
attendees.append({
    "id": DEMO_ME["id"], "eventCode": CODE, "name": nat["nombre_ficticio"], "photo": DEMO_ME["photo"],
    "facts": [{"id": f"me-{k}", "category": c, "label": l, "year": y, "visible": True, "source": s,
               **({"detail": d} if d else {})}
              for k, (c, l, y, d, s) in enumerate(DEMO_ME["facts"])],
    "consent": {"linkedin": True, "luma": True, "chat": True, "personal": True, "messages": True, "mapName": True},
    "luma": {"ciudad": nat["ciudad"], "source": "dataset"},
    "pro": pro_of(nat), "intent": intent_of(nat), "findHint": DEMO_ME["hint"],
    "meetCode": pin(DEMO_ME["id"]), "demoMe": True,
})

# Inscritos en Luma que no han hecho el onboarding: 24 personas más del kit, deterministas.
rest = sorted((pid for pid in resp if pid not in roster and pid != DEMO_ME["kit_id"]),
              key=lambda x: hashlib.sha256(x.encode()).hexdigest())[:24]
guests = [{"id": pid, "name": resp[pid]["nombre_ficticio"], "ciudad": resp[pid]["ciudad"]} for pid in sorted(rest)]
# Sus perfiles se pueden "importar de LinkedIn" en la demo (si alguien pega su URL).
importable = {pid: {"name": resp[pid]["nombre_ficticio"], "ciudad": resp[pid]["ciudad"], "pro": pro_of(resp[pid])}
              for pid in rest + [DEMO_ME["kit_id"]]}

# Relaciones del kit en las que está alguien de la sala (o la persona de demo).
inside = set(roster) | {DEMO_ME["kit_id"]}
rels = [{"a": x["persona_a"], "b": x["persona_b"], "tipo": x["tipo_relacion"],
         "contexto": re.sub(r"\s*\(E\d+\)", "", x["contexto"]), "ultimoContacto": x["ultimo_contacto"],
         "cercania": x["cercania"], "confianza": x["confianza_para_pedir_ayuda"]}
        for x in relaciones if x["persona_a"] in inside or x["persona_b"] in inside]
# Nombres de quien hace de puente (aunque no venga al evento).
names = {pid: resp[pid]["nombre_ficticio"] for r in rels for pid in (r["a"], r["b"])}
companies = {cid: {"nombre": e["nombre"], "area": e["area"]} for cid, e in sorted(empresas.items())}

OUT.write_text(json.dumps({
    "seedVersion": SEED_VERSION,
    "events": {CODE: {"code": CODE, "name": "Claude x Nova Hackathon", "organizer": "Nova Talent",
                      "date": "11–13 dic 2026", "venue": "Oficina de Nova · Madrid", "city": "Madrid"}},
    "attendees": attendees,
    "guests": {CODE: guests},
    "importable": importable,
    "relations": rels,
    "names": names,
    "companies": companies,
    # Encuentros: vacíos aquí. Los simulados para el mapa de la sala los añade el servidor al cargar
    # (server/sala.ts, con el motor de encaje), marcados con simulated: true.
    "meetings": [],
    "cache": {},
}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"OK {len(attendees)} asistentes, {len(guests)} inscritos sin onboarding, {len(rels)} relaciones -> {OUT}")
