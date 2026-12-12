"""Fictional UX specialisms testing different planning interactions in Chromium."""

import re

from playwright.async_api import expect


def button(panel, name):
    return panel.get_by_role("button", name=name, exact=True)


def field(panel, name):
    return panel.get_by_label(name, exact=True)


async def text(locator):
    await expect(locator).to_be_visible(timeout=3500)
    return " ".join((await locator.inner_text()).split())


async def use(v, section):
    await v.go(section)
    return v.page.get_by_test_id("quick-fire-planner") if section == "planificador" else v.page.locator("#carne .meat-calculator")


async def advanced(v):
    await use(v, "planificador")
    fold = v.page.locator("#planificador-avanzado")
    if await fold.get_attribute("open") is None:
        await v.step("Abrir el planificador avanzado", fold.locator(":scope > summary").click())
    return fold


async def open_details(v, panel, pattern):
    summary = panel.locator("summary").filter(has_text=re.compile(pattern))
    if await summary.locator("..").get_attribute("open") is None:
        await v.step("Desplegar " + pattern.strip("^$"), summary.click())
    return summary


async def meat_amount(v, panel, title):
    result = await text(panel.locator(".meat-amount"))
    v.observe(title, result)
    return result


async def fire_amount(v, panel, title):
    result = await text(panel.locator(".quick-fire-quantity"))
    v.observe(title, result)
    return result


async def equipment(v, quick, value, label):
    await v.step(label, field(quick, "Equipo").select_option(value))


async def choose(v, panel, value, label):
    await v.step(label, field(panel, "Preparación").select_option(value))


async def edit(v, panel, name, value, label=None):
    await v.step(label or f"Escribir {value} en {name}", field(panel, name).fill(value))


async def safe_base(v, panel, duration="2"):
    await v.step("Elegir el punto de partida Comida directa", panel.get_by_role("button", name=re.compile(r"^Comida directa")).click())
    await edit(v, panel, "Horas de cocción", duration)


async def build_plan(v, panel):
    await v.step("Construir plan", button(panel, "Construir plan de fuego").click())
    await expect(panel.get_by_role("status", name="Plan de fuego listo")).to_be_visible()


async def save_example(v, panel, name):
    await edit(v, panel, "Nombre del plan", name)
    await v.step("Guardar el ejemplo sólo en esta sesión aislada", button(panel, "Guardar plan").click())
    await expect(panel.get_by_test_id("fire-presets").get_by_role("heading", name=name, exact=True)).to_be_visible()


async def clipboard_probe(page, deny):
    # Do not modify the host clipboard; only test the site's two real UI paths.
    await page.evaluate("""deny => {
      const writeText = async value => {
        if (deny) throw new DOMException('Bloqueado en esta prueba', 'NotAllowedError');
        window.__designCopied = value;
      };
      if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText', {configurable:true,value:writeText});
      else Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText}});
    }""", deny)


async def empty_people(v):
    p = await use(v, "carne")
    people = field(p, "Personas")
    await v.step("Introducir cero para el grupo", people.fill("0"))
    await expect(people).to_have_attribute("aria-invalid", "true")
    shown = await people.input_value()
    problem = await text(p.locator("#meat-guests-error"))
    await expect(button(p, "Calcular combustible")).to_be_disabled()
    v.observe("Valor visible y error", f"{shown!r} → {problem}")
    if shown == "":
        v.friction("cero-personas-desaparece", "Escribir 0 borra el dato del campo, aunque sí aparece el mensaje. No se puede distinguir visualmente entre borrar y teclear un valor fuera del rango.")
    await edit(v, p, "Personas", "8", "Corregir a ocho sin salir del formulario")
    await expect(button(p, "Calcular combustible")).to_be_enabled()
    await meat_amount(v, p, "Compra recuperada")
    v.recommend("Prefiero ver el dato que tecleé aunque esté fuera del rango; así sé qué corregir.", "Mantener el texto crudo del campo mientras se edita y validar por separado, sin cambiar el aviso ni la desactivación del botón.")


async def decimal_people(v):
    p = await use(v, "carne")
    await choose(v, p, "ribeye", "Seleccionar ribeye para la comida")
    people = field(p, "Personas")
    await v.step("Pegar un número con fracción en el campo de personas", people.fill("2.5"))
    await expect(people).to_have_attribute("aria-invalid", "true")
    v.observe("Validación", await text(p.locator("#meat-guests-error")))
    described = await people.get_attribute("aria-describedby")
    v.observe("Asociación de error", described)
    await v.step("Subir al siguiente entero con el teclado", people.press("ArrowUp"))
    await expect(people).to_have_value("3")
    await meat_amount(v, p, "Resultado corregido sin recargar")
    v.recommend("Me funciona corregir con la flecha sin dejar el campo y que se limpie el error.", "Conservar la asociación del mensaje con Personas; medir además la entrada de comas decimales cuando se prueben teclados físicos.")


