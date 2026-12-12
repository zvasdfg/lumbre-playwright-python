"""Multi-decision cooking journeys; all state evidence comes from the rendered portal."""

import re

from playwright.async_api import expect

from .first_visit_food import open_recipe, visible_text


def _meat(v):
    return v.page.locator("#carne .meat-calculator")


def _quick(v):
    return v.page.get_by_test_id("quick-fire-planner")


def _button(c, name):
    return c.get_by_role("button", name=name, exact=True)


async def _arrive(v, section):
    await expect(v.page).to_have_url(re.compile(rf"#{section}$"))


async def _people(v, count, label):
    field = _meat(v).get_by_label("Personas", exact=True)
    await v.step(f"{label}: {count} personas", field.fill(str(count)))
    await expect(field).to_have_value(str(count))


async def _meat_result(v, label):
    value = await visible_text(_meat(v).locator(".meat-amount"))
    v.observe(label, value)
    pieces = _meat(v).locator(".meat-purchase-cut")
    if await pieces.is_visible():
        v.observe(f"Piezas · {label.lower()}", await visible_text(pieces))
    return value


async def _pick_recipe(v, button_name, target):
    await v.go("recetas")
    dialog = await open_recipe(v)
    v.observe("Rendimiento y tiempos sin escalar", await visible_text(dialog.locator(".recipe-sheet-meta")))
    if v.profile.get("action") == "temperaturas":
        doneness = dialog.get_by_role("heading", name="Cómo saber que está listo", exact=True).locator("..")
        v.observe("Punto de cocción en el alimento", await visible_text(doneness))
    await v.step(f"Desde la ficha: {button_name}", _button(dialog, button_name).click())
    await _arrive(v, target)
    panel = _meat(v) if target == "carne" else _quick(v)
    await expect(panel.get_by_label("Preparación", exact=True)).to_have_value(v.profile["dish"])


async def _equipment(v, value, reason):
    selector = _quick(v).get_by_label("Equipo", exact=True)
    await v.step(reason, selector.select_option(value))
    await expect(selector).to_have_value(value)
    return (await selector.locator("option:checked").text_content() or "").strip()


async def _fuel_result(v, label):
    quick = _quick(v)
    quantity = await visible_text(quick.locator(".quick-fire-quantity"))
    v.observe(label, quantity)
    notes = await quick.locator(".quick-fire-note").all_inner_texts()
    if notes:
        v.observe(f"Alcance · {label.lower()}", " | ".join(notes))
    confirm = quick.locator(".quick-fire-confirm")
    if await confirm.is_visible():
        v.observe("Verificación no confirmada", await visible_text(confirm))
    return quantity, notes


def _guard(v, quantity, initial=True):
    if quantity.startswith("Confirma el montaje"):
        if initial:
            v.friction("equipment-confirmation-needed", "No aparece una cantidad hasta comprobar el montaje; no se marcó la casilla sin manual o modelo verificado.")
        return True
    if quantity.startswith("Sin estimación"):
        if initial:
            v.friction("equipment-no-estimate", quantity)
        return True
    return False


async def _quick_to_meat(v):
    await v.step("Abrir el cálculo de carne para el grupo", _button(_quick(v), "Calcular carne").click())
    await _arrive(v, "carne")


async def _meat_to_quick(v):
    await v.step("Llevar este cálculo al combustible", _button(_meat(v), "Calcular combustible").click())
    await _arrive(v, "planificador")


async def _quick_assumptions(v):
    details = _quick(v).locator(".quick-fire-details")
    if await details.is_visible():
        await v.step("Abrir los supuestos antes de confiar en la cifra", details.locator(":scope > summary").click())
        v.observe("Fuentes y supuestos desplegados", await visible_text(details))


