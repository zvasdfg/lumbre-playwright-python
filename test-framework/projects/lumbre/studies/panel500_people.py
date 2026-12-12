"""Deterministic fictional first-visit profiles for the Lumbre panel."""

import random
from collections import Counter


FIRST = "Adriana,Alonso,Amalia,Ana,Andrés,Araceli,Bárbara,Cecilia,Clara,Damián,Daniela,Darío,Diego,Elena,Elisa,Emilia,Esteban,Fabián,Fernanda,Gabriel,Germán,Héctor,Inés,Iris,Isabel,Jimena,Jorge,José,Julia,Julio,Karla,Laura,León,Lina,Lorena,Luis,Luz,Mario,Marta,Mateo,Maya,Miranda,Nadia,Nicolás,Noé,Nora,Olivia,Óscar,Patricia,Paulina,Pedro,Rafael,Regina,Renata,Rita,Roberto,Rodrigo,Rogelio,Rosa,Ramiro,Sara,Sergio,Sofía,Susana,Tania,Teresa,Ulises,Valentín,Valeria,Vera,Walter,Wendy,Ximena,Yara".split(",")
LAST = "Aguilar,Aguirre,Alcocer,Armenta,Baeza,Barrera,Bautista,Becerra,Bravo,Campos,Canales,Cárdenas,Carrillo,Castañeda,Contreras,Correa,Cota,Cuevas,Escamilla,Espinosa,Flores,Gaitán,Galindo,García,Gómez,Guerrero,Guzmán,Herrera,Ibáñez,Iturbe,Juárez,Laguna,Lara,León,Luna,Márquez,Medina,Mena,Miranda,Montiel,Nájera,Navarro,Ochoa,Ortega,Pacheco,Palacios,Peña,Quiroz,Quirarte,Rebollo,Reyes,Rojas,Román,Rosas,Ruiz,Sainz,Salazar,Serrato,Sierra,Soria,Tapia,Torres,Valdez,Valverde,Vega,Vera,Villanueva,Villaseñor,Zamora,Zepeda".split(",")

LEVELS = ("Primera temporada", "Afición ocasional", "Afición habitual", "Experiencia profesional")
BEHAVIOR = {
    "rapido": "Busca una respuesta inmediata; prefiere resolver antes de leer una explicación larga.",
    "comparador": "Contrasta dos alternativas y vuelve a la primera antes de decidir.",
    "explorador": "Empieza con una idea y sigue una referencia para aprender algo más.",
    "precavido": "Comprueba el alcance de una recomendación antes de usarla o compartirla.",
    "sistematico": "Anota lo que cambió; espera recuperar el contexto al moverse entre fichas.",
}
LENSES = (
    ("Diseño industrial", "jerarquía y uso con una mano"), ("Ingeniería mecánica", "unidades y supuestos del equipo"),
    ("Docencia", "explicación comprensible sin glosario"), ("Enfermería", "límites e indicaciones visibles"),
    ("Gestión de restaurante", "tandas, mermas y repetibilidad"), ("Fotografía", "reconocimiento del producto e ilustración"),
    ("Mantenimiento", "chequeos del equipo y claridad en tiempo real"), ("Labores del hogar", "lista práctica y aprovechamiento"),
    ("Compras", "precio, peso y destino comercial"), ("Reparto", "orientación rápida en el teléfono"),
    ("Desarrollo de software", "persistencia e historial"), ("Comercio local", "confianza y expectativas al salir"),
    ("Dirección de arte", "identidad visual y lenguaje"), ("Contabilidad", "números, redondeo y trazabilidad"),
    ("Cocina de eventos", "flujo entre preparación, cantidad y fuego"), ("Jubilación", "legibilidad y pasos fáciles de retomar"),
    ("Estudios universitarios", "descubrimiento y curva de aprendizaje"), ("Diseño UX", "estados, acciones y recuperación"),
    ("Arquitectura", "continuidad y distribución espacial"), ("Atención a clientes", "mensajes inequívocos y recuperación"),
    ("Pitmaster", "control del fuego y consistencia entre cocciones"), ("Cocina de línea", "técnica y ejecución en tandas"),
    ("Desarrollo de recetas", "referencias, variantes y rendimiento"), ("Operación de catering", "logística y ajuste a grupos"),
)
CONTEXTS = (
    "Comida de sábado para la familia", "Evento vecinal con presupuesto fijo", "Asado rápido entre semana",
    "Prueba pequeña antes de comprar para un grupo", "Comida con amistades que cambian de plan",
    "Servicio con equipo compartido", "Primera parrillada en un patio prestado", "Reunión donde ya compraron las guarniciones",
    "Práctica técnica para repetir el resultado", "Comida para una fecha especial", "Consulta frente al mostrador",
    "Aprendizaje entre dos tandas", "Preparación en cocina sin humo", "Plan familiar que se comparte por mensaje",
    "Búsqueda de una alternativa para una parrilla distinta", "Almuerzo con límite de tiempo",
    "Prueba de receta tras descubrir la marca", "Turno con inventario que no conviene desperdiciar",
    "Compra del primer rub de la marca", "Consulta de referencia antes de prender el fuego",
)
MOBILE = ((320, 568), (360, 640), (375, 667), (390, 568), (390, 844), (412, 915), (430, 932))
LARGE = ((768, 1024), (850, 850), (1024, 768), (1280, 800), (1366, 768), (1440, 900), (1600, 900))
DIRECT = {
    "interpret_recipe": "recetas", "recover_recipe": "recetas", "scale_event": "carne",
    "compare_equipment": "planificador", "oven_fallback": "planificador", "compare_cuts": "carne",
    "rescue_input": "carne", "build_advanced": "planificador", "print_plan": "planificador",
    "browse_compare": "tienda", "share_sku": "tienda", "print_product": "tienda", "read_method": "metodo",
    "blend_search": "laboratorio", "blend_start": "laboratorio", "blend_profile": "laboratorio",
    "blend_variant": "laboratorio", "almanac_topics": "metodo", "almanac_read": "metodo",
    "almanac_zoom": "metodo", "almanac_share": "metodo",
}