async def collapsed_invalid_portion(v):
    p = await use(v, "carne")
    await edit(v, p, "Personas", "6")
    portion = await open_details(v, p, "^Ajustar porción")
    await edit(v, p, "Gramos cocidos por persona", "10")
    v.observe("Error dentro del detalle", await text(p.locator("#meat-portion-error")))
    await v.step("Colapsar el ajuste para volver a la lista", portion.click())
    await expect(button(p, "Calcular combustible")).to_be_disabled()
    v.observe("Resultado visible con el detalle cerrado", await text(p.locator(".meat-amount")))
    if not await p.locator("#meat-portion-error").is_visible():
        v.friction("porcion-invalida-quedaba-oculta", "Colapsar Ajustar porción oculta el campo y su error accionable, pero la compra y el paso a combustible siguen bloqueados; el resultado sólo pide revisar la porción.")
    v.recommend("Si un ajuste opcional bloquea todo, quiero poder saltar al campo que tengo que corregir.", "Mostrar «Revisar porción» como enlace o botón que abra el detalle y enfoque el campo, o señalizar el error en el título del desplegable.")


async def portion_change_cut(v):
    p = await use(v, "carne")
    await choose(v, p, "res-sin-hueso", "Definir una porción manual para carne asada")
    await open_details(v, p, "^Ajustar porción$")
    await edit(v, p, "Gramos cocidos por persona", "225")
    input_ = field(p, "Gramos cocidos por persona")
    await choose(v, p, "cerdo-sin-hueso", "Comparar precio total con lomo")
    after = await input_.input_value()
    await choose(v, p, "res-sin-hueso", "Volver al plato original")
    value = await input_.input_value()
    v.observe("Porción antes / al cambiar / al volver", f"225 g → {after or 'vacío (sugerencia)'} → {value or 'vacío (sugerencia)'}")
    if not value:
        v.friction("porcion-manual-no-vuelve", "El cambio de preparación vuelve a sugerencia automática y al regresar no recupera la porción manual anterior. El estado no se anuncia durante el cambio.")
    v.recommend("Si comparo dos cortes no quiero usar porciones distintas por accidente.", "Avisar que cambiar preparación restaura la sugerencia o conservar una porción manual por preparación durante esta sesión.")


async def denied_clipboard(v):
    p = await use(v, "carne")
    await choose(v, p, "espaldilla-cerdo", "Preparar la compra de pulled pork")
    await edit(v, p, "Personas", "9")
    await clipboard_probe(v.page, True)
    await v.step("Copiar con el portapapeles denegado como en un visor móvil", button(p, "Copiar lista").click())
    manual = p.get_by_role("textbox", name="Lista para copiar", exact=True)
    await expect(manual).to_be_visible()
    v.observe("Lista recuperable en texto", (await manual.input_value()).replace("\n", " | "))
    v.observe("Después del fallback", await v.page.evaluate("document.activeElement?.textContent.trim()"))
    if not await manual.evaluate("el => document.activeElement === el"):
        v.friction("copia-manual-sin-foco", "La lista manual aparece con su etiqueta y el aviso visible, pero el foco sigue fuera del texto. En teclado hace falta navegar al campo y seleccionar.")
    v.recommend("Si el navegador bloquea copiar, ponme directamente en el texto listo para seleccionar.", "Enfocar el campo sólo en la ruta de error y seleccionar su contenido sin mover el scroll si ya está visible.")


async def copy_portion_change(v):
    p = await use(v, "carne")
    await choose(v, p, "pollo-entero", "Revisar un pollo para el grupo")
    await clipboard_probe(v.page, False)
    await edit(v, p, "Personas", "6")
    await v.step("Copiar la lista inicial", button(p, "Copiar lista").click())
    feedback = p.locator('.meat-note[role="status"]')
    await expect(feedback).to_have_text("Lista copiada.")
    copied = await v.page.evaluate("window.__designCopied")
    await edit(v, p, "Personas", "10", "Ajustar después de recibir más confirmaciones")
    await expect(feedback).to_have_text("")
    v.observe("Portapapeles anterior frente a la compra actual", f"{copied.splitlines()[0]} seguía copiado; vista actual: {await text(p.locator('.meat-amount'))}")
    await v.step("Copiar de nuevo", button(p, "Copiar lista").click())
    await expect(feedback).to_have_text("Lista copiada.")
    v.observe("Nueva copia", (await v.page.evaluate("window.__designCopied")).splitlines()[0])
    v.recommend("Me sirve que desaparezca el éxito si el cálculo cambió; no quiero confundir una copia anterior con la actual.", "Conservar ese reinicio y explorar un aviso corto «Cambió la lista; vuelve a copiarla», sin escribir al portapapeles por cuenta del usuario.")


