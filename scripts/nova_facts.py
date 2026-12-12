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
             ("estudios", "Erasmus en Bolonia", 2015, "Compartió piso con dos españoles en Via Zamboni"),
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

# Perfil del presentador para la demo. Sus facts llegan como borrador ("Hemos encontrado esto de ti"):
# empiezan desactivados y él elige en directo cuáles se quedan.
DEMO_ME = {
    "id": "demo-sergio",
    "name": "Sergio González",
    "photo": "",
    "facts": [
        ("evento", "Mutua Madrid Open", 2022, "La final, Alcaraz contra Zverev"),
        ("evento", "Mad Cool", 2023, None),
        ("hobby", "Pádel", None, None),
        ("vivido", "Londres", 2019, None),
        ("estudios", "Erasmus en Bolonia", 2016, None),
        ("viaje", "Japón", 2024, None),
        ("viaje", "Camino de Santiago", 2021, None),
    ],
}

# Segundo perfil de demo, para el segundo dispositivo. Coincide con el presentador en algo concreto:
# el mismo Erasmus en Bolonia el mismo año (y el Camino de Santiago de 2021).
DEMO_GUEST = {
    "id": "demo-lucia",
    "name": "Lucía Ortega",
    "photo": "https://randomuser.me/api/portraits/women/44.jpg",
    "facts": [
        ("estudios", "Erasmus en Bolonia", 2016, "Vivía en Via del Pratello y cenaba los jueves en la mensa de Via Zamboni"),
        ("viaje", "Camino de Santiago", 2021, "Lo hizo desde Sarria con su hermana"),
        ("evento", "Mutua Madrid Open", 2022, "Estaba en la grada el día de la final"),
        ("origen", "Soria", None, None),
        ("hobby", "Escalada", None, None),
    ],
}

# Persona ficticia ya inscrita en el hackathon: lo que rellenó en el formulario de Luma
# y lo que "sabríamos" de su LinkedIn y su GitHub (simulado: no se descarga nada).
# Sirve para probar cuánto se puede rellenar sin preguntar. No es una persona real.
DEMO_REGISTRANT = {
    "id": "demo-pablo",
    "name": "Pablo Herrero",
    "photo": "https://randomuser.me/api/portraits/men/52.jpg",
    "registration": {
        "submittedAt": "2026-11-20T19:42:00Z",
        # Respuestas al formulario de inscripción de Luma.
        "answers": [
            {"q": "Nombre completo", "a": "Pablo Herrero Fernández"},
            {"q": "Email", "a": "pablo.herrero@example.com"},
            {"q": "Perfil de LinkedIn (URL)", "a": "https://www.linkedin.com/in/pablo-herrero-demo"},
            {"q": "GitHub (URL)", "a": "https://github.com/pherrero-demo"},
            {"q": "Portfolio o web personal (opcional)", "a": ""},
            {"q": "Ciudad donde vives", "a": "Madrid"},
            {"q": "¿Cuál es tu rol principal?", "a": "Desarrollo (backend)"},
            {"q": "Años de experiencia", "a": "8-10"},
            {"q": "¿Vienes con equipo?", "a": "No, busco equipo"},
            {"q": "¿Qué te gustaría construir en el hackathon?", "a": "Algo con agentes que ayude a organizar quedadas de deporte; llevo años montando salidas de trail con amigos por WhatsApp y es un caos."},
            {"q": "Cuéntanos algo de ti que no esté en tu LinkedIn", "a": "Soy de Gijón, he corrido la Transvulcania dos veces y los domingos hago paella para quien se apunte."},
            {"q": "¿Has participado antes en algún hackathon?", "a": "Sí, en HackUPC 2015 y en el de la Junction de Helsinki en 2018"},
            {"q": "Talla de camiseta", "a": "L"},
            {"q": "Alergias o restricciones alimentarias", "a": "Ninguna"},
            {"q": "¿Cómo te enteraste del evento?", "a": "Por un amigo"},
        ],
        # Lo que devolvería LinkedIn para esa URL (simulado). Los cargos y empresas nunca se muestran.
        "linkedin": {
            "url": "https://www.linkedin.com/in/pablo-herrero-demo",
            "headline": "Backend engineer",
            "location": "Madrid, Comunidad de Madrid",
            "education": [
                {"school": "Universidad de Oviedo", "city": "Gijón", "degree": "Grado en Ingeniería Informática", "from": 2010, "to": 2014},
                {"school": "Aalto University", "city": "Helsinki", "degree": "Erasmus", "from": 2013, "to": 2014},
            ],
            "experience": [
                {"title": "Backend engineer", "company": "Rutalia", "city": "Madrid", "from": 2020, "to": None},
                {"title": "Software engineer", "company": "Pagora", "city": "Barcelona", "from": 2016, "to": 2020},
                {"title": "Becario de desarrollo", "company": "Asturtec", "city": "Gijón", "from": 2014, "to": 2016},
            ],
            "volunteering": [
                {"role": "Voluntario", "org": "Maratón de Valencia", "year": 2022},
            ],
            "languages": ["Español", "Inglés", "Finés (básico)"],
        },
        # Lo que se ve en su GitHub (simulado).
        "github": {
            "url": "https://github.com/pherrero-demo",
            "location": "Madrid",
            "repos": [
                {"name": "trail-routes", "description": "Rutas de trail por los Picos de Europa en GPX, con desnivel y fuentes de agua"},
                {"name": "paella-calc", "description": "Calculadora de raciones de paella según comensales"},
                {"name": "quedadas-bot", "description": "Bot de Telegram para organizar salidas a correr"},
            ],
        },
    },
}

