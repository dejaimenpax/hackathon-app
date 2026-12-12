"""Facts personales sacados a mano (por Claude) de la trayectoria, los cambios recientes,
las respuestas abiertas y el historial laboral de cada persona del kit de Nova.
Solo hechos de vida (sitios, orígenes, aficiones); nada de puestos ni empresas.
Formato: id -> [(categoría, label, año o None)]
"""

NOVA_FACTS = {
    # --- Madrid ---
    "R004": [("origen", "Andalucía", None), ("vivido", "Sevilla", 2017)],
    "R005": [("origen", "Latinoamérica", None)],
    "R019": [("vivido", "Reino Unido", None), ("estudios", "Bootcamp de programación", 2018)],
    "R020": [("vivido", "Alemania", 2017), ("estudios", "Doctorado en Química", None)],
    "R021": [("vivido", "Reino Unido", None), ("estudios", "Bootcamp de programación", 2024)],
    "R022": [("hobby", "Fútbol", None), ("otro", "Entrenador de fútbol base", None)],
    "R023": [("vivido", "Norte de Europa", None)],
    "R026": [("vivido", "Estados Unidos", 2023)],
    "R027": [("origen", "Europa del Este", None)],
    "R031": [("origen", "Francia", None), ("vivido", "Barcelona", None)],
    "R036": [("origen", "Francia", None), ("vivido", "Asia", None)],
    "R037": [("origen", "Cataluña", None), ("vivido", "Barcelona", None)],
    "R047": [("origen", "Comunidad Valenciana", None), ("vivido", "Valencia", None), ("vivido", "Alicante", None)],
    "R051": [("origen", "Sudamérica", None)],
    "R077": [("vivido", "Latinoamérica", None), ("hobby", "Cine documental", None)],
    "R081": [("origen", "Argentina", None)],
    "R083": [("vivido", "Bilbao", None)],
    "R131": [("vivido", "Canarias", None)],
    "R132": [("vivido", "Reino Unido", 2024)],
    "R133": [("vivido", "Sudamérica", None)],
    "R151": [("vivido", "Reino Unido", None)],
    "R152": [("origen", "Venezuela", None)],
    "R153": [("vivido", "Latinoamérica", None)],
    "R171": [("vivido", "Bilbao", None)],
    "R172": [("hobby", "Coches", None)],
    "R179": [("vivido", "Centroamérica", None), ("vivido", "Caribe", None)],
    "R180": [("origen", "Cataluña", None), ("vivido", "Barcelona", None)],
    "R185": [("vivido", "Reino Unido", None), ("vivido", "Suecia", None)],
    "R115": [("hobby", "Running", None)],
    # --- De fuera (vienen al evento) ---
    "R008": [("vivido", "Londres", None), ("vivido", "Barcelona", 2023)],
    "R014": [("vivido", "Londres", 2012), ("vivido", "Zaragoza", None)],
    "R039": [("origen", "Argentina", None), ("vivido", "Alemania", None), ("vivido", "Valencia", None)],
    "R183": [("origen", "Francia", None), ("vivido", "París", None), ("vivido", "Barcelona", 2025)],
    "R106": [("hobby", "Pádel", None), ("vivido", "Palma", 2026)],
    "R143": [("hobby", "Pádel", None), ("vivido", "Málaga", None)],
    "R010": [("hobby", "Fútbol", None), ("vivido", "Valencia", None)],
    "R056": [("vivido", "Barcelona", None)],
    "R057": [("origen", "Cataluña", None), ("vivido", "Barcelona", None)],
    "R074": [("origen", "Argentina", None), ("vivido", "Valencia", 2016)],
    "R012": [("origen", "Francia", None), ("vivido", "Reino Unido", None), ("vivido", "Bélgica", None), ("vivido", "Málaga", 2025)],
}

