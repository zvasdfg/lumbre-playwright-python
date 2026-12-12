"""Inputs for synthetic browser journeys only. No participants or observed opinions."""

_DISHES = (
    ("res-sin-hueso", "Carne asada · arrachera o bistec", "arrachera", "LMB-F-002"),
    ("ribeye", "Ribeye sin hueso", "ribeye", "LMB-F-002"),
    ("res-molida", "Hamburguesas", "hamburguesas", "LMB-F-002"),
    ("costilla-res", "Costillar de res", "costillar de res", "LMB-F-002"),
    ("brisket", "Brisket", "brisket", "LMB-F-002"),
    ("costilla-cerdo", "Costillar de cerdo", "costillar de cerdo", "LMB-F-003"),
    ("cerdo-sin-hueso", "Cerdo asado · lomo o bistec", "lomo", "LMB-F-003"),
    ("espaldilla-cerdo", "Pulled pork", "pulled pork", "LMB-F-003"),
    ("pollo-entero", "Pollo entero asado", "pollo entero", "LMB-F-004"),
    ("pollo-hueso", "Pollo en piezas", "muslos", "LMB-F-004"),
    ("pollo-sin-hueso", "Pechuga de pollo", "pechuga", "LMB-F-004"),
    ("pavo-entero", "Pavo entero asado", "pavo entero", "LMB-F-004"),
    ("filete-pescado", "Filete de pescado", "filete de pescado", "LMB-F-001"),
    ("camaron-limpio", "Camarones a la parrilla", "camarones", "LMB-F-001"),
)

# Occupation is a fictional context, not a proxy for age, skill, or accessibility.
_VIEWS = (
    ("Ingeniería industrial", "Separar el dato de entrada de una estimación y su unidad."),
    ("Ingeniería mecánica", "Distinguir el montaje térmico de la temperatura del alimento."),
    ("Ingeniería de software", "Reconocer qué estado cambia al navegar y cuál se conserva."),
    ("Medicina general", "Localizar advertencias importantes sin leer textos repetidos."),
    ("Enfermería", "Ubicar rápidamente una referencia verificable en una consulta corta."),
    ("Diseño gráfico", "Distinguir la acción principal por jerarquía, no sólo por color."),
    ("Diseño de producto", "Entender qué ocurrirá antes de tocar un botón."),
    ("Edición de contenidos", "Usar los mismos términos para una acción en todas las vistas."),
    ("Labores del hogar", "Pasar de una cantidad estimada a una lista fácil de consultar."),
    ("Cuidados familiares", "Poder interrumpir y retomar sin perder la preparación elegida."),
    ("Pitmaster", "Ver si los supuestos cambian según el equipo y el tamaño de la tanda."),
    ("Cocina de restaurante", "Identificar qué corresponde a la receta base y qué cambia por ración."),
    ("Administración de restaurante", "Confirmar presentación, precio y siguiente paso por separado."),
    ("Cocina aficionada", "Entender los términos sin depender de conocimiento previo de parrilla."),
    ("Logística y reparto", "Diferenciar la cantidad que se compra del volumen que se cocina."),
    ("Evaluación de accesibilidad", "Reconocer botones y campos por su nombre y comprobar el foco."),
    ("Docencia", "Encontrar conceptos antes de leer reglas y referencias más extensas."),
    ("Panadería", "Leer cantidades y abreviaturas sin confundir unidades o porciones."),
    ("Fotografía", "Usar las imágenes como orientación sin esconder la información esencial."),
    ("Contaduría", "Identificar qué cifra es total y qué cifras ya están incluidas."),
    ("Comercio independiente", "Reconocer una salida a otra tienda antes de abrirla."),
    ("Mantenimiento", "Encontrar el control correcto sin volver al inicio para orientarse."),
    ("Estudiante de gastronomía", "Consultar una técnica y regresar a la tarea principal."),
    ("Transporte", "Completar una consulta corta desde una pantalla compacta."),
    ("Gestión de eventos", "Entender qué cambia al ajustar el número de personas."),
    ("Jardinería", "Navegar por nombres concretos y recuperarse de un término sin resultados."),
)

