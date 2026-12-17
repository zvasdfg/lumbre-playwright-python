"""25 synthetic specialist reviews of the Laboratorio and the Almanaque (local UI only)."""

import re

from playwright.async_api import expect


async def _lab(v):
    await v.go("laboratorio")
    lab = v.page.locator("#laboratorio")
    await expect(lab.get_by_label("Tipo de fuego", exact=True)).to_be_visible()
    return lab


def _search(lab):
    return lab.get_by_role("searchbox", name="Buscar componente")


def _save(lab):
    return lab.get_by_role("button", name="Guardar mezcla", exact=True)


async def _card(v, lab, key):
    marker = v.page.locator(f'[data-ingredient-id="{key}"]')
    card = lab.get_by_test_id("ingredient-card").filter(has=marker)
    group = lab.locator("details.ingredient-family-group").filter(has=marker)
    await expect(group).to_have_count(1)
    if await group.get_attribute("open") is None:
        await v.step("Desplegar la familia del ingrediente", group.locator("summary").click())
    return card, (await card.get_by_role("heading", level=3).text_content()).strip()


async def _add(v, lab, key, grams=None):
    card, name = await _card(v, lab, key)
    await v.step(f"Agregar {name}", card.get_by_role("button", name="Agregar", exact=True).click())
    qty = lab.get_by_role("spinbutton", name=f"Gramos de {name}", exact=True)
    if grams is not None:
        await v.step(f"Anotar gramos de prueba para {name}", qty.fill(str(grams)))
    return card, name, qty


async def _practice_blend(v, lab):
    await _add(v, lab, "flor_sal", 7)
    await _add(v, lab, "pimienta_negra", 4)


async def _store(v, lab, alias):
    await v.step(f"Nombrar la prueba local «{alias}»", lab.get_by_label("Nombre de tu mezcla").fill(alias))
    await v.step("Guardar la mezcla en el navegador de prueba", _save(lab).click())
    sheet = v.page.get_by_test_id("hypothesis-print-preview")
    await expect(sheet.get_by_role("heading", name=alias, exact=True)).to_be_visible()
    return sheet


async def _close_sheet(v, sheet):
    await v.step("Cerrar ficha técnica", sheet.get_by_role("button", name="Cerrar ficha técnica").click())
    await expect(sheet).to_have_count(0)


async def lab_spelling(v):
    lab = await _lab(v)
    await v.step("Buscar «limon» sin acento", _search(lab).fill("limon"))
    counter = lab.locator(".catalog-status")
    plain = await counter.inner_text()
    await v.step("Hacer la misma búsqueda con tilde", _search(lab).fill("limón"))
    accented = await counter.inner_text()
    v.observe("Resultados para ambas grafías", f"limon → {plain}; limón → {accented}")
    if plain != accented:
        v.friction("lab-busqueda-tildes", "Cambiar solo la tilde cambia los resultados; escribir el término con acento no recupera los mismos componentes.")
        if accented.startswith("0 "):
            await v.capture("busqueda-con-tilde")
    v.recommend("Espero que escribir con o sin acento me lleve a los mismos ingredientes.", "Normalizar tildes como en Recetario; casos espejo limon/limón y oregano/orégano.")


async def lab_filter_counts(v):
    lab = await _lab(v)
    await v.step("Filtrar el catálogo por «paprika dulce»", _search(lab).fill("paprika dulce"))
    cards = lab.get_by_test_id("ingredient-card")
    await expect(cards).to_have_count(1)
    summary = lab.locator(".ingredient-family-group summary").first
    count = await lab.locator(".catalog-status").inner_text()
    label = await summary.inner_text()
    v.observe("Resultado y encabezado de familia", f"{count} / {label}")
    if re.search(r"\b(?:[2-9]|\d{2,}) componentes", label):
        v.friction("lab-conteo-filtrado", "El encabezado de familia sigue mostrando su total global mientras dentro solo se ve el resultado filtrado.")
    if count.startswith("1 componentes"):
        v.friction("lab-microcopy-singular", "El aviso de coincidencia única dice «1 componentes encontrados».")
    v.recommend("Al usar el filtro quiero saber si falta desplegar algo o de verdad hay una sola coincidencia.", "Indicar coincidencias visibles y total de la familia por separado, o rotular claramente el contador total.")


