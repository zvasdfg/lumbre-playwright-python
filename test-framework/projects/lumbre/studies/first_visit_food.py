"""Synthetic first-visit journeys for the recipe catalog, commerce and connected tools."""
import re
from urllib.parse import urlsplit

from playwright.async_api import expect


TIMEOUT = 5000
_UNMATCHED_SEARCHES = {
    "arrachera": "arrachera encebollada",
    "ribeye": "rib eye",
    "hamburguesas": "hamburgesas",
    "costillar de res": "costillas de res bbq",
    "brisket": "pecho de res en ahumador",
    "costillar de cerdo": "costillas bbq",
    "lomo": "lomo al pastor",
    "pulled pork": "cerdo deshebrado",
    "pollo entero": "pollo a la naranja",
    "muslos": "piernas al carbón",
    "pechuga": "pechugas a la plancha",
    "pavo entero": "pavo ahumado navideño",
    "filete de pescado": "huachinango",
    "camarones": "brochetas de camarón",
}


async def visible_text(locator) -> str:
    await expect(locator).to_be_visible(timeout=TIMEOUT)
    return " ".join((await locator.inner_text(timeout=TIMEOUT)).split())


async def review_group_recipe(visit, sheet, guests, purchase, *, burgers=False, printing=False):
    """Compare visible recipe facts with the actual calculator result, not a second yield model."""
    meta = sheet.locator(".recipe-sheet-meta")
    ingredients = sheet.locator(".recipe-ingredients ul")
    summary = await visible_text(meta) if await meta.is_visible() else ""
    items = await visible_text(ingredients) if await ingredients.is_visible() else ""
    context = sheet.get_by_role("region", name="Herramientas para esta receta", exact=True)
    visit.observe("Rendimiento de la ficha", summary)
    visit.observe("Ingredientes de la ficha", items)
    discrepancies = []
    group = f"{guests} {'persona' if guests == 1 else 'personas'}"
    if not re.search(rf"\b{group}\b", summary):
        discrepancies.append(f"encabezado sin {group}")
    if not items.startswith(f"{purchase} de "):
        discrepancies.append(f"ingredientes sin el peso de compra ({purchase})")
    if burgers and f"Pan para hamburguesa: {guests} {'pza.' if guests == 1 else 'pzas.'}" not in items:
        discrepancies.append(f"pan para hamburguesa distinto de {guests} piezas")
    if not await context.is_visible():
        discrepancies.append("resumen de compra oculto")
    elif printing:
        visit.observe("Resumen de compra impreso", await visible_text(context))
    if printing:
        controls = await sheet.locator("button:visible").count()
        visit.observe("Botones visibles en papel", str(controls))
        if controls:
            discrepancies.append("botones visibles en papel")
    return discrepancies


def recipe_search(page):
    return page.locator("#recetas").get_by_role("textbox", name="Buscar recetas", exact=True)


async def open_recipe(visit):
    page, profile = visit.page, visit.profile
    heading, query = profile["dish_name"], profile["query"]
    await visit.step(f"Buscar «{query}»", recipe_search(page).fill(query, timeout=TIMEOUT))
    cards = page.get_by_test_id("recipe-card")
    target = cards.filter(has=page.get_by_role("heading", name=heading, exact=True))
    await expect(target).to_have_count(1, timeout=TIMEOUT)
    visit.observe("Resultados de búsqueda", str(await cards.count()))
    await visit.step(f"Abrir receta de {heading}", target.get_by_role("button").click(timeout=TIMEOUT))
    dialog = page.get_by_role("dialog", name=heading, exact=True)
    visit.observe("Receta encontrada", await visible_text(dialog.get_by_role("heading", name=heading, exact=True)))
    return dialog


async def describe_recipe(visit, dialog):
    summary = dialog.locator(".recipe-sheet-meta")
    for label in ("Rinde con guarniciones", "Tiempos orientativos"):
        row = summary.locator("div").filter(has=visit.page.get_by_text(label, exact=True))
        visit.observe(label, await visible_text(row.locator("dd")))
    point = dialog.locator("section").filter(has=visit.page.get_by_role("heading", name="Cómo saber que está listo", exact=True))
    visit.observe("Punto de cocción", await visible_text(point.locator("p")))
    visit.observe("Manejo seguro", await visible_text(dialog.locator(".recipe-safety p")))
    visit.observe("Primer paso", await visible_text(dialog.locator(".recipe-method li").first))
    visit.observe("Ingrediente principal", await visible_text(dialog.locator(".recipe-ingredients li").first))
    seasoning = dialog.locator(".recipe-ingredients .recipe-blend")
    await expect(seasoning).to_contain_text(visit.profile["sku"], timeout=TIMEOUT)
    visit.observe("Sazonador de la receta", await visible_text(seasoning))