async def no_sides_quantities(v):
    p = await use(v, "carne")
    await edit(v, p, "Personas", "11")
    sides = p.get_by_role("checkbox", name="Incluir acompañamientos", exact=True)
    await v.step("Excluir todas las guarniciones porque ya están compradas", sides.uncheck())
    group = p.locator(".meat-sides")
    v.observe("Guarniciones que siguen a la vista", await text(group))
    await clipboard_probe(v.page, False)
    await v.step("Copiar para ver qué llega al supermercado", button(p, "Copiar lista").click())
    await expect(p.locator('.meat-note[role="status"]')).to_have_text("Lista copiada.")
    copied = await v.page.evaluate("window.__designCopied")
    v.observe("Lista copiada sin guarniciones", copied)
    if await group.locator("li strong").count():
        v.friction("guarniciones-excluidas-aun-muestran-cantidades", "Las cantidades quedan al mismo nivel visual después de excluir acompañamientos; el texto dice que no están en la copia, pero la sección está bajo «Lista de compra».")
    v.recommend("Quiero distinguir en un vistazo lo que ya tengo de lo que compraré.", "Separar «Sugerencias opcionales» de la lista copiable o bajar visualmente las cantidades que se excluyeron, sin borrar su referencia.")


async def optional_extra(v):
    p = await use(v, "carne")
    await choose(v, p, "res-sin-hueso", "Comparar la compra con y sin un extra")
    await edit(v, p, "Personas", "7")
    optional = p.get_by_role("checkbox", name=re.compile("chorizo", re.I))
    await v.step("Añadir el chorizo opcional sólo al primer plato", optional.check())
    v.observe("Extra incluido", await text(optional.locator("..")))
    await choose(v, p, "ribeye", "Cambiar a ribeye para comparar")
    await choose(v, p, "res-sin-hueso", "Volver a carne asada")
    v.observe("Extra al volver", f"Marcado: {await optional.is_checked()}; equipo mantiene el número de personas: {await field(p, 'Personas').input_value()}")
    v.recommend("Si vuelvo a esta preparación, está bien que recuerde el extra que elegí para ella y no se lo sume a otra.", "Mantener la distinción por preparación y aplicar las mismas convenciones de estado a otros ajustes, o avisar dónde son distintos.")


async def whole_piece(v):
    p = await use(v, "carne")
    await choose(v, p, "brisket", "Buscar una pieza entera para pocas personas")
    await edit(v, p, "Personas", "2")
    v.observe("Compra, porciones y sobrante", await text(p.locator(".meat-purchase-summary")))
    await open_details(v, p, "^Cómo se calculó$")
    v.observe("Referencia de la pieza", await text(p.locator(".meat-result details")))
    await v.step("Abrir la receta para verificar si admite media pieza", button(p, "Ver receta").click())
    sheet = v.page.get_by_role("dialog", name="Brisket", exact=True)
    v.observe("Alcance indicado en la ficha", await text(sheet.locator(".recipe-content-note")))
    v.recommend("Para dos personas me interesa saber si la compra es la pieza completa y cuánto sobra, no sólo el número de kilos.", "Mantener el sobrante y ofrecer el aviso «esta receta usa una pieza entera» junto al selector, sin inventar tiempos para media pieza.")


async def cook_surplus_plural(v):
    p = await use(v, "carne")
    await choose(v, p, "costilla-cerdo", "Medir el salto entre un costillar y dos")
    await edit(v, p, "Personas", "3")
    before = await text(p.locator(".meat-purchase-summary"))
    await v.step("Agregar un comensal con flecha Arriba", field(p, "Personas").press("ArrowUp"))
    after = await text(p.locator(".meat-purchase-summary"))
    v.observe("Antes", before)
    v.observe("Después", after)
    v.recommend("Si agregar una persona cambia las piezas, quiero ver por qué apareció el salto, no sólo un peso que se duplicó.", "Dar prioridad al contador de piezas y al sobrante junto al total, manteniendo en segundo nivel cómo se redondeó.")


async def quick_assumptions(v):
    q = await use(v, "planificador")
    await choose(v, q, "res-sin-hueso", "Seleccionar carne asada para cocción directa")
    await equipment(v, q, "kettle", "Elegir el kettle de referencia")
    await fire_amount(v, q, "Salida principal")
    await open_details(v, q, "^Supuestos y fuentes$")
    v.observe("Conversión y fuente explícitas", await text(q.locator(".quick-fire-details")))
    v.recommend("Me tranquiliza que no convierta las briquetas en kilos usando una equivalencia inventada.", "Conservar la distinción de unidades y acercar la advertencia a la cifra de carga inicial en una línea de lectura rápida.")