async def lab_empty_conflict(v):
    lab = await _lab(v)
    family = lab.get_by_role("combobox", name=re.compile(r"^Familia\b"))
    await v.step("Elegir la familia Sal", family.select_option(label="Sal"))
    await v.step("Buscar «chile» sin recordar que quedó un filtro activo", _search(lab).fill("chile"))
    await expect(lab.locator(".lab-empty")).to_be_visible()
    text = await lab.locator(".lab-empty").inner_text()
    v.observe("Mensaje con consulta y filtro incompatibles", text)
    if not await lab.get_by_role("button", name=re.compile("limpiar|quitar filtro", re.I)).count():
        v.friction("lab-filtros-sin-recuperacion", "El estado vacío no ofrece limpiar búsqueda y familia en una acción.")
        await v.capture("consulta-y-filtro")
    await v.step("Restablecer Familia manualmente y recuperar los chiles", family.select_option("todas"))
    await expect(lab.get_by_test_id("ingredient-card").first).to_be_visible()
    v.recommend("Si escribo un chile, no quiero adivinar si lo oculta la familia anterior.", "Ofrecer «Quitar filtro Sal» en el estado vacío conservando el término.")


async def lab_duplicate_trigger(v):
    lab = await _lab(v)
    card, name = await _card(v, lab, "flor_sal")
    specimen = card.get_by_role("button", name=f"Inspeccionar {name}", exact=True)
    detail = card.get_by_role("button", name="Ficha", exact=True)
    titles = []
    controls = [detail]
    if await specimen.count():
        controls.insert(0, specimen)
    for control in controls:
        await v.step("Probar acceso a la ficha con Enter", control.press("Enter"))
        dialog = v.page.get_by_role("dialog", name=name, exact=True)
        await expect(dialog).to_be_visible()
        titles.append(await dialog.get_by_role("heading", name=name).inner_text())
        await v.step("Cerrar por teclado", v.page.keyboard.press("Escape"))
    v.observe("Controles y destino de Ficha", f"{len(controls)}: " + " / ".join(titles))
    if len(titles) > 1 and len(set(titles)) == 1:
        v.friction("lab-ficha-duplicada-teclado", "La imagen y el botón Ficha abren lo mismo, con dos paradas de Tab por tarjeta.")
    v.recommend("En tarjetas repetidas prefiero una sola parada para leer y otra para agregar.", "Unificar imagen y rótulo Ficha en un solo control accesible, manteniendo Agregar separado.")


async def lab_keyboard_add(v):
    lab = await _lab(v)
    card, name = await _card(v, lab, "flor_sal")
    add = card.get_by_role("button", name="Agregar", exact=True)
    await v.step("Agregar el ingrediente usando Enter", add.press("Enter"))
    grams = card.get_by_role("spinbutton", name=f"Gramos de {name} en el catálogo", exact=True)
    await expect(grams).to_be_focused()
    await v.step("Escribir los gramos sin abandonar el teclado", grams.fill("2.5"))
    v.observe("Valor enfocado al añadir", f"{await grams.get_attribute('aria-label')}; entrada {await grams.input_value()}")
    v.recommend("Me sirve que Agregar lleve de inmediato a la cantidad, sin recorrer toda la página.", "Preservar este foco; comprobar también que la vía de ficha abra el mismo editor enfocable.")


async def lab_add_from_details(v):
    lab = await _lab(v)
    card, name = await _card(v, lab, "paprika_dulce")
    await v.step("Inspeccionar antes de sumar al lote", card.get_by_role("button", name="Ficha", exact=True).click())
    dialog = v.page.get_by_role("dialog", name=name, exact=True)
    await expect(dialog).to_be_visible()
    guide = dialog.locator(".ingredient-observation-legend")
    if await guide.count():
        v.observe("Ficha del ingrediente", await guide.inner_text())
    await v.step("Agregar el ingrediente desde su ficha", dialog.get_by_role("button", name="Agregar a la fórmula", exact=True).click())
    await expect(dialog).to_have_count(0)
    grams = card.get_by_role("spinbutton", name=f"Gramos de {name} en el catálogo", exact=True)
    actual = await grams.evaluate("e=>e===document.activeElement")
    v.observe("Foco después de cerrar y agregar", f"Editor de gramos: {actual}")
    if not actual:
        v.friction("lab-agregar-ficha-foco", "Al agregar desde la ficha no quedó enfocado el mismo editor de gramos que al agregar desde la tarjeta.")
    v.recommend("Después de leer una ficha quiero seguir llenando la mezcla en el punto correcto.", "Ambas formas de agregar deberían cerrar el detalle y llevar al editor visible de gramos.")