async def recipe(visit):
    await visit.go("recetas")
    dialog = await open_recipe(visit)
    await describe_recipe(visit, dialog)


async def product(visit):
    page, sku = visit.page, visit.profile["sku"]
    await visit.go("tienda")
    card = page.get_by_test_id("product-card").filter(has=page.get_by_text(sku, exact=True))
    await expect(card).to_have_count(1, timeout=TIMEOUT)
    title = await visible_text(card.get_by_role("heading", level=2))
    visit.observe("Precio y presentación en la tarjeta", await visible_text(card.locator(".product-purchase strong")))
    await visit.step(f"Abrir ficha de {title}", card.get_by_role("button", name=f"Ver ficha de {title}", exact=True).click(timeout=TIMEOUT))
    sheet = page.get_by_role("dialog", name=title, exact=True)
    visit.observe("Producto consultado", await visible_text(sheet.get_by_role("heading", name=title, exact=True)))
    intro = sheet.locator(".product-sheet-intro")
    visit.observe("Código y peso neto", await visible_text(intro.locator(".section-index")))
    visit.observe("Precio en ficha", await visible_text(intro.get_by_text(re.compile(r"^\$\s*\d+\s*MXN$"))))
    buy = sheet.get_by_role("link", name=re.compile(r"^Comprar en la tienda"))
    await expect(buy).to_be_visible(timeout=TIMEOUT)
    href = await buy.get_attribute("href", timeout=TIMEOUT)
    destination = urlsplit(href or "")
    assert destination.scheme == "https" and destination.hostname == "lumbre16.mitiendanube.com", href
    assert destination.path.startswith(f"/productos/{sku.lower()}-"), href
    visit.observe("Destino de compra comprobado sin navegar", href)
    store_note = sheet.locator(".product-store-action small")
    if await store_note.is_visible():
        visit.observe("Nota de disponibilidad y envío", await visible_text(store_note))
    else:
        visit.friction("compra_sin_contexto", "La ficha enlaza a Tiendanube pero no indica dónde confirmar disponibilidad y envío.")


async def combo(visit):
    page, profile = visit.page, visit.profile
    await visit.go("recetas")
    dialog = await open_recipe(visit)
    guests, dish = str(profile["people"]), profile["dish"]
    visit.observe("Tanda de referencia de la ficha", await visible_text(dialog.locator(".recipe-sheet-meta")))
    meat_link = dialog.get_by_role("button", name=re.compile(r"^Calcular carne(?: para esta receta)?$"))
    await visit.step("Pasar de la receta al cálculo de carne", meat_link.click(timeout=TIMEOUT))
    meat = page.locator("#carne")
    await expect(page).to_have_url(re.compile(r"#carne$"), timeout=TIMEOUT)
    await expect(meat.get_by_label("Preparación", exact=True)).to_have_value(dish, timeout=TIMEOUT)
    people = meat.get_by_label("Personas", exact=True)
    await visit.step(f"Indicar {guests} comensales", people.fill(guests, timeout=TIMEOUT))
    await expect(people).to_have_value(guests, timeout=TIMEOUT)
    raw = await visible_text(meat.locator(".meat-amount"))
    raw_amount = await visible_text(meat.locator(".meat-amount strong"))
    cooked = await visible_text(meat.locator(".meat-weight-facts"))
    assert "crudo" in raw.casefold() and "cocidos" in cooked.casefold(), (raw, cooked)
    visit.observe("Compra en crudo", raw)
    visit.observe("Carne cocida para servir", cooked)
    work = meat.get_by_role("button", name="Calcular combustible", exact=True)
    await visit.step("Llevar la misma preparación al calculador de combustible", work.click(timeout=TIMEOUT))
    await expect(page).to_have_url(re.compile(r"#planificador$"), timeout=TIMEOUT)
    fire = page.get_by_test_id("quick-fire-planner")
    await expect(fire.get_by_label("Preparación", exact=True)).to_have_value(dish, timeout=TIMEOUT)
    carry = fire.locator(".quick-fire-note").filter(has_text=f"Compra para {guests} personas:")
    await expect(carry).to_contain_text(raw_amount, timeout=TIMEOUT)
    visit.observe("Compra conservada al pasar al fuego", await visible_text(carry))
    equipment = fire.get_by_label("Equipo", exact=True)
    await visit.step("Seleccionar el equipo de la simulación", equipment.select_option(profile["equipment"], timeout=TIMEOUT))
    visit.observe("Equipo mostrado", await equipment.locator("option:checked").inner_text(timeout=TIMEOUT))
    headline = await visible_text(fire.locator(".quick-fire-quantity strong"))
    visit.observe("Resultado de combustible", await visible_text(fire.locator(".quick-fire-quantity")))
    visit.observe("Montaje y tiempo de referencia", await visible_text(fire.locator(".quick-fire-facts")))
    if headline in ("Confirma el montaje", "Sin estimación para este equipo"):
        visit.friction("estimacion_condicionada", f"{headline}: {profile['equipment']} para {profile['dish_name']}. No se forzó una confirmación de equipo sin datos.")