async def quick_condition(v):
    q = await use(v, "planificador")
    await choose(v, q, "costilla-cerdo", "Probar costillar indirecto ahumado")
    await equipment(v, q, "kamado", "Indicar el kamado sin modelo verificado")
    result = await fire_amount(v, q, "Límite del cálculo")
    confirmations = q.locator(".quick-fire-confirm")
    await expect(confirmations.get_by_role("checkbox")).not_to_be_checked()
    v.observe("Condición real mostrada junto al selector", await text(confirmations))
    await equipment(v, q, "offset", "Comparar con el offset, sin marcar la casilla anterior")
    after = await fire_amount(v, q, "Referencia de otro equipo")
    v.observe("Cambio sin certificar el equipo", f"{result} → {after}")
    v.recommend("Prefiero que no calcule hasta confirmar el montaje, pero quiero saber qué parte del equipo tengo que mirar.", "Añadir una explicación de qué revisar y enlazar de forma directa al ajuste relevante, sin marcar ninguna casilla automáticamente.")


async def oven_recipe_handoff(v):
    q = await use(v, "planificador")
    await choose(v, q, "costilla-cerdo", "Abrir el costillar en el calculador")
    await equipment(v, q, "horno_electrico", "Elegir horno eléctrico sin cambiar aún la variante")
    await fire_amount(v, q, "Horno ante la variante de ahumado")
    await v.step("Cambiar a Hornear sin humo", field(q, "Cómo preparar el costillar").select_option("hornear"))
    await fire_amount(v, q, "Nueva estimación")
    v.observe("Configuración del horno en resultado", await text(q.locator(".quick-fire-facts")))
    await v.step("Seguir por Ver receta desde la variante de horno", button(q, "Ver receta").click())
    r = v.page.get_by_role("dialog", name="Costillar de cerdo", exact=True)
    meta = await text(r.locator(".recipe-sheet-meta"))
    method = await text(r.locator(".recipe-content-note"))
    v.observe("Ficha abierta tras elegir horno", f"{meta} · {method}")
    if "en asador" in meta.lower() and "horno" in method.lower():
        v.friction("horno-no-llega-al-resumen-de-receta", "El calculador pasa de la variante de horno (1 h 30 min–2 h) a una ficha cuyo resumen destaca 4–5 h en asador. Sí describe el horno más abajo; el dato elegido no se refleja arriba.")
    v.recommend("Ya elegí horno. Prefiero ver ese tiempo al abrir la ficha, no que parezca que mi selección se deshizo.", "Conservar la variante en el encabezado y hacer visible la alternativa de asador, sin duplicar recetas ni reescribir el cálculo.")


async def compare_gas(v):
    q = await use(v, "planificador")
    await choose(v, q, "res-sin-hueso", "Mantener una preparación fija para comparar")
    await equipment(v, q, "gas_lp", "Elegir gas LP")
    lp = await fire_amount(v, q, "Resultado de gas LP")
    await equipment(v, q, "gas_natural", "Cambiar únicamente el combustible del equipo")
    natural = await fire_amount(v, q, "Resultado de gas natural")
    v.observe("Unidades del equipo", f"{lp} / {natural}")
    v.recommend("Una cifra menor no implica menos consumo cuando la unidad cambió. Valoro que esté escrita al lado.", "Mostrar etiqueta de combustible y unidad junto al número en ambas vistas, sin sumar ni comparar directamente magnitudes de distinta unidad.")


async def quick_invalid_context(v):
    p = await use(v, "carne")
    await edit(v, p, "Personas", "0")
    await expect(button(p, "Calcular combustible")).to_be_disabled()
    q = await use(v, "planificador")
    v.observe("Desde menú con Personas inválido", await text(q.locator(".quick-fire-quantity")))
    v.observe("Alcance que sí aparece", await text(q.locator(".quick-fire-note").first))
    group_notice = await q.get_by_text("El cálculo de compra quedó incompleto.", exact=False).is_visible()
    await v.step("Volver a Carne desde el calculador", button(q, "Calcular carne").click())
    await expect(field(p, "Personas")).to_have_attribute("aria-invalid", "true")
    v.observe("Estado al volver al cálculo del grupo", await text(p.locator(".meat-amount")))
    if not group_notice:
        v.friction("contexto-quick-grupo-invalido", "El botón en Carne lleva una lista válida, pero el acceso independiente a Combustible todavía calcula la tanda de referencia sin avisar que el grupo anterior estaba incompleto.")
    v.recommend("Quiero poder usar el calculador de forma autónoma, pero si olvidé corregir el grupo no lo tomaría como un plan completo.", "Distinguir en el resultado «sólo referencia de una tanda» de «vinculado a tu lista», sin bloquear el acceso independiente.")