async def lab_overweight(v):
    lab = await _lab(v)
    await _add(v, lab, "flor_sal", 100)
    _, _, grams = await _add(v, lab, "pimienta_negra", 60)
    status = lab.get_by_text(re.compile(r"(?:Lote: 160 / 150 g|Reduce el lote a 150 g como máximo)"))
    await expect(status).to_be_visible()
    await expect(_save(lab)).to_be_disabled()
    v.observe("Validación de límite", await status.inner_text())
    if not re.search(r"(?:160|10 g)", await status.inner_text()):
        v.friction("lab-limite-no-muestra-exceso", "Al superar el límite, el estado reemplaza el total por un mensaje sin cuantificar cuánto sobra.")
    await v.step("Corregir el ingrediente para quedar justo en el límite", grams.fill("50"))
    await expect(_save(lab)).to_be_enabled()
    v.observe("Recuperación en el límite", await lab.get_by_text(re.compile(r"Lote: 150 / 150 g")).inner_text())
    v.recommend("Quiero saber cuánto del exceso debo quitar sin perder la lectura del total.", "Mantener visible 160/150 g y añadir «Reduce 10 g»; conservar los datos y el bloqueo.")


async def lab_short_alias(v):
    lab = await _lab(v)
    await _practice_blend(v, lab)
    alias = lab.get_by_label("Nombre de tu mezcla")
    await v.step("Probar un alias de dos caracteres", alias.fill("AB"))
    await expect(_save(lab)).to_be_disabled()
    v.observe("Alias breve", f"Restricción HTML {await alias.get_attribute('minlength')} caracteres; Guardar deshabilitado.")
    if not await lab.get_by_text(re.compile(r"(?:al menos|mínimo|entre)\s+3 caracteres", re.I)).count():
        v.friction("lab-alias-disabled-sin-causa", "No aparece junto al alias una explicación visible del mínimo al deshabilitar Guardar.")
    await v.step("Completar el alias y verificar que se restaura Guardar", alias.fill("ABC"))
    await expect(_save(lab)).to_be_enabled()
    v.recommend("Un botón gris me dice qué no puedo hacer, no cómo reactivarlo.", "Mostrar el mínimo junto al alias cuando se edita y asociar la indicación al campo.")


async def lab_readd_loses_grams(v):
    lab = await _lab(v)
    card, name, grams = await _add(v, lab, "flor_sal", 8)
    await v.step("Retirar para comparar y volver a sumar el mismo ingrediente", card.get_by_role("button", name="Retirar", exact=True).click())
    undo = lab.get_by_role("button", name="Deshacer retirada", exact=True)
    if await undo.count():
        await v.step("Deshacer la retirada", undo.click())
    else:
        await v.step("Agregar otra vez", card.get_by_role("button", name="Agregar", exact=True).click())
    await expect(grams).to_be_visible()
    value = await grams.input_value()
    v.observe(f"Gramos de {name} al volver a añadir", value or "Campo vacío; había 8 g de prueba.")
    if not value:
        v.friction("lab-retirar-sin-deshacer", "Retirar y volver a añadir borra el importe del ingrediente y no se ofrece Deshacer.")
    v.recommend("Quitar algo para comparar no debería obligarme a copiar primero los gramos.", "Ofrecer Deshacer temporal de la retirada, sin autoasignar cantidades a nuevas selecciones.")


async def lab_duplicate_alias(v):
    lab = await _lab(v)
    first = "Prueba local alfa"
    await _practice_blend(v, lab)
    sheet = await _store(v, lab, first)
    await _close_sheet(v, sheet)
    alias = lab.get_by_label("Nombre de tu mezcla")
    await v.step("Cambiar solo el alias, sin cambiar componentes", alias.fill("Prueba local beta"))
    rename = lab.get_by_role("button", name="Renombrar ficha guardada", exact=True)
    if await rename.count():
        await expect(lab.get_by_text(re.compile(r"Esta mezcla ya está guardada"))).to_be_visible()
        await v.step("Abrir la ficha guardada sin cambiar su alias", lab.get_by_role("button", name="Abrir ficha guardada", exact=True).click())
        await expect(sheet.get_by_role("heading", name=first, exact=True)).to_be_visible()
        await _close_sheet(v, sheet)
        await expect(alias).to_have_value("Prueba local beta")
        await v.step("Renombrar explícitamente la ficha existente", rename.click())
        await expect(sheet.get_by_role("heading", name="Prueba local beta", exact=True)).to_be_visible()
    else:
        await v.step("Intentar guardar como segunda ficha", _save(lab).click())
    await expect(sheet).to_be_visible()
    resolved = (await sheet.locator("h2").text_content()).strip()
    await _close_sheet(v, sheet)
    notice = await lab.locator(".protocol-result h4").inner_text()
    v.observe("Resultado al guardar de nuevo", f"{resolved}; {notice}")
    if resolved == first:
        v.friction("lab-deduplicacion-alias", "Cambiar solo el alias no crea otra ficha ni renombra la existente: reabre la anterior, sin avisarlo antes de Guardar.")
    v.recommend("Puedo aceptar que el sistema detecte duplicados; no que deshaga lo escrito sin explicar antes.", "Distinguir «Ya existe esta fórmula» y ofrecer abrirla o renombrarla de forma explícita.")


