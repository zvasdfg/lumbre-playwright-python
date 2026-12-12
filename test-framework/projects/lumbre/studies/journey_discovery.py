"""First visitors making a choice after reading or failing to find their menu."""

import re

from playwright.async_api import expect

from .first_visit_food import open_recipe, recipe_search, visible_text


async def learn_and_cook(v):
    p, page = v.profile, v.page
    await v.go("metodo")
    methods = page.locator("#metodo .knowledge-grid article")
    topic = methods.nth(int(p["id"][1:]) % 4)
    await v.step("Consultar el principio de fuego del Método", topic.scroll_into_view_if_needed())
    v.observe("Principio consultado", await visible_text(topic.get_by_role("heading")))
    if p.get("action") not in {"ejemplo", "guiada"}:
        target_title = p.get("reference_term") or {
            "pollo-entero": "Pollo: pechuga vs. muslo", "pollo-hueso": "Pollo: pechuga vs. muslo",
            "pollo-sin-hueso": "Pollo: pechuga vs. muslo", "filete-pescado": "Pescado en la parrilla",
            "costilla-cerdo": "Cerdo: cortes y aplicaciones", "ribeye": "Control de temperatura",
        }.get(p["dish"], "Reposo de la carne")
        trigger = page.locator(".header-almanac").get_by_role("button", name=re.compile(r"^Almanaque"))
        await v.step("Abrir el Almanaque para contrastar el consejo", trigger.click())
        reader = page.get_by_role("dialog", name="Almanaque de fuego")
        index = reader.get_by_role("combobox", name="Ir a una página del almanaque", exact=True)
        await expect(index).to_be_visible()
        option = index.locator("option").filter(has_text=re.compile(rf"·\s+{re.escape(target_title)}$", re.I))
        if not await option.count():
            v.observe("Término no localizado en el índice", target_title)
            option = index.get_by_text("Control de temperatura", exact=False).first
        full_title = await option.inner_text()
        count = await index.locator("option").count()
        await v.step(f"Consultar «{full_title}» en el índice", index.select_option(await option.get_attribute("value")))
        status = reader.get_by_test_id("almanac-page-status")
        v.observe("Lámina de consulta", await visible_text(status))
        # At narrow widths CSS presents a compact «ZOOM» label. Exercise the same native control.
        zoom = reader.locator(".almanac-zoom")
        if p["width"] <= 430:
            await expect(zoom).to_be_visible()
            art = reader.get_by_test_id("almanac-page").locator("img")
            await expect(art).to_have_js_property("complete", True)
            await expect(art).not_to_have_js_property("naturalWidth", 0)
            before = round((await art.bounding_box())["width"])
            await v.step("Usar el control de ampliación que sí existe", zoom.click())
            await expect(zoom).to_have_attribute("aria-pressed", "true")
            after = round((await art.bounding_box())["width"])
            v.observe("Ampliación en móvil", f"{before} → {after} px de ancho en la lámina. El control de zoom respondió.")
        links = await reader.locator('a[href^="#recetas"], a[href^="#planificador"]').count()
        if not links:
            v.friction("consulta-sin-paso-a-cocinar", f"La lámina «{full_title}» no ofrece un enlace a receta o calculador. Para seguir, se cierra el lector y se usa el menú.")
        v.observe("Tamaño del índice", f"{count} entradas, incluida la portada; selector sin campo de búsqueda.")
        await v.step("Cerrar el Almanaque para continuar con la comida", reader.get_by_role("button", name="Cerrar almanaque").click())
    await v.go("recetas")
    sheet = await open_recipe(v)
    doneness = sheet.get_by_role("heading", name="Cómo saber que está listo", exact=True)
    point = await visible_text(doneness.locator("..").locator("p"))
    v.observe("Contraste en la receta", point)
    await v.step("Abrir el cálculo de combustible desde la receta", sheet.get_by_role("button", name="Calcular combustible", exact=True).click())
    fire = page.get_by_test_id("quick-fire-planner")
    await expect(fire.get_by_label("Preparación", exact=True)).to_have_value(p["dish"])
    v.observe("Preparación trasladada", await visible_text(fire.locator(".quick-fire-facts")))
    v.decision("Aplicar lo leído", "Sigue con la receta", "La ficha dio un punto de cocción y el calculador recibió la preparación seleccionada.")