# Coincidencias trabajadas para la demo: encajan con la vida real de cada persona del kit
# y cruzan con el perfil del presentador. (categoría, label, año, detalle)
CURATED = {
    "R132": [("vivido", "Londres", 2024, "Año y medio en una obra al este de Londres"),
             ("evento", "Mutua Madrid Open", 2022, "Estuvo en la Caja Mágica el día de la final"),
             ("hobby", "Pádel", None, "Juega los jueves por la noche en Chamartín")],
    "R183": [("evento", "Mutua Madrid Open", 2022, "Vio ganar a Alcaraz desde la grada alta"),
             ("estudios", "Erasmus en Bolonia", 2016, "Compartió piso con dos españoles en Via Zamboni"),
             ("viaje", "Japón", 2024, "Dos semanas entre Tokio y Kioto en primavera")],
    "R037": [("evento", "Mutua Madrid Open", 2022, "Fue a cuartos y a la final"),
             ("evento", "Mad Cool", 2023, "Fue por los Red Hot Chili Peppers"),
             ("hobby", "Pádel", None, "Busca pareja para torneos de empresa")],
    "R151": [("vivido", "Londres", 2019, "Vivió en Shoreditch mientras trabajaba en banca"),
             ("hobby", "Pádel", None, "Se aficionó al volver a Madrid")],
    "R020": [("evento", "Mutua Madrid Open", 2022, "Le regalaron entradas para la semifinal"),
             ("viaje", "Camino de Santiago", 2021, "Lo hizo desde Sarria al volver de Alemania")],
    "R106": [("hobby", "Pádel", None, "Se apuntó a un club en Palma para conocer gente"),
             ("viaje", "Japón", 2024, "Fue a ver cómo trabajan los ryokan")],
    "R022": [("evento", "Mad Cool", 2023, "Repite todos los años"),
             ("estudios", "Erasmus en Bolonia", 2016, "Jugaba en el equipo de fútbol de la facultad")],
    "R008": [("vivido", "Londres", 2021, "Hizo allí un máster de diseño"),
             ("evento", "Mad Cool", 2023, "Bajó desde Barcelona solo para el festival")],
    "R005": [("viaje", "Camino de Santiago", 2021, "Su primer viaje largo por España")],
    "R014": [("vivido", "Londres", 2012, "Ocho años allí antes de volver a Zaragoza")],
    "R185": [("viaje", "Japón", 2024, "Viaje de novios")],
    "R056": [("vivido", "Londres", 2019, "Un verano de prácticas en un laboratorio de King's Cross"),
             ("hobby", "Pádel", None, "Juega los viernes con otros delegados médicos"),
             ("viaje", "Japón", 2024, "Fue a un congreso en Osaka y se quedó una semana más")],
    "R057": [("viaje", "Camino de Santiago", 2021, "Lo hace por tramos con amigas de la carrera")],
}

# Perfil de demo (red de seguridad): Natalia V. (R017 del kit). Su perfil profesional
# y lo que busca y ofrece salen del kit tal cual (como si hubiera pegado su LinkedIn y
# respondido la conversación). Sus facts personales son sintéticos, elegidos para cruzar
# con los CURATED de arriba; origen y ciudad sí salen de su trayectoria.
DEMO_ME = {
    "id": "demo-natalia",
    "kit_id": "R017",
    "photo": "https://randomuser.me/api/portraits/women/68.jpg",
    "hint": "Jersey verde, cerca del escenario",
    "facts": [
        ("evento", "Mutua Madrid Open", 2022, "La final, Alcaraz contra Zverev", "sintetico"),
        ("evento", "Mad Cool", 2023, None, "sintetico"),
        ("hobby", "Pádel", None, None, "sintetico"),
        ("viaje", "Japón", 2024, None, "sintetico"),
        ("viaje", "Camino de Santiago", 2021, None, "sintetico"),
        ("origen", "Europa del Este", None, None, "dataset"),
        ("vivido", "Barcelona", 2022, None, "dataset"),
    ],
}

# Asistentes que se suman a la sala de Sergio (40) porque tienen sinergias profesionales
# reales en el kit con la persona de demo: trabajan hoy en una de sus empresas objetivo,
# invierten, son contacto directo o buscan cambiar a un puesto comercial.
EXTRA_ROSTER = ["R096", "R111", "R018", "R092", "R154", "R168", "R114", "R007"]

# Pistas para encontrar a la persona en la sala (sintéticas; cada asistente la escribe si quiere).
HINTS = {
    "R037": "Blazer azul marino, suele estar junto a la mesa de café",
    "R183": "Pelo rizado y gafas de pasta rojas",
    "R132": "Camisa de cuadros, en la zona de mentores",
    "R096": "Sudadera negra con un dibujo de un pixel art",
    "R111": "Pañuelo amarillo, cerca de la entrada",
    "R171": "Chaqueta de cuero marrón",
    "R023": "Muy alto, con portátil lleno de pegatinas",
    "R151": "Barba y chaleco gris",
    "R020": "Lleva una mochila naranja",
    "R056": "Vestido verde, en la primera fila",
    "R022": "Gorra del Rayo Vallecano",
    "R008": "Gafas redondas y camiseta blanca",
    "R018": "Pelo corto plateado, zona de mesas altas",
    "R092": "Jersey de rayas bretonas",
}

# Foto de randomuser.me elegida a mano para cada perfil (edad, nombre y origen creíbles).
PHOTOS = {
    "R004": "men/20", "R005": "women/79", "R019": "women/14", "R020": "men/33", "R021": "men/60",
    "R022": "men/35", "R023": "men/21", "R026": "women/29", "R027": "women/64", "R031": "men/29",
    "R036": "men/46", "R037": "women/76", "R047": "women/61", "R051": "men/39", "R077": "women/71",
    "R081": "men/32", "R083": "women/83", "R131": "men/41", "R132": "men/23", "R133": "women/58",
    "R151": "men/14", "R152": "men/12", "R153": "men/77", "R171": "women/0", "R172": "men/24",
    "R179": "men/13", "R180": "women/40", "R185": "men/43", "R115": "men/71", "R008": "men/81",
    "R014": "men/31", "R039": "women/33", "R183": "women/49", "R106": "men/62", "R143": "men/97",
    "R010": "men/1", "R012": "men/34",
    "R096": "men/52", "R111": "women/12", "R018": "women/44", "R092": "men/75", "R154": "women/26",
    "R168": "women/90", "R114": "women/37", "R007": "women/57",
    "R056": "women/23", "R057": "women/52", "R074": "women/86",
}