async def lab_reload_draft(v):
    lab = await _lab(v)
    await _practice_blend(v, lab)
    sheet = await _store(v, lab, "Prueba ya guardada")
    await _close_sheet(v, sheet)
    pepper = lab.get_by_role("spinbutton", name="Gramos de pimienta negra", exact=True)
    await v.step("Cambiar únicamente una cantidad en el editor", pepper.fill("9"))
    await v.step("Recargar con un borrador sin guardar", v.page.reload())
    lab = await _lab(v)
    await expect(lab.get_by_test_id("session-blends").get_by_text("Prueba ya guardada", exact=True)).to_be_visible()
    count = await lab.get_by_role("list", name="Componentes seleccionados").locator("li").count()
    v.observe("Editor y biblioteca después de recargar", f"Ficha guardada presente; {count} ingredientes en el editor.")
    if not count:
        v.friction("lab-borrador-perdido", "La biblioteca persiste, pero el borrador sin guardar desaparece al recargar, sin señal previa.")
    v.recommend("Al probar cantidades espero distinguir el borrador de algo ya guardado.", "Mostrar cambios sin guardar y aclarar qué sobrevive a una recarga; considerar borrador local separado.")


async def lab_variant_mode(v):
    lab = await _lab(v)
    await _practice_blend(v, lab)
    sheet = await _store(v, lab, "Base de ensayo")
    await _close_sheet(v, sheet)
    library = lab.get_by_test_id("session-blends")
    await v.step("Crear una variante desde la biblioteca", library.get_by_role("button", name="Crear variante").click())
    alias = lab.get_by_label("Nombre de tu mezcla")
    await expect(alias).to_have_value("Base de ensayo · variante")
    v.observe("Posición de teclado tras crear variante", await v.page.evaluate("document.activeElement?.innerText.trim().slice(0,90)"))
    if await library.get_by_role("button", name="Crear variante").evaluate("e=>e===document.activeElement"):
        v.friction("lab-variante-foco", "Crear variante hace scroll hacia arriba, pero el teclado continúa enfocado en la biblioteca de origen.")
    v.recommend("Cuando el portal me manda a editar, también quiero que el foco viaje conmigo.", "Llevar el foco a «Tu mezcla» o al nombre recién prellenado tras Crear variante.")


async def lab_radar_unscaled(v):
    lab = await _lab(v)
    _, _, a = await _add(v, lab, "flor_sal", 5)
    _, _, b = await _add(v, lab, "pimienta_negra", 2)
    radar = lab.locator(".lab-radar")
    before = await radar.locator("svg title").text_content()
    await v.step("Duplicar ambos gramajes con la misma proporción", a.fill("10"))
    await v.step("Conservar proporción al ajustar el segundo gramaje", b.fill("4"))
    after = await radar.locator("svg title").text_content()
    v.observe("Radar relativo al duplicar el lote", "Mismo perfil relativo" if before == after else "Perfil cambió")
    v.observe("Advertencia del radar", await radar.locator("small").inner_text())
    v.recommend("La gráfica me ayuda a interpretar equilibrio, no dosis ni intensidad absoluta.", "Mantener la normalización y rotular el resumen textual como «% del sabor dominante», junto a los datos.")


async def lab_sugar_guard(v):
    lab = await _lab(v)
    await v.step("Buscar un endulzante para prueba", _search(lab).fill("azúcar"))
    card = lab.get_by_test_id("ingredient-card").first
    await expect(card).to_be_visible()
    await v.step("Añadir un endulzante con fuego directo", card.get_by_role("button", name="Agregar", exact=True).click())
    warning = lab.get_by_text(re.compile(r"La mezcla contiene endulzante"))
    await expect(warning).to_be_visible()
    v.observe("Advertencia en directo", await warning.inner_text())
    await v.step("Comparar el aviso con fuego indirecto", lab.get_by_label("Tipo de fuego").select_option("indirecto"))
    await expect(warning).to_have_count(0)
    v.observe("Advertencia en indirecto", "No se muestra el aviso específico de cocción directa.")
    v.recommend("Prefiero una advertencia que responda a mi selección en vez de un bloque genérico.", "Preservar el aviso contextual y reflejar el tipo de fuego cerca del área de edición.")