_EXPERIENCE = (
    "Primera parrillada a cargo",
    "Cocina casera habitual, poca parrilla",
    "Asados de fin de semana",
    "Manejo habitual de parrilla y dos zonas",
    "Ahumados frecuentes, primera visita al portal",
    "Experiencia de servicio, primera visita al portal",
)

_SMALL_SCREENS = ((320, 568), (360, 740), (375, 667), (390, 844), (412, 915), (430, 932))
_LARGE_SCREENS = ((768, 1024), (820, 1180), (1024, 768), (1280, 800), (1440, 900))
_EQUIPMENT_LABELS = {
    "kettle": "kettle con briquetas",
    "kamado": "kamado",
    "gas_lp": "parrilla de gas LP",
    "pellets": "ahumador de pellets",
    "offset": "ahumador offset",
}
_BASE_EQUIPMENT = ("kettle", "kamado", "gas_lp", "pellets")
_SMOKED_DISHES = {"costilla-res", "brisket", "costilla-cerdo", "espaldilla-cerdo"}

_GOALS = {
    "recipe": (
        "Encontrar «{query}» en el recetario y abrir la ficha de {dish_name}.",
        "Buscar {dish_name} y distinguir sus ingredientes de los acompañamientos.",
        "Consultar la ficha de {dish_name} para saber qué montaje propone.",
        "Localizar {dish_name}, verificar el nombre del platillo y leer su primer paso.",
        "Abrir la receta de {dish_name} y ubicar el sazonador que utiliza.",
    ),
    "meat": (
        "Calcular cuánto comprar en crudo para preparar {dish_name} para {people} personas.",
        "Ajustar a {people} personas y comparar compra en crudo con carne para servir.",
        "Planear {dish_name} para {people} personas y localizar las guarniciones.",
        "Dimensionar la compra de {dish_name} para {people} sin calcularla de memoria.",
        "Preparar una compra para {people} personas y verificar si la cifra incluye hueso.",
    ),
    "fuel": (
        "Estimar qué combustible tener a mano para {dish_name} con {equipment}.",
        "Elegir {equipment} y ver si admite la preparación de {dish_name}.",
        "Consultar el combustible de referencia para {dish_name} sin abrir el avanzado.",
        "Cambiar al equipo {equipment} y distinguir la cantidad prevista de la carga inicial.",
        "Comprobar la estimación y los supuestos para {dish_name} en {equipment}.",
    ),
    "product": (
        "Abrir la ficha de {sku} y localizar el destino oficial de compra.",
        "Revisar {sku}, su presentación y el enlace a la tienda, sin hacer un pedido.",
        "Verificar que la ficha y el enlace de compra correspondan a {sku}.",
        "Consultar el sazonador {sku} antes de decidir si abrir la tienda.",
        "Identificar qué se compra con {sku} y navegar sólo hasta el enlace de venta.",
    ),
    "combo": (
        "Desde {dish_name}, calcular carne para {people} y continuar a combustible.",
        "Usar la receta de {dish_name} para llevar la misma preparación a ambos calculadores.",
        "Pasar de {dish_name} a una compra para {people} y estimar la tanda en {equipment}.",
        "Comprobar que la receta y las cantidades para {people} no se confundan al cambiar de herramienta.",
        "Preparar {dish_name}: abrir ficha, ajustar el grupo a {people} y revisar el fuego.",
    ),
    "blend": (
        "Explorar un ingrediente y guardar un primer blend sólo en el navegador.",
        "Abrir la ficha de un componente, añadirlo y conservar con un nombre la mezcla.",
        "Buscar ingredientes del Blend Creator y guardar una prueba sin crear una cuenta.",
        "Reconocer la diferencia entre consultar un componente y agregarlo a una mezcla guardable.",
        "Crear un pequeño lote de prueba y verificar que puede guardarse localmente.",
    ),
    "almanac": (
        "Abrir el Almanaque, elegir un tema y poder volver al portal.",
        "Consultar una lámina de referencia y cerrar el lector sin cambiar de sitio.",
        "Localizar dónde se elige una página y leer una sin recorrer todo el archivo.",
        "Distinguir el Almanaque de las recetas y entrar a una sola ficha de consulta.",
        "Abrir el lector de consulta, seleccionar un tema y recuperar el punto de partida.",
    ),
    "method": (
        "Leer un principio del Método Lumbre y volver a una herramienta desde la navegación.",
        "Localizar dónde se explica el manejo del fuego y regresar a las herramientas.",
        "Consultar el Método antes de elegir una acción sin confundirlo con un recetario.",
        "Abrir el Método, identificar la explicación de una zona de calor y volver a planear.",
        "Leer cómo organiza Lumbre su preparación y retomar la navegación principal.",
    ),
    "advanced": (
        "Abrir el planificador avanzado voluntariamente y construir una guía sin guardarla.",
        "Encontrar dónde personalizar las horas y generar el plan de fuego de prueba.",
        "Distinguir el cálculo rápido del avanzado y construir un plan sin imprimirlo.",
        "Entrar al editor avanzado, elegir el equipo y generar su guía local.",
        "Localizar el nivel avanzado y obtener un plan sin modificar otros flujos.",
    ),
    "recovery": (
        "Recuperarse de una búsqueda sin resultados y abrir la receta de {dish_name}.",
        "Encontrar {dish_name} después de escribir primero un término inexacto.",
        "Usar una segunda búsqueda para salir del estado vacío y llegar a {dish_name}.",
        "Identificar qué hacer si la primera búsqueda no devuelve recetas y probar «{query}».",
        "Corregir una búsqueda sin coincidencias y recuperar la ficha de {dish_name}.",
    ),
}


