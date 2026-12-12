"""Editorial priorities grounded in named scenarios, not designer vote counts."""


def prioritize(data):
    by_id = {row["id"]: row for row in data["visitas"] if not row["error_del_guion"]}
    findings = []

    def includes(id_, code):
        return any(f["id"] == code for f in by_id.get(id_, {}).get("fricciones", ()))

    def add(priority, title, fact, proposal, *cases):
        findings.append({"priority": priority, "title": title, "fact": fact,
                         "proposal": proposal, "casos": [c for c in cases if c in by_id]})

    if includes("D069", "cambio-unidad-reinterpreta-temperatura-manual"):
        add("Corregir primero", "Cambiar la unidad no debe cambiar lo que se programó",
            "Héctor escribió 180 con °C, cambió la unidad a °F y la guía aceptó 180 °F. Hay un aviso dentro del ajuste de unidades, pero el campo vuelve sin marcarse como pendiente.",
            "Conservar la temperatura física al convertir, también en etapas; si hay que reinterpretar un dato manual, pedir confirmación explícita junto al valor antes de construir o imprimir. La alerta debe llevar al control afectado.",
            "D069", "D068", "D071")

    if includes("D063", "horno-no-llega-al-resumen-de-receta"):
        add("Corregir primero", "La receta debe respetar el método elegido",
            "Germán eligió Hornear sin humo para el costillar de cerdo. El calculador mostró 1 h 30 min–2 h, pero Ver receta abrió el encabezado de 4–5 h en asador. La variante de horno sí existe más abajo.",
            "Llevar la variante activa al encabezado de la ficha y dejar asador como alternativa. No duplicar recetas ni extrapolar ajustes de temperatura o tiempo.",
            "D063", "D065", "D066")

    if includes("D035", "historial-y-ficha-fuera-de-sincronia"):
        add("Tienda", "Atrás y la ficha abierta deben corresponder",
            "En la prueba de Cecilia, Atrás cambió la dirección a #recetas pero dejó el sazonador abierto. Gabriel y Renata verificaron además que recargar la URL no restaura el producto consultado. La vuelta explícita desde la receta funcionó.",
            "Resolver primero el cierre o restauración con Atrás. Después probar una dirección compartible por sazonador y usar flechas distintas para abrir una ficha dentro del portal y salir a Tiendanube.",
            "D035", "D025", "D030", "D034", "D029")

    if includes("D048", "impresion-no-lleva-calculo-del-grupo"):
        add("Ganancia pequeña y clara", "Decir qué se imprime antes de imprimir",
            "Lorena tenía un cálculo para ocho comensales; en modo impresión se mostró la receta base para cuatro y no el cálculo de compra. El documento base es válido, pero el botón no distingue esos alcances.",
            "Usar «Imprimir receta base» si hay cálculo personal activo. Evaluar una salida de compra aparte que no haga pasar los tiempos base por tiempos personalizados.",
            "D048")

    if includes("D076", "lab-busqueda-tildes"):
        add("Ganancia pequeña y clara", "Blend Creator: arreglar la búsqueda y el camino de recuperación",
            "En la consulta de Araceli, «limon» encontró dos componentes y «limón» ninguno. Con otro filtro activo, la búsqueda compatible queda oculta sin una salida como la del Recetario. Guardar con alias de dos caracteres queda bloqueado y el mínimo no aparece junto al campo.",
            "Compartir la normalización de tildes del Recetario; indicar cuándo un filtro oculta coincidencias y explicar el requisito del alias y el exceso del lote junto al control.",
            "D076", "D077", "D078", "D082", "D083")

    if includes("D090", "lab-eliminar-sin-deshacer"):
        add("Evitar pérdida de trabajo", "Separar estados sin perder el borrador",
            "Karla recargó y encontró la ficha guardada, pero el borrador quedó vacío. Olivia eliminó una ficha de prueba y no hubo Deshacer. Otro caso volvió a añadir un ingrediente retirado con su campo de gramos vacío.",
            "Explicar qué se conserva al recargar, considerar un borrador local independiente y ofrecer Deshacer al eliminar una ficha o retirar un ingrediente pesado.",
            "D086", "D090", "D084", "D087")

    if includes("D093", "almanaque-zoom-reinicia-al-avanzar"):
        add("Accesibilidad del Almanaque", "Ampliar debe funcionar como modo de lectura",
            "Rita amplió una lámina, pero volver a avanzar repuso el ajuste de página. Ulises pulsó flecha derecha para recorrer una lámina más ancha que el marco y saltó a la siguiente. El control Ampliar sí existe y funciona.",
            "Conservar el zoom al pasar de lámina y permitir recorrer el contenido ampliado con teclado. El índice por temas y una transcripción de láminas prácticas pueden seguir sin rediseñar el arte.",
            "D093", "D096", "D092", "D098")

    if all(i in by_id and not by_id[i]["fricciones"] for i in ("D004", "D013", "D014", "D029", "D038", "D097")):
        add("Conservar", "Los arreglos útiles no necesitan otro rediseño",
            "Funcionaron la ubicación del menú con enlace directo, el foco de Comprar, la modalidad con teclado y Escape, la recuperación de foco entre receta y producto, el filtro que no recomienda carne para una consulta incompatible y el movimiento reducido del lector.",
            "Proteger estos comportamientos con las regresiones existentes al tocar el historial y los formularios. No volver a reorganizar la portada por esta simulación.",
            "D004", "D013", "D014", "D029", "D038", "D097")

    return findings