async def lab_delete_saved(v):
    lab = await _lab(v)
    await _practice_blend(v, lab)
    name = "Ficha de descarte"
    sheet = await _store(v, lab, name)
    await _close_sheet(v, sheet)
    await v.step("Eliminar solo la ficha ficticia del navegador", lab.get_by_role("button", name=f"Eliminar mezcla {name}", exact=True).click())
    await expect(lab.get_by_role("heading", name=name, exact=True)).to_have_count(0)
    undo = await lab.get_by_role("button", name=re.compile("deshacer", re.I)).count()
    v.observe("Luego de eliminar", f"Ficha retirada; controles de Deshacer: {undo}")
    if not undo:
        v.friction("lab-eliminar-sin-deshacer", "La ficha guardada se elimina con un clic sin un mecanismo visible de deshacer.")
    v.recommend("Una ficha guardada es trabajo, aunque solo viva en este navegador.", "Dar un aviso con Deshacer tras eliminar; mantener Eliminar como acción distinta a Abrir.")


async def _reader(v):
    button = v.page.locator(".header-almanac").get_by_role("button", name=re.compile(r"^Almanaque"))
    await v.step("Abrir el Almanaque", button.click())
    reader = v.page.get_by_role("dialog", name="Almanaque de fuego")
    await expect(reader).to_be_visible()
    return reader, button


def _index(reader):
    return reader.get_by_role("combobox", name="Ir a una página del almanaque")


def _status(reader):
    return reader.get_by_test_id("almanac-page-status")


async def _pick(v, reader, label):
    option = _index(reader).locator("option").filter(has_text=re.compile(rf"^{label:03} ·"))
    index = await option.get_attribute("value")
    await v.step(f"Seleccionar el documento {label:03} en el índice", _index(reader).select_option(index))
    await expect(_status(reader)).to_contain_text(f"DOC. {label:03}")


async def almanac_resume(v):
    reader, button = await _reader(v)
    await _pick(v, reader, 49)
    await v.step("Cerrar para consultar otra sección", reader.get_by_role("button", name="Cerrar almanaque").click())
    await v.go("recetas")
    await v.step("Reabrir el Almanaque desde Recetario", button.click())
    text = (await _status(reader).text_content()).strip()
    v.observe("Página después de reabrir", text)
    if "DOC. 049" not in text:
        v.friction("almanaque-no-retoma-lectura", "Cerrar el lector para consultar otra sección y reabrirlo no recupera la última lámina.")
    cover = reader.get_by_role("button", name="Volver a portada", exact=True)
    if await cover.count():
        await v.step("Elegir volver a portada explícitamente", cover.click())
        await expect(_status(reader)).to_have_text("PORTADA")
    v.recommend("Si cierro una lámina para mirar una receta, quiero poder retomar donde estaba.", "Mantener última lámina en la sesión y ofrecer «Volver a portada» de forma explícita.")


async def almanac_letter_index(v):
    reader, _ = await _reader(v)
    index = _index(reader)
    counts = await index.locator("option").evaluate_all(r"list=>({total:list.length, numeric:list.filter(o=>/^\d{3}\s/.test(o.textContent)).length})")
    search = reader.get_by_role("button", name="Buscar lámina", exact=True)
    if await search.count():
        await v.step("Abrir búsqueda junto al selector numérico", search.click())
        field = reader.get_by_role("searchbox", name="Buscar por número, título o tema")
        await v.step("Escribir un título sin acentos", field.fill("distribucion de carbon"))
        await expect(reader.get_by_role("button", name="004 · Distribución de carbón", exact=True)).to_be_visible()
        await v.step("Abrir la coincidencia mediante Enter", field.press("Enter"))
        await expect(_status(reader)).to_contain_text("DOC. 004")
    elif counts["numeric"] > 50:
        v.friction("almanaque-indice-busqueda-nombre", "Las opciones llevan número delante del título y no hay un acceso a búsqueda por nombre.")
    v.observe("Índice numérico y resultado después de buscar", f"{counts}; {(await _status(reader).text_content()).strip()}")
    v.recommend("No me sé el número de la nota de pollo.", "Permitir búsqueda por título y tema además del selector numérico.")


async def almanac_zoom_reset(v):
    reader, _ = await _reader(v)
    await _pick(v, reader, 49)
    art = reader.get_by_test_id("almanac-page").locator("img")
    await expect(art).to_have_js_property("complete", True)
    fitted = (await art.bounding_box())["width"]
    await v.step("Ampliar para leer el detalle", reader.get_by_role("button", name="Ampliar para leer").click())
    await expect(reader.get_by_role("button", name="Ajustar página")).to_have_attribute("aria-pressed", "true")
    enlarged = (await art.bounding_box())["width"]
    await v.step("Avanzar leyendo sin cambiar preferencia", reader.get_by_role("button", name="Página siguiente").click())
    was_reset = await reader.get_by_role("button", name="Ampliar para leer").is_visible()
    v.observe("Ancho antes/después de ampliar y estado al avanzar", f"{fitted:.0f}px → {enlarged:.0f}px; volvió a ajuste: {was_reset}")
    if was_reset:
        v.friction("almanaque-zoom-reinicia-al-avanzar", "Al avanzar se pierde el estado Ampliar y hace falta repetirlo en cada página.")
    v.recommend("Si amplié para poder leer, espero tener ese modo en la lámina siguiente.", "Mantener el modo de lectura al navegar; seguir restableciendo posición del contenido.")