async def missing_menu(v):
    p, page = v.profile, v.page
    await v.go("recetas")
    section = page.locator("#recetas")
    textbox = recipe_search(page)
    cards = section.get_by_test_id("recipe-card")
    await v.step(f"Buscar el menú previsto: «{p['first_query']}»", textbox.fill(p["first_query"]))
    can_substitute = p.get("accept_substitute", False)
    if not can_substitute:
        await expect(cards).to_have_count(0)
    count = await cards.count()
    v.observe("Coincidencias del menú previsto", f"«{p['first_query']}»: {count} tarjetas.")
    if count:
        available = ", ".join(await cards.get_by_role("heading", level=3).all_text_contents())
        v.observe("Resultado que sí mostró el catálogo", available)
    else:
        empty = section.get_by_test_id("recipe-search-empty")
        suggestions = empty.get_by_role("button", name=re.compile(r"^Ver receta "))
        await expect(empty).to_be_visible()
        names = [(await option.get_attribute("aria-label")).removeprefix("Ver receta ") for option in await suggestions.all()]
        if names:
            v.observe("Alternativas ofrecidas", ", ".join(names))
        else:
            await expect(empty).to_contain_text("No tenemos una receta compatible con esa búsqueda.")
            await expect(empty.get_by_role("button", name="Explorar todas las recetas", exact=True)).to_be_visible()
            v.observe("Búsqueda sin sugerencias incompatibles", f"Para «{p['first_query']}» no se mostraron fichas; explorar el catálogo quedó como acción separada.")
        v.friction("menu-especifico-fuera-del-catalogo", f"«{p['first_query']}» no tiene ficha exacta. " + (f"Alternativas: {', '.join(names)}." if names else "No se presenta una alternativa como compatible."))
        if not can_substitute:
            await expect(suggestions).to_have_count(0)
            v.decision("Cambiar el menú", "Conserva su idea y sale sin receta exacta", f"El caso no puede cambiar el corte, método o ingrediente que busca en «{p['first_query']}»; el portal no propone un reemplazo incompatible.")
            return
        plan_b = p["dish_name"]
        if plan_b in names:
            await v.step(f"Elegir la alternativa que sí puede hacer: {plan_b}", empty.get_by_role("button", name=f"Ver receta {plan_b}", exact=True).click())
            sheet = page.get_by_role("dialog", name=plan_b, exact=True)
        else:
            await v.step("Limpiar y buscar el corte que puede usar como plan B", section.get_by_role("button", name="Limpiar búsqueda", exact=True).click())
            sheet = await open_recipe(v)
        await v.step("Comprobar la compra para la alternativa", sheet.get_by_role("button", name="Calcular carne para esta receta", exact=True).click())
        meat = page.locator("#carne")
        await expect(meat.get_by_label("Preparación", exact=True)).to_have_value(p["dish"])
        await v.step(f"Ajustar el cálculo a {p['people']} comensales", meat.get_by_label("Personas", exact=True).fill(str(p["people"])))
        v.observe("Lista de compra del plan B", await visible_text(meat.locator(".meat-amount")))
        v.decision("Cambiar el menú", f"Adapta el plan a {plan_b}", "La alternativa existe en el catálogo y se puede llevar al cálculo de compra.")
        return
    await v.step("Abrir una de las fichas encontradas", cards.first.get_by_role("button").click())
    sheet = page.get_by_role("dialog")
    v.observe("Primera ficha encontrada", await visible_text(sheet.get_by_role("heading", level=2)))
    v.decision("Mantener el menú", "Revisa la coincidencia", f"La búsqueda devolvió {count} receta(s); confirma la ficha antes de planear.")
