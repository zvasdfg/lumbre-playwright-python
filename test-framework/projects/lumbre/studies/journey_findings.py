"""Editorial synthesis bounded to the probes in the captured browser traces."""


def synthesize_insights(study):
    rows = [row for row in study["visitas"] if not row["error_del_guion"]]
    findings = []

    def count(code):
        return sum(any(f["id"] == code for f in row["fricciones"]) for row in rows)

    def choice(outcome):
        return sum(any(d["elige"].startswith(outcome) for d in row["decisiones"]) for row in rows)

    def observed(label):
        return sum(any(e["etiqueta"] == label for e in row["evidencia"]) for row in rows)

    def add(title, fact, next_step, examples):
        findings.append({"title": title, "fact": fact, "next": next_step, "examples": examples})

    find_return = count("compra-retorno-desde-receta")
    comparison = count("compra-comparacion-en-fichas")
    returns_ok = observed("Regreso a la receta")
    products_returned = observed("Regreso al producto")
    if find_return:
        add("Tienda: volver al frasco sin recomenzar",
            f"En {find_return} recorridos de producto → receta, cerrar la ficha no restauró el producto. El recorrido inverso sí devolvió el foco a la receta en {returns_ok} comprobaciones. Para comparar usos e ingredientes, los {comparison} casos diseñados para comparar abrieron dos fichas; los frascos mostraban el mismo precio y peso en el portal.",
            "Restaurar la ficha de producto de origen y su posición. Mostrar en cada tarjeta una línea de uso distintivo; probar eso antes de construir un comparador para sólo cuatro productos.",
            ["J001", "J002", "J005", "J017"])
    elif products_returned:
        compared = f" Los {comparison} casos de comparación todavía abrieron dos fichas para cotejar sus ingredientes y usos." if comparison else ""
        add("Tienda: el regreso recupera el producto",
            f"En {products_returned} recorridos se recuperaron la ficha de producto de origen y el foco en el disparador de la receta, sin tener que buscar de nuevo el frasco.{compared}",
            "Conservar ambos sentidos de regreso en las pruebas. La comparación rápida de usos sería un cambio distinto.",
            [row["id"] for row in rows if any(e["etiqueta"] == "Regreso al producto" for e in row["evidencia"])][:5])

    quick_reload = count("quick-plan-reset-on-reload")
    prefill = count("advanced-no-prefill-from-quick")
    saved = choice("Recupera el plan local")
    if quick_reload or prefill:
        add("Reanudar el cálculo rápido sin capturar todo de nuevo",
            f"Al recargar, {quick_reload} recorridos de reanudación perdieron uno o más datos del cálculo rápido. En {prefill} aperturas ensayadas el avanzado no trajo la duración del rápido. Los {saved} planes avanzados que se guardaron sí se recuperaron en el mismo navegador.",
            "Guardar un borrador rápido en el dispositivo, con «Retomar» y «Empezar de cero». Ofrecer «Usar este cálculo en el avanzado» como acción explícita; no sobrescribir un plan existente ni dar por validado un equipo.",
            ["J051", "J055", "J062", "J065"])

    wrong_scope = count("menu-especifico-fuera-del-catalogo")
    adopted = choice("Adapta el plan")
    left = choice("Conserva su idea y sale sin receta exacta")
    observed_gates = observed("Búsqueda sin sugerencias incompatibles")
    if wrong_scope:
        examples = " ".join(f"Para «{row['first_query']}» se ofreció: {e['valor']}." for row in rows
                            if row["id"] in {"J092", "J097"}
                            for e in row["evidencia"] if e["etiqueta"] == "Alternativas ofrecidas")
        if observed_gates:
            examples = f" En {observed_gates} de esas búsquedas el sitio indicó que no había una receta compatible y ofreció explorar el catálogo por separado." + (f" {examples}" if examples else "")
        elif examples:
            examples = f" {examples}"
        add("No tratar una restricción de menú como una palabra más",
            f"Entre {wrong_scope} búsquedas fuera del catálogo diseñadas para probar sustituciones, {adopted} perfiles podían adaptar la comida y {left} mantuvieron su restricción.{examples}",
            "Mantener las sugerencias separadas de la exploración del catálogo y verificar casos de proteína, dieta, corte y método. No hace falta agregar una receta para cada frase.",
            ["J091", "J092", "J093", "J097"])

    batch = count("quick-estimate-single-batch")
    fixed = count("recipe-unscaled-after-headcount")
    missing_bread = count("staple-not-in-shopping-list")
    if batch or fixed or missing_bread:
        facts = []
        if fixed:
            facts.append(f"En {fixed} recorridos la ficha no reflejó todos los datos de la compra ajustada.")
        if missing_bread:
            facts.append(f"En {missing_bread} recorridos el pan de la receta faltó en la lista copiada.")
        if batch:
            facts.append(f"En {batch} recorridos la estimación de combustible cubrió una tanda, no toda la compra.")
        codes = {"recipe-unscaled-after-headcount", "staple-not-in-shopping-list", "quick-estimate-single-batch"}
        add("Distinguir la compra del grupo y el combustible por tanda",
            " ".join(facts),
            "Conservar las cantidades del grupo al copiar o imprimir. No multiplicar tiempos ni combustible por invitado; indicar el alcance por tanda.",
            [row["id"] for row in rows if any(f["id"] in codes for f in row["fricciones"])][:5])

    yield_note = count("compra-rendimiento-sin-referencia")
    if yield_note:
        add("Tienda: ayudar a decidir si alcanza un frasco",
            f"En {yield_note} recorridos receta → producto, el portal relacionó la receta con el SKU, pero la cantidad se dejó «al gusto». La presentación y la guía de uso no permiten deducir cuántos frascos llevar para la compra calculada.",
            "Validar en cocina una dosis de aplicación por kilo y mostrar un rango de rendimiento sólo si hay base. No revelar la fórmula ni deducir dosis del peso del frasco. Dejar envío y existencias para la tienda mientras no haya un dato confiable en el portal.",
            ["J006", "J011", "J017"])

    almanac = count("consulta-sin-paso-a-cocinar")
    zoom = observed("Ampliación en móvil")
    if almanac:
        add("Almanaque y Blend Creator: aprovechar lo que ya funciona",
            f"En {almanac} consultas de lámina hizo falta cerrar el lector para seguir a receta o fuego. El control de ampliar ya existe{f' y se accionó en {zoom} sesiones móviles' if zoom else ''}. La fórmula del usuario ya abre una ficha imprimible, aunque no se verificó un borrador editable que se transfiera entre dispositivos.",
            "Primero enlazar láminas útiles desde sus recetas y explicar el guardado local. No duplicar ni el zoom ni el PDF. Si se prueba compartir una mezcla, que sea opcional y sólo con la del usuario.",
            ["J079", "J081", "J085", "J087"])

    return findings