async def almanac_fit_toggle(v):
    reader, _ = await _reader(v)
    await _pick(v, reader, 7)
    zoom = reader.get_by_role("button", name="Ampliar para leer", exact=True)
    await v.step("Ampliar para leer a 320–390 px", zoom.click())
    fit = reader.get_by_role("button", name="Ajustar página", exact=True)
    await expect(fit).to_be_visible()
    box = await fit.bounding_box()
    v.observe("Control ampliado y área táctil", f"Texto {await fit.inner_text()}; {box['width']:.0f} × {box['height']:.0f}px")
    await v.step("Volver a ajustar la página", fit.click())
    await expect(zoom).to_have_attribute("aria-pressed", "false")
    v.recommend("Los textos Ampliar y Ajustar distinguen qué sucederá en cada toque.", "Conservar los nombres descriptivos y mantenerlos accesibles junto a los iconos interpretables.")


async def almanac_keyboard_exit(v):
    reader, trigger = await _reader(v)
    await _pick(v, reader, 31)
    await v.step("Cerrar desde el contenido con Escape", v.page.keyboard.press("Escape"))
    await expect(reader).to_have_count(0)
    focused = await trigger.evaluate("e=>document.activeElement===e")
    v.observe("Foco al cerrar por Escape", f"Volvió al disparador: {focused}")
    if not focused:
        v.friction("almanaque-foco-al-cerrar", "El foco de teclado no vuelve al acceso de Almanaque después de salir.")
    v.recommend("Para seguir recorriendo el portal con Tab, quiero volver al punto donde abrí el lector.", "Mantener una prueba de Escape y retorno al disparador desde una lámina, no solo desde la portada.")


async def almanac_keyboard_pan(v):
    reader, _ = await _reader(v)
    await _pick(v, reader, 7)
    await v.step("Ampliar antes de intentar desplazamiento horizontal", reader.get_by_role("button", name="Ampliar para leer").click())
    scroller = reader.locator(".almanac-page-scroll")
    before = await scroller.evaluate("e=>({w:e.clientWidth,sw:e.scrollWidth,tab:e.tabIndex,left:e.scrollLeft,focused:document.activeElement===e})")
    current = (await _status(reader).text_content()).strip()
    await v.step("Pulsar flecha derecha después de ampliar", v.page.keyboard.press("ArrowRight"))
    left = await scroller.evaluate("""(e, left) => new Promise(resolve => {
      if (e.scrollLeft !== left) return resolve(e.scrollLeft);
      e.addEventListener('scroll', () => resolve(e.scrollLeft), { once: true });
      setTimeout(() => resolve(e.scrollLeft), 1000);
    })""", before["left"]) if before["sw"] > before["w"] and before["focused"] else before["left"]
    after = (await _status(reader).text_content()).strip()
    v.observe("Marco ampliado y destino de la flecha", f"{before}; {current} → {after}; posición horizontal: {left}px")
    if before["sw"] > before["w"] and (after != current or left == before["left"]):
        v.friction("almanaque-flechas-desplazamiento", "La lámina ampliada desborda horizontalmente, pero la flecha no permite desplazarla sin cambiar de documento.")
    v.recommend("En modo ampliado necesito desplazarme por la página sin cambiarla por accidente.", "Hacer enfocable la zona de lectura y no capturar globalmente sus flechas cuando está ampliada.")


async def almanac_reduced_motion(v):
    await v.step("Activar la preferencia reducida en el navegador de prueba", v.page.emulate_media(reduced_motion="reduce"))
    reader, _ = await _reader(v)
    await v.step("Pasar una lámina con la preferencia activa", reader.get_by_role("button", name="Página siguiente").click())
    sheet = reader.get_by_test_id("almanac-page")
    await expect(_status(reader)).to_contain_text("DOC.")
    motion = await sheet.evaluate("e=>({name:getComputedStyle(e).animationName,duration:getComputedStyle(e).animationDuration,active:e.getAnimations().length})")
    v.observe("Animación bajo preferencia reducida", f"Nombre {motion['name']}; duración {motion['duration']}; animaciones activas {motion['active']}.")
    if motion["name"] != "none" and motion["active"]:
        v.friction("almanaque-movimiento-reducido", f"La transición conserva {motion['name']} activa con preferencia reducida.")
    v.recommend("Quiero la información sin el giro de página cuando el sistema reduce movimiento.", "Preservar el trato de preferencia reducida y cubrir también la barra de progreso.")