async def recipe_fire(v):
    """Recipe first, then verify how a headcount change affects one session of fire."""
    p = v.profile
    await _pick_recipe(v, "Calcular combustible", "planificador")
    label = await _equipment(v, p["equipment"], "Aplicar el equipo que habrá en la reunión")
    v.observe("Equipo elegido", label)
    first, _ = await _fuel_result(v, "Estimación antes de indicar el grupo real")
    await _quick_to_meat(v)
    await _people(v, p["people"], "Poner el número real de comensales")
    purchase = await _meat_result(v, "Compra para el grupo real")
    if p.get("action") in {"more_guests", "grow", "extra_guests"}:
        await _people(v, p["revised_people"], "Actualizar cuando confirman más comensales")
        purchase = await _meat_result(v, "Compra tras nuevas confirmaciones")
    await _meat_to_quick(v)
    await expect(_quick(v).get_by_label("Equipo", exact=True)).to_have_value(p["equipment"])
    final, notes = await _fuel_result(v, "Estimación tras calcular la compra real")
    action = p.get("action", "")
    if action in {"horario", "disponible", "reserva", "pieza"}:
        await _quick_assumptions(v)
    if action in {"temperaturas", "rapido", "diagrama", "pieza"}:
        v.observe("Datos de montaje y temperatura del asador", await visible_text(_quick(v).locator(".quick-fire-facts")))
    v.observe("Contraste de alcance", f"Compra: {purchase}; la salida de combustible {'no cambió' if first == final else 'cambió'} tras ajustar comensales.")
    if _guard(v, final):
        v.decision("Preparar combustible", "Pospone la cifra", "El montaje sigue condicionado o no hay estimación para el equipo; no se asumió compatibilidad.")
    elif any("si no cabe la compra en una tanda" in note.casefold() for note in notes):
        v.friction("quick-estimate-single-batch", "La compra supera la tanda; el cálculo orienta a ajustar duración en el avanzado, pero no calcula número de tandas ni carga total del evento.")
        v.decision("Preparar combustible", "Usa sólo la referencia de una tanda", "Hay una cifra y una compra total, pero primero hay que confirmar qué cabe en el asador.")
    else:
        v.decision("Preparar combustible", "Conserva la estimación", "Obtuvo una referencia del equipo junto a la cantidad de compra; no se interpreta como una medición del consumo real.")


