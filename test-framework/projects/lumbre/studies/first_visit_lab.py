"""Local, synthetic first-visit journeys for Laboratorio and Almanaque."""

import re

from playwright.async_api import expect


_BLEND_INGREDIENTS = {
    "LMB-F-001": ("flor_sal", "pimienta_negra"),
    "LMB-F-002": ("pimienta_negra", "shiitake_seco"),
    "LMB-F-003": ("sal_kosher", "paprika_dulce"),
    "LMB-F-004": ("ajo_granulado", "chile_pasilla"),
}
_ALMANAC_DOCUMENTS = (7, 31, 49, 50, 52, 58, 60, 74, 86, 105)


async def blend(visit):
    page = visit.page
    identifier = visit.profile["id"]
    number = int(identifier[1:])
    ingredient_ids = _BLEND_INGREDIENTS[visit.profile["sku"]]
    await visit.go("laboratorio")
    lab = page.locator("#laboratorio")
    fire = lab.get_by_label("Tipo de fuego", exact=True)
    await fire.wait_for()
    visit.observe("Fuego inicial del laboratorio", await fire.input_value())
    search = lab.get_by_role("searchbox", name="Buscar componente", exact=True)
    catalog = lab.get_by_test_id("ingredient-catalog")
    used_search = number % 3 == 0
    opened_families = 0
    for offset, ingredient_id in enumerate(ingredient_ids):
        marker = page.locator(f'[data-ingredient-id="{ingredient_id}"]')
        card = catalog.get_by_test_id("ingredient-card").filter(
            has=marker
        )
        # Hidden cards remain in the catalog until the family is expanded/filtered.
        name = await card.locator("h3").text_content()
        if used_search:
            await visit.step(f"Busca {name}", search.fill(name))
        group = catalog.locator("details.ingredient-family-group").filter(has=marker)
        if await group.get_attribute("open") is None:
            await visit.step(f"Despliega la familia de {name}", group.locator("summary").click())
            opened_families += 1
        if offset == 0:
            await visit.step(f"Abre la ficha de {name}", card.get_by_role("button", name="Ficha", exact=True).click())
            ingredient_sheet = page.get_by_role("dialog", name=name, exact=True)
            await ingredient_sheet.wait_for()
            legend = ingredient_sheet.locator(".ingredient-observation-legend")
            visit.observe("Detalle visto en la ficha del ingrediente", " ".join((await legend.inner_text()).split()))
            await visit.step(f"Añade {name} desde su ficha", ingredient_sheet.get_by_role(
                "button", name="Agregar a la fórmula", exact=True
            ).click())
        else:
            await visit.step(f"Añade {name} desde el catálogo", card.get_by_role("button", name="Agregar", exact=True).click())
        grams = 1 + (number * 7 + offset * 13) % 40
        await visit.step(f"Anota gramos de prueba para {name}", card.get_by_label(f"Gramos de {name} en el catálogo", exact=True).fill(str(grams)))
        if used_search:
            await visit.step("Vuelve a mostrar el catálogo", search.fill(""))
    if opened_families:
        noun = "familia" if opened_families == 1 else "familias"
        visit.friction("lab-familias-plegadas", f"Fue necesario desplegar {opened_families} {noun} para ver sus tarjetas.")

    await visit.step("Revisa la mezcla desde el catálogo", lab.get_by_role("button", name="Ver mi mezcla (2)", exact=True).click())
    alias = f"Prueba local {identifier}"
    await visit.step("Da un nombre a la mezcla de prueba", lab.get_by_label("Nombre de tu mezcla", exact=True).fill(alias))
    await visit.step("Guarda la mezcla en el navegador", lab.get_by_role("button", name="Guardar mezcla", exact=True).click())
    sheet = page.get_by_test_id("hypothesis-print-preview")
    await sheet.get_by_role("heading", name=alias, exact=True).wait_for()
    assert await sheet.locator(".lab-sheet-quantities tbody tr").count() == 2
    visit.observe("Ficha de mezcla local", alias)
    await visit.step("Cierra la ficha de prueba", page.get_by_role("button", name="Cerrar ficha técnica", exact=True).click())
    visit.observe("Confirmación de guardado", await lab.locator(".protocol-result h4").inner_text())


async def almanac(visit):
    page = visit.page
    number = int(visit.profile["id"][1:])
    trigger = page.locator(".header-almanac").get_by_role("button", name=re.compile(r"^Almanaque"))
    await visit.step("Abre el Almanaque desde el encabezado", trigger.click())
    reader = page.get_by_role("dialog", name="Almanaque de fuego", exact=True)
    await reader.wait_for()
    status = reader.get_by_test_id("almanac-page-status")
    assert (await status.text_content() or "").strip() == "PORTADA"
    index = reader.get_by_role("combobox", name="Ir a una página del almanaque", exact=True)
    options = index.locator("option")
    count = await options.count()
    visit.observe("Opciones del índice incluida la portada", str(count))
    if number % 2:
        document = _ALMANAC_DOCUMENTS[number % len(_ALMANAC_DOCUMENTS)]
        label = f"{document:03d}"
        option = options.filter(has_text=re.compile(rf"^{label} ·"))
        value = await option.get_attribute("value")
        assert value is not None
        await visit.step(f"Elige el documento {label} en el índice", index.select_option(value))
        visit.friction("almanaque-indice-largo", f"El selector contiene {count} opciones sin agrupación temática ni búsqueda propia.")
    else:
        await visit.step("Pasa de la portada a la primera lámina", reader.get_by_role("button", name="Página siguiente", exact=True).click())
    await expect(status).to_contain_text("DOC.")
    image = reader.get_by_test_id("almanac-page").locator("img")
    await image.scroll_into_view_if_needed()
    await expect(image).to_have_js_property("complete", True)
    await expect(image).not_to_have_js_property("naturalWidth", 0)
    dimensions = await image.evaluate("e => [e.naturalWidth, e.naturalHeight, Math.round(e.getBoundingClientRect().width)]")
    assert dimensions[0] > 0 and dimensions[1] > 0
    visit.observe("Documento abierto", await status.text_content())
    visit.observe("Arte de lámina cargado", f"{dimensions[0]} × {dimensions[1]} px")
    if dimensions[2] and dimensions[2] < 340:
        visit.friction("almanaque-lamina-angosta", f"La lámina de {dimensions[0]} px se ajustó a {dimensions[2]} px de ancho; la letra pequeña puede requerir ampliar.")
    await visit.step("Cierra el lector y vuelve al portal", reader.get_by_role("button", name="Cerrar almanaque", exact=True).click())
    await reader.wait_for(state="hidden")
    assert await trigger.evaluate("e => document.activeElement === e")