async def large_batch(v):
    p = await use(v, "carne")
    await choose(v, p, "costilla-cerdo", "Preparar varias piezas para el grupo")
    await edit(v, p, "Personas", "18")
    v.observe("Compra para el grupo", await text(p.locator(".meat-purchase-summary")))
    await v.step("Seguir al cálculo de combustible", button(p, "Calcular combustible").click())
    q = v.page.get_by_test_id("quick-fire-planner")
    await equipment(v, q, "offset", "Aplicar el equipo disponible")
    await fire_amount(v, q, "Cantidad mostrada")
    scope = " | ".join(await q.locator(".quick-fire-note").all_inner_texts())
    v.observe("Para el grupo frente a tanda de referencia", scope)
    if "tanda" in scope.lower() and not await q.locator(".quick-fire-note a").count():
        v.friction("alcance-de-tanda-sin-atajo", "El resultado explica qué hacer si no cabe en una tanda, pero el texto que dirige al editor avanzado no es un enlace accionable.")
    v.recommend("Me gustaría pasar al editor desde el aviso en lugar de buscarlo en la página.", "Vincular «ajusta la duración» al editor conservando el alcance de una tanda; no multiplicar el estimado por invitado.")


async def quick_accessible_status(v):
    q = await use(v, "planificador")
    await choose(v, q, "costilla-res", "Leer una preparación con distintivo de tiempo")
    select = field(q, "Equipo")
    await v.step("Elegir offset y comprobar el anuncio dinámico", select.select_option("offset"))
    live = q.locator(".quick-fire-quantity")
    v.observe("Región de anuncio", f"aria-live={await live.get_attribute('aria-live')}, aria-atomic={await live.get_attribute('aria-atomic')}; {await text(live)}")
    await select.focus()
    await v.step("Cambiar a horno eléctrico sin sacar el foco del selector", select.select_option("horno_electrico"))
    await expect(select).to_be_focused()
    v.observe("Mensaje en la misma región", await text(live))
    v.observe("Foco tras cambiar de opción", await v.page.evaluate("document.activeElement?.tagName"))
    v.recommend("Quiero que cambie el resultado sin sacar el foco del control que estoy usando.", "Conservar el anuncio de la cantidad o el bloqueo; contrastar después con lectores de pantalla reales, en especial cómo se anuncia la indicación para recuperarse.")


async def advanced_field_error(v):
    p = await advanced(v)
    await safe_base(v, p)
    await edit(v, p, "Temperatura de trabajo", "0", "Introducir una temperatura fuera del rango para probar el error")
    await v.step("Pedir una guía con ese campo inválido", button(p, "Construir plan de fuego").click())
    alert = p.get_by_role("alert")
    v.observe("Validación del resumen", await text(alert))
    await expect(alert).to_be_focused()
    temp = field(p, "Temperatura de trabajo")
    invalid = await temp.get_attribute("aria-invalid")
    v.observe("Descripción junto al campo", f"aria-invalid de Temperatura: {invalid!r}, aria-describedby: {await temp.get_attribute('aria-describedby')!r}")
    correction = alert.get_by_role("link", name=re.compile(r"Revisa la temperatura"))
    if invalid != "true" or not await correction.count():
        v.friction("avanzado-alerta-sin-marca-en-campo", "El resumen requiere un enlace de corrección que lleve al campo marcado como inválido.")
    else:
        await v.step("Ir a Temperatura desde el resumen accesible", correction.click())
        await expect(temp).to_be_focused()
    await v.step("Recuperar el valor del formulario con Usar sugerida", button(p, "Usar sugerida").click())
    await build_plan(v, p)
    v.recommend("El resumen con foco me orienta; el siguiente paso debería llevarme a la temperatura que falló.", "Enlazar el resumen con los controles inválidos y asociar el mensaje al campo mediante aria-describedby.")


async def advanced_manual_units(v):
    p = await advanced(v)
    await safe_base(v, p)
    await edit(v, p, "Temperatura de trabajo", "180", "Fijar manualmente 180 con °C en el rótulo")
    await open_details(v, p, "^Detalles del plan")
    await v.step("Cambiar la unidad a Fahrenheit sin volver a escribir la cifra", field(p, "Unidad de temperatura").select_option("F"))
    temp = field(p, "Temperatura de trabajo")
    number = await temp.input_value()
    label_note = await text(temp.locator(".."))
    v.observe("Rótulo, cifra y aviso inmediato", f"{label_note} / cifra: {number}")
    v.observe("Advertencia dentro del ajuste de unidad", await text(field(p, "Unidad de temperatura").locator("..")))
    await build_plan(v, p)
    result = await text(p.get_by_text("Temperatura de trabajo", exact=True).locator("xpath=following-sibling::dd"))
    v.observe("Temperatura que aparece en la guía", result)
    if number != "356" or "°F" not in label_note or result != "356 °F":
        v.friction("cambio-unidad-reinterpreta-temperatura-manual", "180 °C deben equivaler a 356 °F en el campo y en la guía; cambiar la unidad no debe cambiar el ajuste físico.")
    v.recommend("Cambiar cómo leo la unidad no debería redefinir la temperatura manual que ya puse.", "Ofrecer convertir el valor conservando la temperatura física o pedir confirmación explícita para reinterpretar manuales y etapas; mantener la advertencia junto al número.")