async def event_change(v):
    """Revise headcount and sides, then make an actionable list or compare two mains."""
    p = v.profile
    await _pick_recipe(v, "Calcular carne para esta receta", "carne")
    await _people(v, p["people"], "Primer cálculo de invitados")
    first = await _meat_result(v, "Lista de compra inicial")
    await _people(v, p["revised_people"], "Ajustar cuando cambia el número de invitados")
    revised = await _meat_result(v, "Compra con el nuevo grupo y acompañamientos")
    meat = _meat(v)
    sides = meat.get_by_role("checkbox", name="Incluir acompañamientos", exact=True)
    await v.step("Comparar el escenario sin guarniciones en el cálculo", sides.uncheck())
    without = await _meat_result(v, "Compra con el nuevo grupo y sin acompañamientos")
    v.observe("Efecto de quitar acompañamientos", f"{revised} → {without}")
    action = p.get("action", "")
    if action not in {"without_sides", "no_sides", "sides_off", "guarniciones"}:
        await v.step("Conservar guarniciones para el menú", sides.check())
    if action in {"two_mains", "multiple_proteins", "side_by_side"}:
        cut = meat.get_by_label("Preparación", exact=True)
        alternate = p.get("second_dish") or (
            "pollo-entero" if p["dish"] in {"res-sin-hueso", "ribeye", "res-molida", "costilla-res", "brisket"}
            else "res-sin-hueso"
        )
        await v.step("Probar otra proteína para el mismo grupo", cut.select_option(alternate))
        alternate_label = (await cut.locator("option:checked").text_content()).strip()
        await expect(meat.get_by_label("Personas", exact=True)).to_have_value(str(p["revised_people"]))
        await _meat_result(v, f"Al sustituir la preparación por {alternate_label}")
        v.friction("single-main-in-shopping-list", "Seleccionar la segunda proteína sustituye el primer cálculo; la lista de esta pantalla no reparte porciones entre ambas.")
        await v.step("Volver al platillo principal conservando el grupo", cut.select_option(p["dish"]))
    # The UI still formats and submits its real list, but don't replace the host clipboard.
    # A denied clipboard is also a realistic mobile/in-app browser constraint.
    denied = action in {"clipboard_denied", "share_manually"}
    await v.page.evaluate("""denied => {
        if (!navigator.clipboard) return;
        Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: async value => {
            if (denied) throw new DOMException('Portapapeles denegado en la simulación', 'NotAllowedError');
            window.__journeyCopiedList = value;
        } });
    }""", denied)
    await v.step("Copiar la lista para hacer la compra", _button(meat, "Copiar lista").click())
    feedback = meat.locator(".meat-note[role=status]")
    await expect(feedback).to_contain_text(re.compile(r"Lista copiada|Copia la lista"))
    v.observe("Salida de la lista", await visible_text(feedback))
    editable = meat.get_by_label("Lista para copiar", exact=True)
    if await editable.is_visible():
        list_text = await editable.input_value()
        v.observe("Lista de compra entregada", list_text)
    else:
        list_text = await v.page.evaluate("window.__journeyCopiedList || ''")
        v.observe("Lista de compra entregada al portapapeles aislado", list_text)
    await v.step("Reabrir la receta después de ajustar la compra", _button(meat, "Ver receta").click())
    recipe = v.page.get_by_role("dialog", name=p["dish_name"], exact=True)
    v.observe("Compra en la ficha tras el cambio", await visible_text(recipe.get_by_role("region", name="Herramientas para esta receta")))
    unchanged_batch = await visible_text(recipe.locator(".recipe-sheet-meta"))
    v.observe("Rendimiento de la ficha después del cambio", unchanged_batch)
    card_servings = re.search(r"Rinde con guarniciones\s*(\d+)", unchanged_batch, re.I)
    if card_servings and int(card_servings.group(1)) != p["revised_people"]:
        v.friction("recipe-unscaled-after-headcount", f"El cálculo ya usa {p['revised_people']} personas; la ficha sigue mostrando una tanda de {card_servings.group(1)}. La ficha avisa que sus ingredientes y tiempos son de referencia; no los recalcula.")
    if action == "menu":
        base_ingredients = await visible_text(recipe.locator(".recipe-ingredients"))
        if re.search(r"\bpan(?:es)?\b", base_ingredients.lower()) and not re.search(r"\bpan(?:es)?\b", list_text.lower()):
            v.friction("staple-not-in-shopping-list", "La ficha incluye pan, pero la lista copiada sólo reúne carne y guarniciones. Para la compra, quedó un ingrediente base fuera de ese resumen.")
    if action in {"capacidad", "racks", "guarniciones", "without_sides", "varias_piezas", "two_mains"}:
        await v.step("Desde la ficha actualizada, comprobar el combustible", _button(recipe, "Calcular combustible").click())
        await _arrive(v, "planificador")
        await _equipment(v, p["equipment"], "Aplicar el equipo del evento ampliado")
        quantity, scope = await _fuel_result(v, "Fuego para la configuración del evento")
        _guard(v, quantity)
        if any("si no cabe la compra en una tanda" in note.casefold() for note in scope):
            v.friction("quick-estimate-single-batch", "Después de ajustar comensales, la cifra sigue siendo para la tanda de referencia; la ayuda pide ajustar manualmente si no cabe la compra.")
    if first == revised:
        v.observe("Misma compra para distinto grupo", "Cambió el número de personas, pero el peso redondeado mostrado no cambió; revisar también piezas o peso servido.")
    v.decision("Lista del evento", "Conserva la lista actualizada", "La ficha conserva su tanda original; se puede compartir el resultado de compra de un platillo, no un menú sumado.")