async def recovery(visit):
    page = visit.page
    await visit.go("recetas")
    search = recipe_search(page)
    attempted = _UNMATCHED_SEARCHES[visit.profile["query"]]
    await visit.step(f"Probar «{attempted}»", search.fill(attempted, timeout=TIMEOUT))
    count = await page.get_by_test_id("recipe-card").count()
    if count:
        visit.observe("Primera búsqueda con coincidencias", f"«{attempted}» mostró {count} resultado(s).")
        attempted = "coshtillas asadas"
        await visit.step(f"Probar una variante con error tipográfico: «{attempted}»", search.fill(attempted, timeout=TIMEOUT))
    await expect(page.get_by_test_id("recipe-card")).to_have_count(0, timeout=TIMEOUT)
    section = page.locator("#recetas")
    empty = section.get_by_test_id("recipe-search-empty")
    if not await empty.count():
        empty = section.locator(".empty-state")
    if await empty.is_visible():
        message = await visible_text(empty)
        visit.observe("Orientación sin resultados", message)
        clear = section.get_by_role("button", name="Limpiar búsqueda", exact=True)
        has_action = await clear.count()
        if not has_action and not re.search(r"prueba|buscar de nuevo|otra búsqueda", message, re.I):
            visit.friction("sin_ayuda_busqueda", f"El estado vacío no ofrece salida: «{message}».")
        elif not has_action:
            visit.friction("busqueda-sin-alternativa", f"«{attempted}» no coincidió. El aviso orienta a buscar otra vez, pero no ofrece un botón para limpiar ni propone un platillo.")
        else:
            buttons = empty.get_by_role("button", name=re.compile(r"^Ver receta "))
            if await buttons.count():
                first_name = (await buttons.first.get_attribute("aria-label")).removeprefix("Ver receta ")
                await visit.step(f"Abrir una sugerencia del catálogo: {first_name}", buttons.first.click(timeout=TIMEOUT))
                suggestion = page.get_by_role("dialog", name=first_name, exact=True)
                visit.observe("Ficha sugerida", await visible_text(suggestion.get_by_role("heading", name=first_name, exact=True)))
                await visit.step("Volver a la búsqueda", suggestion.get_by_role("button", name="Cerrar ficha de receta").click(timeout=TIMEOUT))
                await visit.step("Limpiar la búsqueda y recuperar el catálogo", clear.click(timeout=TIMEOUT))
                await expect(search).to_be_focused(timeout=TIMEOUT)
            else:
                await expect(empty).to_contain_text("No tenemos una receta compatible con esa búsqueda.", timeout=TIMEOUT)
                explore = empty.get_by_role("button", name="Explorar todas las recetas", exact=True)
                await visit.step("Explorar el catálogo sin presentar sus fichas como sugerencias", explore.click(timeout=TIMEOUT))
            await expect(search).to_have_value("", timeout=TIMEOUT)
            await expect(empty).to_have_count(0, timeout=TIMEOUT)
            await expect(section.get_by_test_id("recipe-card").first).to_be_visible(timeout=TIMEOUT)
            visit.observe("Restablecimiento", "El campo quedó vacío y volvieron las tarjetas.")
    else:
        visit.friction("sin_ayuda_busqueda", "El recetario queda sin tarjetas y sin mensaje visible para recuperarse.")
    dialog = await open_recipe(visit)
    await describe_recipe(visit, dialog)