async def advanced_rate_reset(v):
    p = await advanced(v)
    await safe_base(v, p)
    fold = await open_details(v, p, "^Ajustes de referencia")
    await edit(v, p, "Consumo por hora", "0.45", "Introducir un consumo horario ficticio para comparar UX")
    await v.step("Colapsar el ajuste antes de corregir temperatura", fold.click())
    await edit(v, p, "Temperatura de trabajo", "215", "Corregir sólo la temperatura general")
    notice = p.locator(".planner-fuel-notice")
    alerted = await notice.is_visible()
    rate_control = field(p, "Consumo por hora")
    if alerted:
        v.observe("Aviso con el ajuste cerrado", await text(notice))
        await v.step("Volver a la referencia desde el aviso", notice.get_by_role("link", name="Revisar el ajuste", exact=True).click())
        await expect(rate_control).to_be_focused()
    else:
        await v.step("Volver a abrir la referencia", fold.click())
    rate = await rate_control.input_value()
    v.observe("Consumo manual al volver", f"0.45 → {rate or 'vacío'}")
    if not rate and not alerted:
        v.friction("tasa-manual-se-borra-sin-aviso", "Modificar la temperatura elimina la tasa manual que se escribió en el detalle. El motivo puede ser válido, pero al cerrar/abrir no se ve aviso de que cambió la base del cálculo.")
    v.recommend("Si mi tasa ya no es aplicable, bien que deje de usarse; necesito saber que cambió el origen del estimado.", "Indicar «consumo manual descartado al cambiar temperatura» junto al resultado y permitir volver al campo sin conservar un dato no comparable.")


async def advanced_stage_pause(v):
    p = await advanced(v)
    await safe_base(v, p)
    await open_details(v, p, "^Detalles del plan")
    await v.step("Crear una etapa manual", button(p, "Añadir etapa").click())
    first = p.get_by_role("group", name="Etapa 1", exact=True)
    stage_type = field(first, "Tipo de etapa 1")
    temperature = first.get_by_label(re.compile(r"Temperatura de etapa 1"))
    await v.step("Poner una temperatura ficticia en la etapa", temperature.fill("180"))
    await v.step("Cambiar temporalmente a pausa", stage_type.select_option("pausa"))
    await expect(temperature).to_be_disabled()
    await v.step("Reconsiderarlo y volver a cocción", stage_type.select_option("coccion"))
    v.observe("Al regresar a cocción", f"Temperatura editable: {await temperature.is_enabled()}; valor: {await temperature.input_value()!r}")
    if await temperature.input_value() == "":
        v.friction("etapa-no-recupera-al-revertir-tipo", "Cambiar a pausa borra la temperatura (lo dice la ayuda). Si se vuelve inmediatamente a cocción, no se recupera la edición anterior ni se ofrece deshacer.")
    v.recommend("Me parece correcto que una pausa no tenga temperatura; si cambié de idea en el mismo instante, preferiría deshacerlo.", "Conservar un borrador temporal por tipo de etapa o incluir «Deshacer cambio» sin usar la temperatura al calcular una pausa.")


async def advanced_edit_invalidates(v):
    p = await advanced(v)
    await safe_base(v, p, "1.25")
    await build_plan(v, p)
    output = p.get_by_role("region", name="Plan de fuego", exact=True)
    expect_print = button(output, "Imprimir / PDF")
    await expect(expect_print).to_be_enabled()
    await edit(v, p, "Horas de cocción", "1.5", "Corregir la duración después de ver el resultado")
    await expect(expect_print).to_have_count(0)
    v.observe("Resultado obsoleto retirado", await text(output.locator(".planner-empty")))
    await build_plan(v, p)
    await expect(expect_print).to_be_enabled()
    v.observe("Guía vuelve a estar disponible", await text(output.get_by_role("status", name="Plan de fuego listo")))
    v.recommend("Prefiero que quite una guía desactualizada antes de dejarme imprimir y que explique cómo reactivarla.", "Distinguir visualmente «pendiente de reconstruir» de la primera visita; conservar el bloqueo de impresión de datos obsoletos.")


