"""Genera server/data/seed.json con los asistentes de la demo.

- Personas: 36 perfiles reales (anonimizados) del kit de Nova, ver scripts/nova_facts.py.
- Facts "dataset": sacados de su trayectoria, cambios recientes, respuestas e historial.
- Facts "sintetico": el kit no trae eventos ni aficiones concretas, así que añadimos
  1-2 eventos (con año) y a veces una afición, de forma determinista por id.
- Incluye el perfil del presentador (DEMO_ME), con el que la demo entra directamente.

Uso: python3 scripts/build_seed.py ../kit_hackathon_networking
"""
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nova_facts import CURATED, DEMO_ME, NOVA_FACTS, PHOTOS  # noqa: E402

KIT = Path(sys.argv[1] if len(sys.argv) > 1 else "../kit_hackathon_networking")
OUT = Path(__file__).resolve().parent.parent / "server" / "data" / "seed.json"

resp = {p["id"]: p for p in json.loads((KIT / "json" / "respuestas.json").read_text(encoding="utf-8"))}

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


def photo_for(p, i):
    return f"https://randomuser.me/api/portraits/{PHOTOS[p['id']]}.jpg"


attendees = []
for i, (pid, facts_in) in enumerate(NOVA_FACTS.items()):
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
    for cat, label, year in facts_in:
        if cat == "vivido" and label == "Reino Unido" and any(f["label"] == "Londres" for f in facts):
            continue
        add(cat, label, year, "dataset")
    for label, years in weighted(rng, [((e[0], e[1]), e[2]) for e in EVENTOS], rng.choice([1, 1, 2])):
        add("evento", label, rng.choice(years), "sintetico")
    if not any(f["category"] == "hobby" for f in facts) and rng.random() < 0.7:
        add("hobby", weighted(rng, AFICIONES, 1)[0], None, "sintetico")

    # Datos profesionales: solo los usa el buscador por chat, nunca se envían a la app.
    work = {"sector": p["sector"], "area": p["area"], "rol": p["rol_actual"],
            "trayectoria": p["trayectoria"], "busca": p["p11_conexiones_que_buscas"],
            "contratando": p["p23_contratando"], "puede_ayudar": p["p22_tema_mentoria"]}
    attendees.append({"id": pid, "eventCode": "nova-claude", "name": p["nombre_ficticio"],
                      "photo": photo_for(p, i), "facts": facts, "seed": True, "work": work})

attendees.append({
    "id": DEMO_ME["id"], "eventCode": "nova-claude", "name": DEMO_ME["name"], "photo": DEMO_ME["photo"],
    "facts": [{"id": f"me-{k}", "category": c, "label": l, "year": y, "visible": True, "source": "usuario",
               **({"detail": d} if d else {})}
              for k, (c, l, y, d) in enumerate(DEMO_ME["facts"])],
    "demoMe": True,
})

# Zonas físicas del evento: cada una lleva una etiqueta NFC o un QR con su URL (#/e/<evento>/zona/<id>).
# meetingPoint: sitios buenos para proponer quedadas en la pantalla de la sala.
ZONAS = [
    {"id": "cafe", "name": "Barra del café", "hint": "Junto a la cafetera, al fondo a la derecha", "meetingPoint": True},
    {"id": "entrada", "name": "Entrada", "hint": "Mostrador de acreditaciones"},
    {"id": "demos", "name": "Zona de demos", "hint": "Escenario y pantalla grande"},
    {"id": "equipos", "name": "Mesas de equipos", "hint": "Sala abierta de la primera planta"},
    {"id": "terraza", "name": "Terraza", "hint": "Salida por la puerta de cristal", "meetingPoint": True},
]

OUT.write_text(json.dumps({
    "seedVersion": 6,
    "events": {"nova-claude": {"code": "nova-claude", "name": "Claude x Nova Hackathon", "organizer": "Nova Talent",
                               "date": "11–13 dic 2026", "venue": "Oficina de Nova · Madrid", "city": "Madrid",
                               "zones": ZONAS}},
    "attendees": attendees,
}, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"OK {len(attendees)} asistentes -> {OUT}")