async def almanac_text_equivalent(v):
    reader, _ = await _reader(v)
    await _pick(v, reader, 74)
    art = reader.get_by_test_id("almanac-page").get_by_role("img")
    alt = await art.get_attribute("alt") or ""
    note = reader.locator(".almanac-editorial-note")
    await expect(note).to_be_visible()
    text_mode = reader.get_by_role("button", name="Leer como texto", exact=True)
    v.observe("Alternativa de imagen y aviso editorial", f"{len(alt)} caracteres de alt; aviso editorial visible; {await note.get_by_role('link').count()} enlace de referencia.")
    if await text_mode.count():
        await v.step("Abrir la versión de lectura accesible", text_mode.click())
        await expect(reader.get_by_role("heading", name="Enfría y guarda", exact=True)).to_be_visible()
        await expect(art).to_have_count(0)
        await expect(note).to_be_visible()
        v.observe("Versión de lectura de DOC. 074", "Texto HTML estructurado y nota de seguridad en una región distinta.")
    else:
        v.friction("almanaque-lamina-sin-transcripcion", "Se muestra alt y aviso editorial, pero no se encontró un modo de texto para esta lámina.")
    v.recommend("Una nota de seguridad en HTML ayuda; aún necesito leer la lámina sin depender de una imagen.", "Añadir transcripción estructurada empezando por láminas prácticas, conservando el arte.")


async def almanac_page_edges(v):
    reader, _ = await _reader(v)
    prev = reader.get_by_role("button", name="Página anterior")
    next_page = reader.get_by_role("button", name="Página siguiente")
    await expect(prev).to_be_disabled()
    last = await _index(reader).locator("option").count() - 1  # Exclude the cover.
    await _pick(v, reader, last)
    await expect(next_page).to_be_disabled()
    v.observe("Límites del lector", f"Anterior deshabilitado en portada; Siguiente deshabilitado en {(await _status(reader).text_content()).strip()}.")
    await v.step("Volver una página desde el final", prev.click())
    await expect(_status(reader)).to_contain_text(f"DOC. {last - 1:03d}")
    v.recommend("Que el botón se desactive en los extremos me dice que llegué al final.", "Conservar esos estados y ofrecer un enlace claro a portada al terminar la edición.")


async def almanac_share_exact(v):
    await v.go("metodo")
    reader, _ = await _reader(v)
    previous = v.page.url
    await _pick(v, reader, 49)
    share = reader.get_by_role("button", name="Copiar enlace de esta lámina", exact=True)
    if await share.count():
        await v.page.evaluate("""Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: () => Promise.reject(new Error('Clipboard unavailable in this scenario')) },
        })""")
        await v.step("Obtener el enlace que compartiría si no hay acceso al portapapeles", share.click())
        link = reader.get_by_role("textbox", name="No se pudo copiar automáticamente. Copia este enlace:")
        await expect(link).to_be_focused()
        url = await link.input_value()
        v.observe("Enlace directo y URL del portal", f"{url}; la ruta del portal no cambió: {previous == v.page.url}")
        await v.step("Abrir el enlace compartido", v.page.goto(url))
        await expect(_status(reader)).to_contain_text("DOC. 049")
    else:
        v.friction("almanaque-enlace-a-lamina", "El lector no ofrece un enlace para compartir la lámina exacta.")
    v.recommend("Al recomendar una nota, prefiero enviar la lámina exacta en lugar del portal completo.", "Ofrecer «Copiar enlace de esta lámina» usando un identificador público estable.")


def _profile(name, years, specialty, viewport, scenario, focus, run):
    return dict(name=name, years=years, specialty=specialty, viewport=viewport, scenario=scenario, focus=focus, run=run)