async def limited_equipment(v):
    """Do not claim the user owns a verified add-on; change only to the available alternative."""
    p = v.profile
    await _pick_recipe(v, "Calcular combustible", "planificador")
    v.observe("Primer equipo disponible", await _equipment(v, p["equipment"], "Probar el equipo disponible donde va a cocinar"))
    first, _ = await _fuel_result(v, "Resultado con el equipo original")
    guarded = _guard(v, first)
    if p.get("action") in {"medir", "supuestos"} and p["equipment"] == "kettle":
        await _quick_assumptions(v)
        v.friction("quick-diameter-fixed", "La opción rápida indica Kettle 57 cm · briquetas y no permite cambiar ese diámetro. No se confirmó que la parrilla prestada o modificada mida lo mismo.")
    alternative = p.get("alternate_equipment")
    options = _quick(v).get_by_label("Cómo preparar el costillar", exact=True)
    if guarded and alternative == "horno_electrico" and await options.is_visible():
        await v.step("Buscar una alternativa sin humo para el costillar", options.select_option("hornear"))
        v.observe("Método alternativo elegido", (await options.locator("option:checked").text_content()).strip())
    if alternative and alternative not in {"—", p["equipment"]}:
        reason = "Cambiar al segundo equipo disponible después del aviso" if guarded else "Comparar con el segundo equipo que tiene a mano"
        v.observe("Segundo equipo disponible", await _equipment(v, alternative, reason))
        final, _ = await _fuel_result(v, "Resultado después de cambiar equipo")
    else:
        final = first
    if _guard(v, final, initial=False):
        v.decision("Equipo del evento", "Aplaza el plan de fuego", "Los equipos probados no dan una cifra sin confirmar condiciones; no se recomiendan sustituciones no probadas.")
    elif final.startswith("No necesitas combustible"):
        v.decision("Equipo del evento", "Cambia a la variante de horno", "La interfaz da método y tiempo; indica explícitamente que no calcula electricidad.")
    elif guarded:
        v.decision("Equipo del evento", "Cambia al segundo equipo disponible", "La alternativa mostró una estimación sin marcar una verificación no demostrada.")
    else:
        v.decision("Equipo del evento", "Ya tiene una referencia utilizable", "Al menos un equipo disponible devolvió un presupuesto orientativo, sin prometer una calibración.")


async def _quick_state(v, label):
    quick = _quick(v)
    dish = await quick.get_by_label("Preparación", exact=True).input_value()
    equipment = await quick.get_by_label("Equipo", exact=True).input_value()
    notes = await quick.locator(".quick-fire-note").all_inner_texts()
    v.observe(label, f"Preparación: {dish} · Equipo: {equipment} · {' | '.join(notes)}")
    return (dish, equipment, notes)


async def mobile_return(v):
    """Separate same-tab continuity from a refreshed/bookmarked link."""
    p = v.profile
    await _pick_recipe(v, "Calcular carne para esta receta", "carne")
    await _people(v, p["people"], "Preparar la compra antes de salir a la tienda")
    await _meat_result(v, "Monto anotado durante la primera consulta")
    await _meat_to_quick(v)
    await _equipment(v, p["equipment"], "Elegir su asador")
    before = await _quick_state(v, "Plan antes de la interrupción")
    target = "tienda" if p.get("action") in {"shop", "look_rub", "check_rub"} else "metodo"
    await v.go(target)
    if p.get("action") in {"atras", "historial", "sin_red"}:
        await v.step("Usar Atrás en el navegador para retomar la tarea", v.page.go_back(wait_until="domcontentloaded"))
        await _arrive(v, "planificador")
    else:
        await v.go("planificador")
    same_tab = await _quick_state(v, "Al volver dentro de la misma pestaña")
    assert same_tab == before, (before, same_tab)
    await v.step("Simular la vuelta desde el enlace tras recargar la pestaña", v.page.reload(wait_until="domcontentloaded"))
    await expect(v.page.locator("[data-app-ready=true]")).to_be_visible()
    await _arrive(v, "planificador")
    after = await _quick_state(v, "Al reabrir el enlace tras recargar")
    if before != after:
        changed = []
        if before[0] != after[0]: changed.append("preparación")
        if before[1] != after[1]: changed.append("equipo")
        if before[2] != after[2]: changed.append("compra indicada")
        v.friction("quick-plan-reset-on-reload", f"El enlace conserva la sección; no restablece {', '.join(changed)}. La navegación en la misma pestaña sí mantuvo las opciones.")
        await _quick_to_meat(v)
        await v.step("Recuperar la preparación manualmente", _meat(v).get_by_label("Preparación", exact=True).select_option(p["dish"]))
        await _people(v, p["people"], "Volver a introducir el grupo")
        await _meat_result(v, "Compra después de reponer los datos")
        v.decision("Reanudar la planeación", "Vuelve a ingresar los datos", "Para continuar en una sesión recargada tuvo que seleccionar de nuevo la preparación o los comensales.")
    else:
        v.decision("Reanudar la planeación", "Puede continuar", "La prueba no mostró diferencia entre el estado anterior y el valor inicial de esta combinación.")