# Segunda persona inscrita (ficticia), afín a Pablo, para probar el flujo real en dos dispositivos:
# mismo Erasmus en Helsinki el mismo curso, la Transvulcania, HackUPC 2015 y el trail.
DEMO_REGISTRANT_2 = {
    "id": "demo-irene",
    "name": "Irene Valdés",
    "photo": "https://randomuser.me/api/portraits/women/68.jpg",
    "registration": {
        "submittedAt": "2026-11-24T10:15:00Z",
        "answers": [
            {"q": "Nombre completo", "a": "Irene Valdés Prieto"},
            {"q": "Email", "a": "irene.valdes@example.com"},
            {"q": "Perfil de LinkedIn (URL)", "a": "https://www.linkedin.com/in/irene-valdes-demo"},
            {"q": "GitHub (URL)", "a": "https://github.com/ivaldes-demo"},
            {"q": "Portfolio o web personal (opcional)", "a": "https://irenevaldes.example.com"},
            {"q": "Ciudad donde vives", "a": "Madrid"},
            {"q": "¿Cuál es tu rol principal?", "a": "Diseño de producto"},
            {"q": "Años de experiencia", "a": "5-7"},
            {"q": "¿Vienes con equipo?", "a": "No, busco equipo"},
            {"q": "¿Qué te gustaría construir en el hackathon?", "a": "Una app que te diga con quién compartir coche para ir a carreras de montaña."},
            {"q": "Cuéntanos algo de ti que no esté en tu LinkedIn", "a": "Soy de Oviedo y en 2019 corrí la Transvulcania; llegué destrozada pero volvería mañana."},
            {"q": "¿Has participado antes en algún hackathon?", "a": "Sí, en HackUPC 2015, mi primer hackathon"},
            {"q": "Talla de camiseta", "a": "S"},
            {"q": "Alergias o restricciones alimentarias", "a": "Vegetariana"},
            {"q": "¿Cómo te enteraste del evento?", "a": "Por LinkedIn"},
        ],
        "linkedin": {
            "url": "https://www.linkedin.com/in/irene-valdes-demo",
            "headline": "Product designer",
            "location": "Madrid, Comunidad de Madrid",
            "education": [
                {"school": "Universidad Politécnica de Valencia", "city": "Valencia", "degree": "Grado en Diseño Industrial", "from": 2009, "to": 2014},
                {"school": "Aalto University", "city": "Helsinki", "degree": "Erasmus", "from": 2013, "to": 2014},
            ],
            "experience": [
                {"title": "Product designer", "company": "Montaña Labs", "city": "Madrid", "from": 2021, "to": None},
                {"title": "Diseñadora UX", "company": "Ondaria", "city": "Valencia", "from": 2015, "to": 2021},
            ],
            "volunteering": [],
            "languages": ["Español", "Inglés"],
        },
        "github": {
            "url": "https://github.com/ivaldes-demo",
            "location": "Madrid",
            "repos": [
                {"name": "carpool-montana", "description": "Prototipo para compartir coche a carreras de trail"},
                {"name": "sketches-picos", "description": "Dibujos y mapas de rutas por los Picos de Europa"},
            ],
        },
    },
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
    "R056": "women/23", "R057": "women/52", "R074": "women/86",
}