CASES = [
    _profile("Araceli Nájera", 8, "Diseño de búsqueda", (390, 844), "Consulta un cítrico conocido con el teclado móvil sin autocorrección.", "Tolerancia ortográfica", lab_spelling),
    _profile("Baltasar Correa", 11, "Arquitectura de información", (1440, 900), "Audita si los conteos global y local comunican la misma lógica tras filtrar.", "Visibilidad del estado", lab_filter_counts),
    _profile("Cecilia Rojas", 4, "Diseño conversacional", (320, 640), "Busca un chile bajo un filtro que había dejado en Sal.", "Recuperación de estado vacío", lab_empty_conflict),
    _profile("Damián Cota", 13, "Accesibilidad de interacción", (1280, 800), "Con teclado compara el destino de la imagen y la acción Ficha de una tarjeta.", "Paradas repetidas de foco", lab_duplicate_trigger),
    _profile("Elisa Armenta", 7, "Diseño de interacción", (390, 844), "Agrega un componente usando Enter y continúa sin ratón.", "Foco tras agregar", lab_keyboard_add),
    _profile("Fabián Meza", 5, "Prototipado UX", (768, 1024), "Abre el detalle de un ingrediente para decidir si merece lugar en la mezcla.", "Transición detalle → edición", lab_add_from_details),
    _profile("Greta Mora", 12, "Diseño de formularios", (320, 640), "Comete un exceso de lote y corrige exactamente hasta el máximo.", "Error y recuperación de gramos", lab_overweight),
    _profile("Héctor Murillo", 6, "Content design", (430, 932), "Abrevia con dos letras el nombre de una mezcla que ya tiene cantidades válidas.", "Causa de acción inactiva", lab_short_alias),
    _profile("Inés Valverde", 10, "Diseño de herramientas creativas", (1440, 900), "Retira un componente para probar otra idea y deshace mentalmente la prueba.", "Reversibilidad de retirada", lab_readd_loses_grams),
    _profile("Julio Luján", 16, "Diseño de gestión de archivos", (1366, 900), "Quiere registrar el mismo ensayo bajo otro nombre sin cambiar composición.", "Tratamiento de duplicados y alias", lab_duplicate_alias),
    _profile("Karla Dávila", 9, "Diseño para interrupciones", (375, 812), "Recarga después de editar una cantidad posterior a un guardado.", "Persistencia de biblioteca y borrador", lab_reload_draft),
    _profile("León Arizmendi", 15, "Diseño inclusivo", (430, 932), "Crea una variante desde la biblioteca y continúa navegando con el teclado.", "Destino del foco tras reutilizar", lab_variant_mode),
    _profile("Maya Gordillo", 14, "Visualización de datos", (1440, 900), "Duplica un lote manteniendo la proporción para interpretar si cambia el radar.", "Escala relativa vs. dosis", lab_radar_unscaled),
    _profile("Nicolás Valle", 3, "Diseño de microcopy", (390, 844), "Ensaya un endulzante y cambia a indirecto para comprobar el aviso contextual.", "Alertas específicas de la preparación", lab_sugar_guard),
    _profile("Olivia Pineda", 12, "Diseño de seguridad de datos", (1366, 900), "Descarta un ensayo propio guardado y comprueba si se puede recuperar.", "Deshacer una acción destructiva", lab_delete_saved),
    _profile("Pedro Juárez", 10, "Diseño de continuidad", (390, 844), "Interrumpe una lectura para visitar Recetario y vuelve al manuscrito.", "Retomar el documento", almanac_resume),
    _profile("Queralt Zepeda", 18, "Arquitectura de colecciones", (1440, 900), "Busca por la primera letra de un tema sin saber el número de lámina.", "Acceso al índice por título", almanac_letter_index),
    _profile("Rita Soria", 7, "Diseño para visión reducida", (320, 640), "Continúa a la página siguiente después de ampliar una lámina.", "Preferencia de lectura entre láminas", almanac_zoom_reset),
    _profile("Samuel Robledo", 4, "Diseño móvil", (390, 844), "Alterna ampliar y ajustar en un teléfono de uso cotidiano.", "Reconocimiento del modo y blanco táctil", almanac_fit_toggle),
    _profile("Tania Velasco", 16, "Accesibilidad de navegación", (1280, 800), "Sale por Escape desde una lámina intermedia para continuar con Tab en el portal.", "Restauración de foco", almanac_keyboard_exit),
    _profile("Ulises Reyes", 6, "Interacción por teclado", (390, 844), "Intenta desplazarse horizontalmente por una página ampliada con flechas.", "Teclas de navegación vs. lectura", almanac_keyboard_pan),
    _profile("Vera Luz", 8, "Diseño de movimiento", (1024, 768), "Activa movimiento reducido y comprueba la animación real de la lámina.", "Preferencias del sistema", almanac_reduced_motion),
    _profile("Walter Beltrán", 13, "Diseño de contenido accesible", (1440, 900), "Busca la versión de lectura textual de una lámina con nota editorial.", "Equivalente textual", almanac_text_equivalent),
    _profile("Ximena Ibarra", 5, "Diseño de estados", (768, 1024), "Llega al último documento desde el índice y comprueba los controles en los extremos.", "Límites y acciones deshabilitadas", almanac_page_edges),
    _profile("Yara Méndez", 9, "Diseño de colaboración", (430, 932), "Abre una nota que quiere recomendar y mira si la URL conserva el número.", "Enlaces a una lámina precisa", almanac_share_exact),
]