def build_profiles() -> list[dict]:
    """Produce the same 100 cases on every run, 10 per route and 75 home entries."""
    profiles = []
    for route_index, (route, intentions) in enumerate(_GOALS.items()):
        for slot in range(10):
            number = route_index * 10 + slot + 1
            dish, dish_name, query, sku = _DISHES[(route_index * 7 + slot * 5) % len(_DISHES)]
            people = 2 + (route_index * 5 + slot * 7 + 3) % 17
            equipment = _BASE_EQUIPMENT[(route_index + slot) % len(_BASE_EQUIPMENT)]
            if dish in _SMOKED_DISHES and (route_index + slot) % 2 == 0:
                equipment = "offset"
            occupation, lens = _VIEWS[(number * 11 + 7) % len(_VIEWS)]
            mobile = (slot * 7 + route_index * 3) % 10 < (7 if route_index < 7 else 6)
            sizes = _SMALL_SCREENS if mobile else _LARGE_SCREENS
            width, height = sizes[(number * 7 + route_index) % len(sizes)]
            deep = (slot * 3 + route_index * 7) % 10 < (3 if route_index % 2 == 0 else 2)
            profiles.append({
                "id": f"P{number:03}",
                "age": 18 + (number * 19 + 7) % 58,
                "occupation": occupation,
                "experience": _EXPERIENCE[(number * 5 + route_index * 3) % len(_EXPERIENCE)],
                "width": width,
                "height": height,
                "entry": "deep" if deep else "home",
                "route": route,
                "dish": dish,
                "dish_name": dish_name,
                "query": query,
                "people": people,
                "equipment": equipment,
                "sku": sku,
                "goal": intentions[slot % len(intentions)].format(
                    dish_name=dish_name, query=query, people=people,
                    equipment=_EQUIPMENT_LABELS[equipment], sku=sku,
                ),
                "lens": lens,
            })
    return profiles