async def advanced_replace_cancel(v):
    p = await advanced(v)
    await safe_base(v, p)
    await save_example(v, p, "Prueba de diseño")
    await edit(v, p, "Horas de cocción", "3", "Preparar una revisión sin perder el original")
    await v.step("Intentar guardar sobre el nombre original", button(p, "Guardar plan").click())
    confirm = p.get_by_role("group", name="Confirmar reemplazo", exact=True)
    await expect(confirm).to_be_visible()
    v.observe("Opciones y texto de reemplazo", await text(confirm))
    v.observe("Foco al mostrar la decisión", await v.page.evaluate("document.activeElement?.textContent.trim()"))
    await v.step("Cancelar en lugar de sobrescribir", button(confirm, "Cancelar").click())
    item = p.get_by_test_id("fire-presets").locator("article")
    await expect(item).to_have_count(1)
    v.observe("Original después de cancelar", await text(item))
    v.recommend("Cancelar debe conservar mi prueba guardada. También quiero que el teclado me acerque a las opciones nuevas.", "Enfocar el grupo de confirmación o su encabezado y devolver el foco a Guardar al cancelar, sin convertir Reemplazar en acción por defecto.")


async def advanced_print_unsaved(v):
    p = await advanced(v)
    await safe_base(v, p)
    await build_plan(v, p)
    await v.step("Abrir la vista imprimible sin guardar un plan", button(p, "Imprimir / PDF").click())
    dialog = v.page.get_by_role("dialog", name="Mi plan de fuego", exact=True)
    await expect(dialog).to_be_visible()
    v.observe("Vista imprimible sin nombre guardado", await text(dialog.locator("header")))
    await v.step("Simular medios de impresión sin enviar a la impresora", v.page.emulate_media(media="print"))
    await expect(v.page.locator("dialog .product-sheet-toolbar")).to_be_hidden()
    v.observe("Impresión", "La barra de controles queda fuera de la impresión.")
    await v.step("Volver a pantalla", v.page.emulate_media(media="screen"))
    await v.step("Cerrar la vista previa con Escape", v.page.keyboard.press("Escape"))
    await expect(button(p, "Imprimir / PDF")).to_be_focused()
    v.observe("Salida de la vista previa", "Devuelve el foco a Imprimir / PDF y la biblioteca sigue sin artículos.")
    v.recommend("Me gusta poder llevar el plan aunque no quiera guardarlo en este navegador.", "Conservar la vista previa y su regreso; si se ofrece Descargar PDF, explicar que usa el diálogo del navegador si no hay descarga directa.")


async def advanced_delete_undo(v):
    p = await advanced(v)
    await safe_base(v, p)
    await save_example(v, p, "Ensayo recuperable")
    item = p.get_by_test_id("fire-presets").locator("article")
    await v.step("Eliminar únicamente el ejemplo de esta sesión", button(item, "Eliminar plan Ensayo recuperable").click())
    await expect(item).to_have_count(0)
    undo = button(p, "Deshacer eliminación")
    await expect(undo).to_be_visible()
    v.observe("Recuperación ofrecida", await text(undo.locator("..")))
    v.observe("Foco posterior", await v.page.evaluate("document.activeElement?.tagName"))
    await v.step("Deshacer sin recargar", undo.click())
    await expect(item).to_have_count(1)
    v.observe("Plan restaurado", await text(item))
    v.recommend("Para un borrador local prefiero poder deshacer, en vez de una confirmación invasiva en cada borrado.", "Dar visibilidad suficiente a Deshacer y acercar el foco al aviso tras retirar la tarjeta. Mantener la limitación explícita a esta página.")


def case(name, years, specialty, viewport, scenario, focus, section, run, mode="toque"):
    return dict(name=name, years=years, specialty=specialty, viewport=viewport, scenario=scenario,
                focus=focus, section=section, mode=mode, run=run)