async def _show_advanced(v):
    advanced = v.page.locator("#planificador-avanzado")
    if await advanced.get_attribute("open") is None:
        await v.step("Desplegar Planificador avanzado", advanced.locator(":scope > summary").click())
    return advanced.get_by_test_id("fire-planner")


async def reuse_plan(v):
    """Try to carry quick choices into the advanced editor, then save/reopen safely."""
    p = v.profile
    await _pick_recipe(v, "Calcular combustible", "planificador")
    await _equipment(v, p["equipment"], "Aplicar el equipo habitual antes de guardar")
    quick = _quick(v)
    quick_facts = quick.locator(".quick-fire-facts")
    method, heat, time = await quick_facts.locator("dd").all_inner_texts()
    duration_override = await quick_facts.locator("small").all_inner_texts()
    v.observe("Parámetros rápidos antes del avanzado", f"{method} · {heat} · {time} · {' '.join(duration_override)}")
    initial, _ = await _fuel_result(v, "Resultado rápido antes de intentar conservarlo")
    editor = await _show_advanced(v)
    goal = editor.get_by_label("Objetivo de cocción", exact=True)
    equipment = editor.get_by_label("Equipo", exact=True)
    hours = editor.get_by_label("Horas de cocción", exact=True)
    mounting = editor.get_by_label("Tipo de cocción", exact=True)
    before = await goal.input_value(), await equipment.input_value(), await hours.input_value(), await mounting.input_value()
    v.observe("Editor al abrirlo por primera vez", f"Objetivo {before[0]} · equipo {before[1]} · horas {before[2] or 'vacías'} · método {before[3]}.")
    if not before[2]:
        v.friction("advanced-no-prefill-from-quick", "El avanzado abre con horas vacías en vez de traer el tiempo que la vista rápida acaba de mostrar. No se guardó un plan sin volver a definirlo.")

    if _guard(v, initial):
        v.decision("Guardar para otra ocasión", "No guarda una configuración que no puede comprobar", "La estimación rápida requirió confirmar el montaje o no admite ese equipo. No se completó el editor con supuestos.")
        return
    goal_id = {"Ahumar": "ahumar", "Hornear": "hornear", "Asar": "asar"}[method.split(" · ", 1)[0]]
    form_equipment = {"gas_lp": "gas", "gas_natural": "gas"}.get(p["equipment"], p["equipment"])
    if form_equipment == "horno_electrico":
        v.decision("Guardar para otra ocasión", "Conserva la alternativa fuera del avanzado", "Horno eléctrico está en el cálculo rápido, no es un equipo del editor avanzado.")
        return
    await v.step("Volver a elegir el objetivo que mostraba el cálculo rápido", goal.select_option(goal_id))
    await v.step("Volver a indicar el equipo del que dispone", equipment.select_option(form_equipment))
    if form_equipment == "kettle":
        await v.step("Usar las briquetas que mostraba el cálculo rápido", editor.get_by_label("Combustible principal", exact=True).select_option("briquetas"))
    if form_equipment == "gas" and p["equipment"] == "gas_natural":
        await v.step("Conservar gas natural, no gas LP", editor.get_by_label("Combustible principal", exact=True).select_option("gas_natural"))
    if goal_id == "asar" and re.search(r"combinado", method, re.I):
        await v.step("Recuperar el montaje de dos zonas", mounting.select_option("dos_zonas"))
    elif goal_id == "asar" and method.endswith("Indirecto"):
        await v.step("Recuperar el montaje indirecto", mounting.select_option("indirecto"))
    # Use the upper end of the displayed estimate, explicitly as an input, not a safety recommendation.
    range_end = re.split(r"[–—]", duration_override[0] if duration_override else time)[-1]
    whole = re.search(r"(\d+)\s*h\b", range_end)
    minutes = re.search(r"(\d+)\s*min\b", range_end)
    duration = (int(whole.group(1)) if whole else 0) + (int(minutes.group(1)) / 60 if minutes else 0)
    if duration <= 0:
        v.decision("Guardar para otra ocasión", "Aplaza el guardado", f"No se pudo trasladar de forma inequívoca el tiempo mostrado: {time}.")
        return
    hours_text = f"{duration:.2f}".rstrip("0").rstrip(".")
    celsius = re.search(r"\d+", heat)
    if celsius:
        await v.step("Trasladar la temperatura de referencia del asador", editor.get_by_label("Temperatura de trabajo", exact=True).fill(celsius.group(0)))
    await v.step("Trasladar una duración desde la ventana visible", hours.fill(hours_text))
    if await editor.locator(".planner-check input:visible").count():
        v.decision("Guardar para otra ocasión", "Pospone la ficha", "El editor volvió a pedir una verificación de modelo; no se marcó sin comprobar.")
        return
    await v.step("Construir la ficha de fuego", _button(editor, "Construir plan de fuego").click())
    await expect(editor.get_by_role("status", name="Plan de fuego listo", exact=True)).to_be_visible()
    name = f"{p['name'].split()[0]} · {p['dish_name']}"
    await v.step("Nombrar el plan para reconocerlo al volver", editor.get_by_label("Nombre del plan", exact=True).fill(name))
    await v.step("Guardar el plan en este navegador", _button(editor, "Guardar plan").click())
    await expect(editor.get_by_test_id("fire-presets").get_by_role("heading", name=name, exact=True)).to_be_visible()
    v.observe("Confirmación y alcance del guardado", await visible_text(editor.locator(".preset-message")))
    await v.step("Recargar para verificar el guardado", v.page.reload(wait_until="domcontentloaded"))
    await expect(v.page.locator("[data-app-ready=true]")).to_be_visible()
    editor = await _show_advanced(v)
    cards = editor.get_by_test_id("fire-presets")
    await expect(cards.get_by_role("heading", name=name, exact=True)).to_be_visible()
    await v.step("Recuperar el plan de fuego por su nombre", _button(cards, f"Editar plan {name}").click())
    await expect(editor.get_by_label("Horas de cocción", exact=True)).to_have_value(hours_text)
    await expect(editor.get_by_label("Equipo", exact=True)).to_have_value(form_equipment)
    v.observe("Plan recuperado tras recarga", f"{name} · {hours_text} h · {form_equipment} (mismo navegador).")
    if p.get("action") == "duplicar":
        await v.step("Duplicar el plan para registrar una segunda prueba", _button(cards, f"Duplicar plan {name}").click())
        copy_name = await editor.get_by_label("Nombre del plan", exact=True).input_value()
        assert copy_name and copy_name != name
        different_hours = min(duration + .5, 48)
        await v.step("Cambiar la duración sólo en la copia", editor.get_by_label("Horas de cocción", exact=True).fill(f"{different_hours:g}"))
        await v.step("Guardar la copia sin reemplazar el original", _button(editor, "Guardar plan").click())
        await expect(cards.get_by_role("heading", name=copy_name, exact=True)).to_be_visible()
        await expect(cards.get_by_role("heading", name=name, exact=True)).to_be_visible()
        v.observe("Plan original y copia conservados", f"{name} · {hours_text} h | {copy_name} · {different_hours:g} h.")
    if p.get("action") in {"delegar", "relevo", "archivar", "persistencia"}:
        await v.step("Abrir la ficha imprimible para poder delegar el fuego", _button(cards, f"Imprimir plan {name}").click())
        print_sheet = v.page.get_by_role("dialog", name=name, exact=True)
        plan_facts = print_sheet.locator(".fire-plan-facts").filter(has=v.page.get_by_text("Objetivo", exact=True))
        v.observe("Ficha local lista para revisar (no se imprimió)", await visible_text(plan_facts))
        await v.step("Cerrar la vista de impresión, sin exportar ni enviar", _button(print_sheet, "Cerrar plan imprimible").click())
    v.decision("Guardar para otra ocasión", "Recupera el plan local", "La biblioteca avanzó de receta a archivo reutilizable después de trasladar los valores a mano; la ficha persistió tras recargar.")
