"""Tool journeys for the fictional first-visit study. All results are read from the UI."""

import re

from playwright.async_api import expect

_WAIT = 4_500


async def _text(locator) -> str:
    await expect(locator).to_be_visible(timeout=_WAIT)
    return " ".join((await locator.inner_text(timeout=_WAIT)).split())


async def meat(visit):
    await visit.go("carne")
    page, profile = visit.page, visit.profile
    calculator = page.locator("#carne .meat-calculator")
    preparation = calculator.get_by_label("Preparación", exact=True)
    await visit.step(
        f"Elegir {profile['dish_name']}",
        preparation.select_option(profile["dish"], timeout=_WAIT),
    )
    people = calculator.get_by_label("Personas", exact=True)
    await visit.step(
        f"Ajustar el grupo a {profile['people']} personas",
        people.fill(str(profile["people"]), timeout=_WAIT),
    )
    await expect(people).to_have_value(str(profile["people"]), timeout=_WAIT)
    amount = calculator.locator(".meat-amount")
    await expect(amount).to_contain_text("peso crudo", timeout=_WAIT)
    await expect(calculator.locator(".meat-weight-facts")).to_contain_text(
        "Para servir a tu grupo", timeout=_WAIT
    )
    visit.observe("Peso crudo en la lista", await _text(amount))
    visit.observe("Peso comestible y porción", await _text(calculator.locator(".meat-weight-facts")))
    for selector, label in (
        (".meat-purchase-cut", "Piezas de compra"),
        (".meat-recipe-reference", "La receta base"),
    ):
        note = calculator.locator(selector)
        if await note.is_visible():
            visit.observe(label, await _text(note))
    sides = calculator.locator(".meat-sides li")
    await expect(sides.first).to_be_visible(timeout=_WAIT)
    visit.observe("Acompañamientos sugeridos", "; ".join(await sides.all_inner_texts()))


async def fuel(visit):
    await visit.go("planificador")
    page, profile = visit.page, visit.profile
    calculator = page.get_by_test_id("quick-fire-planner")
    await expect(calculator.get_by_role("heading", name="Calculador de combustible", exact=True)).to_be_visible(
        timeout=_WAIT
    )
    await visit.step(
        f"Elegir {profile['dish_name']}",
        calculator.get_by_label("Preparación", exact=True).select_option(profile["dish"], timeout=_WAIT),
    )
    equipment = calculator.get_by_label("Equipo", exact=True)
    if await equipment.input_value(timeout=_WAIT) != profile["equipment"]:
        await visit.step("Elegir el equipo previsto", equipment.select_option(profile["equipment"], timeout=_WAIT))
    selected_label = (await equipment.locator("option:checked").text_content(timeout=_WAIT) or "").strip()
    visit.observe("Equipo elegido", selected_label)
    facts = calculator.locator(".quick-fire-facts")
    await expect(facts).to_contain_text("Cocción orientativa", timeout=_WAIT)
    visit.observe("Punto de partida", await _text(facts))
    quantity = calculator.locator(".quick-fire-quantity")
    await expect(quantity.locator("strong")).to_have_text(
        re.compile(r"Prepara|Confirma el montaje|Sin estimación para este equipo|No necesitas combustible"),
        timeout=_WAIT,
    )
    outcome = await _text(quantity)
    visit.observe("Respuesta de combustible", outcome)
    if outcome.startswith("Confirma el montaje"):
        # Do not check a box attesting to a real setup that the fixture does not know.
        required = await _text(calculator.locator(".quick-fire-confirm"))
        visit.friction("equipo-requiere-verificacion", f"La cifra queda pendiente. El portal pide: {required}")
    elif outcome.startswith("Sin estimación para este equipo"):
        visit.friction("combinacion-sin-estimacion", outcome)


async def advanced(visit):
    await visit.go("planificador")
    page, profile = visit.page, visit.profile
    wrapper = page.locator("#planificador-avanzado")
    summary = wrapper.locator(":scope > summary")
    await expect(summary).to_have_text("Planificador avanzado", timeout=_WAIT)
    if await wrapper.get_attribute("open", timeout=_WAIT) is None:
        await visit.step("Abrir el planificador avanzado", summary.click(timeout=_WAIT))
    await expect(wrapper).to_have_attribute("open", "", timeout=_WAIT)
    editor = wrapper.get_by_test_id("fire-planner")
    selected = profile["equipment"]
    equipment_id = "gas" if selected == "gas_lp" else selected
    # These are modes already supported without a model-specific confirmation.
    goal = "ahumar" if equipment_id in {"offset", "pellets"} else "asar"
    await visit.step(
        "Elegir un objetivo compatible para la prueba",
        editor.get_by_label("Objetivo de cocción", exact=True).select_option(goal, timeout=_WAIT),
    )
    equipment = editor.get_by_label("Equipo", exact=True)
    if await equipment.input_value(timeout=_WAIT) != equipment_id:
        await visit.step("Seleccionar el equipo en el editor", equipment.select_option(equipment_id, timeout=_WAIT))
    hours = "4" if goal == "ahumar" else "2"
    await visit.step(
        f"Introducir {hours} horas de prueba",
        editor.get_by_label("Horas de cocción", exact=True).fill(hours, timeout=_WAIT),
    )
    await expect(editor.locator(".planner-check input:visible")).to_have_count(0, timeout=_WAIT)
    await visit.step(
        "Construir el plan sin guardar ni imprimir",
        editor.get_by_role("button", name="Construir plan de fuego", exact=True).click(timeout=_WAIT),
    )
    await expect(editor.get_by_role("status", name="Plan de fuego listo", exact=True)).to_be_visible(timeout=_WAIT)
    amount = editor.locator(".planner-result .fire-fuel-estimate")
    visit.observe("Consumo indicado por la guía", await _text(amount.get_by_role("heading")))
    budget = amount.locator("dl")
    if await budget.is_visible():
        visit.observe("Presupuesto y reserva", await _text(budget))
    await expect(editor.get_by_test_id("fire-presets").locator("article")).to_have_count(0, timeout=_WAIT)


async def method(visit):
    await visit.go("metodo")
    page = visit.page
    section = page.locator("#metodo")
    visit.observe("Título del Método", await _text(section.get_by_role("heading", level=2)))
    principles = section.locator(".knowledge-grid article")
    await expect(principles).to_have_count(4, timeout=_WAIT)
    for article in await principles.all():
        await article.scroll_into_view_if_needed(timeout=_WAIT)
        visit.observe("Principio documentado", await _text(article))
    await visit.go("planificador")
    quick_heading = page.get_by_test_id("quick-fire-planner").get_by_role("heading", level=2)
    visit.observe("Regreso a una herramienta", await _text(quick_heading))