CASES = [
    case("Aitana Cárdenas", 3, "Diseño de formularios", (320, 568), "Apunta los invitados en el teléfono y teclea primero un cero.", "Edición sin destrucción del dato", "carne", empty_people),
    case("Nicolás de la Peña", 11, "Accesibilidad de formularios", (1280, 800), "Pega un número decimal de una hoja y lo corrige sin ratón.", "Recuperación y asociación del error", "carne", decimal_people, "teclado"),
    case("Laura Iturbe", 8, "Sistemas de diseño", (390, 700), "Ajusta la porción, detecta un error y colapsa el panel para despejar la vista.", "Errores en contenido colapsado", "carne", collapsed_invalid_portion),
    case("Julián Ortega", 4, "UX de herramientas de decisión", (768, 1024), "Hace dos comparaciones de compra con una porción que fijó él mismo.", "Persistencia selectiva de ajustes", "carne", portion_change_cut, "mixto"),
    case("Daniela Cornejo", 6, "Diseño móvil y navegadores embebidos", (360, 700), "Trata de copiar desde un visor simulado que bloquea el portapapeles.", "Salida alternativa y foco", "carne", denied_clipboard),
    case("Rogelio Freyre", 15, "Diseño de productividad", (1440, 900), "Copia una lista para el supermercado y vuelve a ajustarla al confirmarse invitados.", "Aviso de copia y contenido vigente", "carne", copy_portion_change, "ratón"),
    case("Jimena Alcocer", 5, "Arquitectura de información", (390, 844), "Ya tiene las guarniciones; compara qué sigue en pantalla con lo que en verdad copia.", "Separar opcionales de lista de compra", "carne", no_sides_quantities),
    case("Gaspar Saavedra", 2, "Diseño de interacción", (412, 830), "Agrega un extra, prueba otro corte y vuelve al menú original.", "Compromiso reversible y memoria de opciones", "carne", optional_extra),
    case("Mayra Rocha", 13, "UX de comercio y cantidades", (1440, 810), "Dimensiona un brisket entero para dos y consulta si hay instrucciones para una pieza menor.", "Compra por piezas frente al rendimiento", "carne", whole_piece, "ratón"),
    case("Rodrigo Beltrán", 8, "Diseño de visualización de datos", (820, 1180), "Incrementa el grupo hasta que cambia el número de costillares.", "Dar contexto a un salto en la cantidad", "carne", cook_surplus_plural, "teclado"),
    case("Valeria Treviño", 9, "UX writing técnico", (412, 915), "Compra combustible y consulta de dónde salen las unidades de referencia.", "Comprensión de unidades y fuentes", "planificador", quick_assumptions),
    case("Iris Murillo", 16, "Diseño de experiencias con validación", (390, 740), "Prueba un montaje que no ha verificado y decide buscar una opción alternativa.", "Recuperación sin omitir salvaguardas", "planificador", quick_condition),
    case("Germán Tovar", 7, "Diseño de journeys", (320, 640), "Quiere hacer costillar sin humo en su horno y pasa del cálculo a las instrucciones.", "Continuidad semántica de la variante", "planificador", oven_recipe_handoff),
    case("Sara Loyola", 10, "Diseño de información técnica", (1440, 900), "Compara la salida de gas LP con la de gas natural manteniendo la receta.", "Contextualizar magnitudes no equivalentes", "planificador", compare_gas, "ratón"),
    case("Mateo Medina", 3, "Diseño de navegación", (360, 780), "Deja pendiente Personas y vuelve a probar la salida desde el menú en vez de seguir el botón.", "Ruta autónoma frente a contexto inválido", "planificador", quick_invalid_context),
    case("Paulina Leyva", 12, "Diseño de producto para equipos", (768, 960), "Planea costilla para un grupo grande e intenta seguir la indicación para preparar más tandas.", "Acción al pie del aviso y no mera instrucción", "planificador", large_batch, "mixto"),
    case("Esteban Robles", 14, "Ingeniería de accesibilidad", (1366, 768), "Cambia equipo y analiza qué parte del resultado anuncia una incompatibilidad.", "Live region y mantenimiento del foco", "planificador", quick_accessible_status, "teclado"),
    case("Celia Becerra", 5, "Diseño inclusivo de formularios", (390, 844), "Escribe una temperatura inválida e intenta corregirla desde el resumen de errores.", "Resumen de error y retorno al control", "planificador", advanced_field_error, "teclado"),
    case("Héctor Quiroz", 17, "UX de software de precisión", (1440, 900), "Cambia de grados Celsius a Fahrenheit después de ingresar una cifra manual.", "Invariante física al cambiar unidades", "planificador", advanced_manual_units, "ratón"),
    case("Bárbara Sierra", 10, "Diseño de estado y edición", (412, 850), "Introduce una tasa manual, colapsa ese panel y sólo corrige la temperatura.", "Cambios incidentales en controles ocultos", "planificador", advanced_rate_reset),
    case("Martina Mena", 7, "UX de edición estructurada", (800, 1000), "Marca temporalmente una etapa como pausa y cambia de parecer.", "Reversibilidad de una edición destructiva", "planificador", advanced_stage_pause, "mixto"),
    case("Ramiro Zepeda", 10, "Diseño de flujos de verificación", (1366, 820), "Genera la guía, detecta que anotó mal las horas y la vuelve a producir.", "Evitar resultados obsoletos", "planificador", advanced_edit_invalidates, "ratón"),
    case("Ana Rebollo", 12, "Sistemas transaccionales", (390, 844), "Modifica una copia y decide no sobrescribir el plan original.", "Confirmación eficaz y cancelar seguro", "planificador", advanced_replace_cancel, "teclado"),
    case("Óscar Ceballos", 4, "Diseño de documentos digitales", (1280, 900), "Necesita imprimir la guía sin crear un guardado; luego vuelve al editor.", "Salida impresa y retorno al control", "planificador", advanced_print_unsaved, "teclado"),
    case("Rita Álvarez", 6, "Diseño de estados de recuperación", (375, 812), "Elimina un plan de prueba y lo restaura durante la misma visita.", "Recuperación tras borrar", "planificador", advanced_delete_undo),
]