def build_people(modules):
    rng = random.Random(650212)
    names = rng.sample([(first, last) for first in FIRST for last in LAST], 500)
    assigned = []
    for group, count, module in modules:
        task_keys = list(module.TASKS)
        assert set(task_keys) == set(module.SCENARIOS) and len(task_keys) >= 6, group
        for i in range(count):
            key = task_keys[i % len(task_keys)]
            assigned.append((group, key, i // len(task_keys), *module.SCENARIOS[key]))
    rng.shuffle(assigned)
    experience = list(LEVELS) * 125
    modes = list(BEHAVIOR) * 100
    view_types = [True] * 300 + [False] * 200
    browsers = ["chromium"] * 400 + ["webkit"] * 60 + ["firefox"] * 40
    for field in (experience, modes, view_types, browsers):
        rng.shuffle(field)

    people, by_task = [], Counter()
    for i, (group, task, variant, area, objective, focus) in enumerate(assigned):
        level, mode = experience[i], modes[i]
        occupation, lens = rng.choice(LENSES if level == LEVELS[-1] else LENSES[:-4])
        if level == LEVELS[-1] and i % 3:
            occupation, lens = rng.choice(LENSES[-4:])
        mobile = view_types[i]
        width, height = rng.choice(MOBILE if mobile else LARGE)
        keyboard = rng.random() < (0.22 if not mobile else 0.07)
        entry = DIRECT.get(task, "") if rng.random() < .24 else ""
        by_task[task] += 1
        people.append({
            "id": f"P{i + 1:03d}", "name": " ".join(names[i]), "age": rng.randint(24 if level == LEVELS[-1] else 18, 75),
            "occupation": occupation, "watch_for": lens, "experience": level, "persona_mode": mode,
            "behavior": BEHAVIOR[mode], "width": width, "height": height, "mobile": mobile, "browser": browsers[i],
            "keyboard": keyboard, "group": group, "task": task, "variant": variant,
            "persona_context": rng.choice(CONTEXTS), "focus": focus, "area": area, "objective": objective,
            "entry": "deep" if entry else "home", "anchor": entry,
        })
    assert len(people) == 500 and len(by_task) >= 20
    return people
