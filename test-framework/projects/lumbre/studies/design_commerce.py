"""Twenty-five fictional UX/UI specialists: storefront, discovery and print.

The browser runs the actions. Recommendations express the invented profile's
perspective; they are not interviews. External storefront links are read only.
"""

import re
from urllib.parse import urlsplit

from playwright.async_api import expect

from .first_visit_food import review_group_recipe


TIMEOUT = 4000
PRODUCTS = tuple(f"LMB-F-{n:03}" for n in range(1, 5))


async def text(node):
    return " ".join((await node.inner_text(timeout=TIMEOUT)).split())


async def product(v, sku):
    card = v.page.locator("#tienda").get_by_test_id("product-card").filter(has=v.page.get_by_text(sku, exact=True))
    title = await text(card.get_by_role("heading", level=2))
    trigger = card.get_by_role("button", name=f"Ver ficha de {title}", exact=True)
    sheet = v.page.get_by_role("dialog", name=title, exact=True)
    return card, trigger, sheet


async def open_product(v, sku):
    card, trigger, sheet = await product(v, sku)
    await v.step(f"Abrir la ficha de {sku}", trigger.click(timeout=TIMEOUT))
    await expect(sheet).to_be_visible(timeout=TIMEOUT)
    return card, trigger, sheet


def search(v):
    return v.page.locator("#recetas").get_by_role("textbox", name="Buscar recetas", exact=True)


async def query(v, value):
    await v.step(f"Escribir «{value}» en el buscador", search(v).fill(value, timeout=TIMEOUT))


async def recipe(v, title):
    cards = v.page.locator("#recetas").get_by_test_id("recipe-card")
    await v.step(f"Abrir la ficha de {title}", cards.get_by_role("button", name=f"Ver receta {title}", exact=True).click(timeout=TIMEOUT))
    sheet = v.page.get_by_role("dialog", name=title, exact=True)
    await expect(sheet).to_be_visible(timeout=TIMEOUT)
    return sheet


async def catalog_scan(v):
    await v.go("tienda")
    cards = v.page.locator("#tienda").get_by_test_id("product-card")
    await v.step("Recorrer visualmente las cuatro tarjetas hasta la última", cards.last.scroll_into_view_if_needed(timeout=TIMEOUT))
    packages = [" ".join(s.split()) for s in await cards.locator(".product-purchase strong").all_text_contents()]
    uses = await cards.locator(".product-use:visible").all_inner_texts()
    v.observe("Presentaciones en tarjeta", f"{len(packages)} tarjetas: " + " | ".join(packages))
    v.observe("Usos visibles en tarjeta", " | ".join(uses))
    if packages and len(set(packages)) == 1 and len({use.strip() for use in uses if use.strip()}) < len(packages):
        v.friction("tienda-mismo-precio-diferenciacion", "Todas las tarjetas repiten precio y presentación. Los nombres sugieren la proteína; no hay texto corto en las tarjetas para escoger por técnica o característica de sabor.")
    _, _, sheet = await open_product(v, PRODUCTS[1])
    v.observe("Detalle para escoger", await text(sheet.get_by_role("region", name="Recetas con este sazonador")))
    v.recommend("Conservar nombre y precio comparables.", "En cada tarjeta ofrecer una línea de uso o etiqueta visible; diseñar un comparador sólo si aumentan las opciones.")


async def fold_cta(v):
    await v.go("tienda")
    card, opener, _ = await product(v, PRODUCTS[0])
    await v.step("Volver al inicio con Inicio para medir antes de deslizar", v.page.keyboard.press("Home"))
    buy = card.get_by_role("link", name=re.compile(r"^Comprar"))
    label = opener.locator(".product-visual-label")
    sizes = await buy.evaluate("e => ({top: Math.round(e.getBoundingClientRect().top), bottom: Math.round(e.getBoundingClientRect().bottom), viewport: innerHeight})")
    v.observe("Botón de compra a 320 px", f"Inicio a {sizes['top']} px; termina a {sizes['bottom']} px; alto visible {sizes['viewport']} px.")
    v.observe("Control de ficha antes de comprar", await text(label))
    if sizes["top"] >= sizes["viewport"]:
        v.friction("tienda-compra-debajo-del-pliegue", "La primera compra completa queda fuera del alto inicial del caso a 320 px; la persona debe deslizar.")
    v.recommend("No forzar ventanas de promoción en la primera pantalla.", "Conservar los dos controles; asegurar que el inicio del primer botón de compra se vea en teléfonos compactos.")


async def handoff_language(v):
    await v.go("tienda")
    card, trigger, _ = await product(v, PRODUCTS[3])
    card_buy = card.get_by_role("link", name=re.compile(r"^Comprar"))
    target = await card_buy.get_attribute("href", timeout=TIMEOUT)
    desc = await card_buy.get_attribute("aria-describedby", timeout=TIMEOUT)
    note = await text(v.page.locator(f"[id='{desc}']")) if desc else "sin descripción asociada"
    v.observe("Información accesible en tarjeta", f"{await text(card_buy)} · {note}")
    _, _, sheet = await open_product(v, PRODUCTS[3])
    product_buy = sheet.get_by_role("link", name=re.compile(r"^Comprar"))
    local_target = await product_buy.get_attribute("href", timeout=TIMEOUT)
    v.observe("Destino de ambas llamadas", f"Mismo enlace: {target == local_target}. Host: {urlsplit(local_target).hostname}. No se abrió el enlace.")
    v.observe("Nota junto a compra en ficha", await text(sheet.locator(".product-store-action small")))
    adjacent_platform = card.locator(".product-purchase-meta").get_by_text("Tiendanube", exact=True)
    v.observe("Nombre visible junto a Comprar", await adjacent_platform.is_visible())
    if "tiendanube" not in (await text(card_buy)).casefold() and not await adjacent_platform.is_visible():
        v.friction("tienda-nombre-plataforma-lejano", "Ya se distingue el enlace externo por el icono. En la tarjeta, «Tiendanube» está en el aviso general, pero no junto al botón ni en su rótulo.")
    v.recommend("Conservar la compra real como enlace, no simular un checkout.", "Ensayar «Comprar en Tiendanube» en tarjeta para anticipar el salto sin depender de la flecha.")


async def store_keyboard(v):
    await v.go("tienda")
    _, opener, sheet = await product(v, PRODUCTS[2])
    await v.step("Colocar el foco de partida sobre Ver ficha de cerdo", opener.focus(timeout=TIMEOUT))
    await v.step("Pulsar Intro para abrir", v.page.keyboard.press("Enter"))
    await expect(sheet).to_be_visible(timeout=TIMEOUT)
    initial = await v.page.evaluate("document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.trim()")
    await v.step("Probar Escape para salir de la ficha", v.page.keyboard.press("Escape"))
    await expect(sheet).to_have_count(0, timeout=TIMEOUT)
    returned = await opener.evaluate("e => e === document.activeElement")
    v.observe("Foco nativo y retorno", f"Al abrir: {initial}. Al cerrar: la tarjeta recuperó el foco = {returned}.")
    if not returned:
        v.friction("tienda-retorno-foco-teclado", "La tecla Escape no devuelve el foco al punto de partida del perfil.")
    v.recommend("Mantener Escape y la gestión de foco; no sustituir el diálogo por un div sin estas garantías.", "Añadir una prueba que compruebe el retorno con tarjeta parcialmente desplazada.")


async def share_product(v):
    await v.go("tienda")
    _, _, sheet = await open_product(v, PRODUCTS[0])
    url = v.page.url
    v.observe("URL mientras estaba abierta la ficha", f"{urlsplit(url).path}?{urlsplit(url).query}#{urlsplit(url).fragment}")
    await v.step("Recargar esa misma dirección local para simular abrirla de nuevo", v.page.reload(wait_until="domcontentloaded", timeout=TIMEOUT))
    await expect(v.page.locator('[data-app-ready="true"]')).to_be_visible(timeout=TIMEOUT)
    try:
        await expect(sheet).to_be_visible(timeout=TIMEOUT)
        still_open = True
    except AssertionError:
        still_open = False
    v.observe("Qué llegó al recargar", "La misma ficha" if still_open else "La página, sin abrir el producto de nuevo")
    if not still_open:
        v.friction("tienda-ficha-sin-enlace-directo", "Una ficha abierta no deja un identificador de producto reutilizable. Al recargar la dirección se pierde la ficha, aunque la tienda siga siendo accesible.")
    v.recommend("Si se ofrece compartir, compartir sólo la dirección vinculada y no stock o cesta.", "Probar una URL local estable por sazonador como origen para campañas o para enviar un producto.")


async def round_trip(v):
    await v.go("tienda")
    _, _, sheet = await open_product(v, PRODUCTS[2])
    choices = sheet.get_by_role("region", name="Recetas con este sazonador").get_by_role("button")
    await v.step("Saltar al último platillo recomendado en la ficha de cerdo", choices.last.click(timeout=TIMEOUT))
    dish = v.page.get_by_role("dialog").filter(has=v.page.get_by_role("button", name="Cerrar ficha de receta", exact=True))
    await expect(dish).to_be_visible(timeout=TIMEOUT)
    v.observe("Receta elegida desde producto", await text(dish.get_by_role("heading", level=2)))
    await v.step("Regresar mediante el botón nombrado del sazonador", dish.get_by_role("button", name=re.compile(r"Volver al sazonador")).click(timeout=TIMEOUT))
    await expect(sheet).to_be_visible(timeout=TIMEOUT)
    v.observe("Regreso con contexto", f"Ficha de cerdo visible: sí; último platillo enfocado: {await choices.last.evaluate('e => e === document.activeElement')}.")
    v.recommend("Conservar «Volver al sazonador» y restaurar el punto de lectura.", "Si se presenta otro enlace dentro de esta cadena, mantener una vuelta explícita y no sustituir la ficha original silenciosamente.")


async def radar_alternative(v):
    await v.go("tienda")
    _, _, sheet = await open_product(v, PRODUCTS[1])
    section = sheet.get_by_role("region", name="¿Qué sabores esperar?", exact=True)
    await v.step("Desplazarse del encabezado comercial al perfil sensorial", section.scroll_into_view_if_needed(timeout=TIMEOUT))
    for group, label in (("Sabores", "sabor"), ("Picor y aromas", "picor y aromas")):
        rows = section.get_by_role("list", name=f"Aportes de {label} estimados", exact=True).get_by_role("listitem")
        await expect(rows).to_have_count(5)
        names = await rows.evaluate_all("es => es.map(e => [...e.children].map(n => n.textContent.trim()).join(': '))")
        v.observe(f"Alternativa de texto · {group}", " | ".join(names))
        chart = section.locator(f'svg[data-group="{group}"]')
        await expect(chart).to_have_attribute("aria-hidden", "true")
        v.observe(f"Gráfica fuera del árbol accesible · {group}", await chart.get_attribute("aria-hidden"))
    note = await text(section.locator("small"))
    v.observe("Límite declarado", note)
    v.recommend("Mantener las dos alternativas de texto y la escala cualitativa.", "La descripción del aporte potencial debe seguir junto a las gráficas para distinguirlo de una medición de la fórmula.")


async def dose_unknown(v):
    await v.go("tienda")
    _, _, sheet = await open_product(v, PRODUCTS[1])
    use = sheet.get_by_role("heading", name="Al llevarlo al fuego", exact=True).locator("..")
    await v.step("Bajar hasta el modo de uso del frasco", use.scroll_into_view_if_needed(timeout=TIMEOUT))
    use_text = await text(use)
    package = await text(sheet.locator(".product-sheet-intro .section-index"))
    v.observe("Presentación y modo de uso", f"{package}. {use_text}")
    if not re.search(r"\d+\s*(g|cda|cdta|cucharada)", use_text, re.IGNORECASE):
        v.friction("tienda-ficha-sin-medida-de-uso", "El modo de uso enseña la técnica, pero no contiene una medida para estimar cuántas tandas permite preparar el frasco.")
    v.recommend("Mantener instrucciones cualitativas mientras no exista una dosis propia validada.", "Estudiar una referencia de rendimiento o aplicación comprobada; no derivar una dosis de la etiqueta de 150 g.")


async def arrow_meanings(v):
    await v.go("tienda")
    card, button, sheet = await product(v, PRODUCTS[0])
    link = card.get_by_role("link", name=re.compile(r"^Comprar"))
    internal = await text(button.locator(".product-visual-label"))
    external = await text(link)
    await v.step("Abrir el control interno para verificar si cambia de sitio", button.click(timeout=TIMEOUT))
    await expect(sheet).to_be_visible(timeout=TIMEOUT)
    v.observe("Símbolos y destinos", f"«{internal}» abre un diálogo en {urlsplit(v.page.url).hostname}; «{external}» apunta a {urlsplit(await link.get_attribute('href')).hostname}.")
    if "↗" in internal and "↗" in external:
        v.friction("tienda-flecha-interna-y-externa-igual", "La flecha diagonal ↗ marca tanto la ficha modal como la salida a otra tienda. El texto diferencia las acciones; el icono por sí solo, no.")
    v.recommend("Mantener el texto visible y los nombres accesibles distintos.", "Usar la flecha horizontal para entrar a la ficha y reservar ↗ a destinos externos.")


async def browser_back(v):
    await v.go("recetas")
    await v.go("tienda")
    _, _, sheet = await open_product(v, PRODUCTS[0])
    await v.step("Usar Atrás del navegador, sin tocar el cierre del diálogo", v.page.go_back(wait_until="domcontentloaded", timeout=TIMEOUT))
    active = await sheet.count() > 0 and await sheet.is_visible()
    frag = urlsplit(v.page.url).fragment or "inicio"
    v.observe("Estado del historial y del diálogo", f"Sección en URL: {frag}; ficha de producto aún visible: {active}.")
    if active and frag != "tienda":
        v.friction("historial-y-ficha-fuera-de-sincronia", f"Atrás cambió la URL a {frag} pero quedó abierta la ficha de producto. La sección e interfaz visible no corresponden.")
        await v.capture("historial-con-ficha-abierta")
    v.recommend("La X y Escape siguen siendo cierres válidos.", "Alinear Atrás con el diálogo o cerrar cualquier ficha al cambiar de sección mediante historial; probar regreso al foco.")


async def alias_search(v):
    await v.go("recetas")
    await query(v, "PECHUGAS de POLLÓ")
    cards = v.page.locator("#recetas").get_by_test_id("recipe-card")
    results = await cards.get_by_role("heading", level=3).all_text_contents()
    v.observe("Resultado para plural, mayúsculas y acento", " | ".join(results) or "ninguno")
    if "Pechuga de pollo" in results:
        await recipe(v, "Pechuga de pollo")
    else:
        v.friction("busqueda-no-resuelve-alias-combinado", "La búsqueda no dio la receta que esperaba el perfil pese al nombre cercano.")
    v.recommend("Conservar tolerancia a ortografía y a alias conocidos.", "Mostrar los términos que se interpretaron si se incorpora un buscador de alimentos más amplio; aquí basta el título normalizado.")


async def typo_search(v):
    await v.go("recetas")
    await query(v, "Briskte")
    empty = v.page.get_by_test_id("recipe-search-empty")
    msg = await text(empty) if await empty.count() else "sin estado vacío"
    v.observe("Respuesta al error de dedo", msg)
    proposal = empty.get_by_role("button", name="Ver receta Brisket", exact=True)
    if await proposal.count():
        await v.step("Aceptar «Brisket» como alternativa del buscador", proposal.click(timeout=TIMEOUT))
        await expect(v.page.get_by_role("dialog", name="Brisket", exact=True)).to_be_visible(timeout=TIMEOUT)
    else:
        v.friction("busqueda-errata-sin-recuperacion", "No se encontró el nombre a pesar de que la consulta solo invierte dos letras del plato.")
    v.recommend("No modificar el término a escondidas.", "Diferenciar «Quisiste decir» cuando la coincidencia es ortográfica de «También puedes probar» cuando es un plato parecido.")


async def protected_gap(v):
    await v.go("recetas")
    await query(v, "tacos al pastor con tofu")
    empty = v.page.get_by_test_id("recipe-search-empty")
    v.observe("Bloqueo de sustitución incompatible", await text(empty))
    v.observe("Tarjetas publicadas mientras se mantiene la consulta", await v.page.locator("#recetas").get_by_test_id("recipe-card").count())
    await v.step("Restaurar catálogo sólo de forma explícita", empty.get_by_role("button", name="Explorar todas las recetas", exact=True).click(timeout=TIMEOUT))
    v.observe("Recuperación al catálogo", await text(v.page.get_by_test_id("recipe-page-status")))
    v.recommend("Conservar el bloqueo: no ofrecer carne como sustituto de tofu.", "Decir que el catálogo no cubre aún ese ingrediente y conservar la consulta al pasar a la vista general, si se añade contexto de recorrido.")


async def filter_conflict(v):
    await v.go("recetas")
    group = v.page.locator("#recetas").get_by_role("group", name="Filtrar recetas")
    pork = group.get_by_role("button", name="Cerdo", exact=True)
    await v.step("Dejar activo Cerdo", pork.click(timeout=TIMEOUT))
    await query(v, "Brisket")
    empty = v.page.get_by_test_id("recipe-search-empty")
    v.observe("Una búsqueda en otra categoría", await text(empty))
    v.observe("Filtro aún activo", await pork.get_attribute("aria-pressed"))
    suggestion = empty.get_by_role("button", name="Ver receta Brisket", exact=True)
    if await suggestion.count():
        await v.step("Abrir la coincidencia sin cambiar de categoría", suggestion.click(timeout=TIMEOUT))
        await expect(v.page.get_by_role("dialog", name="Brisket", exact=True)).to_be_visible(timeout=TIMEOUT)
    v.recommend("Conservar el filtro que la persona escogió.", "En la fila de filtro persistente aclarar «Brisket está en Res» y ofrecer una acción separada para cambiar la categoría.")


async def paginate_and_find(v):
    await v.go("recetas")
    second = v.page.locator("#recetas").get_by_role("button", name="Ir a página 2", exact=True)
    await v.step("Pasar a la segunda página por el selector de páginas", second.click(timeout=TIMEOUT))
    start = await text(v.page.get_by_test_id("recipe-page-status"))
    await query(v, "pavo navideño")
    one = await text(v.page.get_by_test_id("recipe-page-status"))
    await v.step("Limpiar la consulta para retomar la exploración", v.page.locator("#recetas").get_by_role("button", name="Limpiar búsqueda", exact=True).click(timeout=TIMEOUT))
    after = await text(v.page.get_by_test_id("recipe-page-status"))
    v.observe("Antes, durante y después de buscar", f"{start} → {one} → {after}")
    if start != after:
        v.friction("recetario-paginacion-reinicia-al-limpiar", "Al vaciar una búsqueda momentánea se regresa a la primera página en lugar de la posición desde la que se empezó la exploración.")
    v.recommend("Reiniciar a la página 1 mientras haya una búsqueda nueva.", "Evaluar si Limpiar puede restaurar la página anterior para quienes sólo buscaron en paralelo.")


async def recipe_to_fuel_variant(v):
    await v.go("recetas")
    await query(v, "costillar de cerdo")
    sheet = await recipe(v, "Costillar de cerdo")
    v.observe("Método base que vio el perfil", await text(sheet.locator(".recipe-content-note")))
    await v.step("Enviar el costillar a Calcular combustible", sheet.get_by_role("button", name="Calcular combustible", exact=True).click(timeout=TIMEOUT))
    fuel = v.page.get_by_test_id("quick-fire-planner")
    await expect(fuel).to_be_visible(timeout=TIMEOUT)
    fields = await fuel.locator("select").evaluate_all("es => es.map(e => [e.labels?.[0]?.innerText || e.id, [...e.options].map(o => o.textContent.trim())])")
    v.observe("Variantes y equipo disponibles", " | ".join(f"{label}: {', '.join(options[:9])}" for label, options in fields))
    v.recommend("Conservar el costillar elegido y la nota de que el cálculo del asador no aplica al horno.", "Si crecen las variantes, probar una selección de método antes del salto o mostrar al llegar qué variante se está calculando.")


async def compound_menu_search(v):
    await v.go("recetas")
    await query(v, "hamburguesas y camarones")
    empty = v.page.get_by_test_id("recipe-search-empty")
    count = await v.page.locator("#recetas").get_by_test_id("recipe-card").count()
    v.observe("Consulta de dos platos", f"{count} fichas de resultado. " + (await text(empty) if await empty.count() else ""))
    if count == 0:
        separation_hint = "uno a la vez" in await text(empty)
        await query(v, "camarones")
        only = await v.page.locator("#recetas").get_by_test_id("recipe-card").get_by_role("heading", level=3).all_text_contents()
        v.observe("Resultado para un solo plato", " | ".join(only))
        if not separation_hint:
            v.friction("busqueda-no-sugiere-separar-platos", "La consulta de dos platillos se evalúa como una sola receta. La vista no ofrece dividirla; al simplificar a camarones aparece el resultado.")
    v.recommend("No juntar ingredientes incompatibles sólo para devolver algo.", "Probar la indicación «Busca un platillo a la vez» si el texto se parece a una lista para armar menú.")


async def ingredients_to_product(v):
    await v.go("recetas")
    await query(v, "cerdo deshebrado")
    sheet = await recipe(v, "Pulled pork")
    ingredient = sheet.locator(".recipe-blend")
    v.observe("Composición de la llamada desde ingredientes", await text(ingredient))
    await v.step("Consultar el sazonador nombrado en Ingredientes", ingredient.get_by_role("button", name=re.compile(r"^Ver ficha del sazonador")).click(timeout=TIMEOUT))
    product_dialog = v.page.get_by_role("dialog").filter(has=v.page.get_by_role("button", name="Cerrar ficha de producto", exact=True))
    await expect(product_dialog).to_be_visible(timeout=TIMEOUT)
    v.observe("Es el producto recomendado", await text(product_dialog.locator(".product-sheet-intro .section-index")))
    await v.step("Usar Volver a la receta", product_dialog.get_by_role("button", name=re.compile(r"Volver a la receta")).click(timeout=TIMEOUT))
    await expect(sheet).to_be_visible(timeout=TIMEOUT)
    v.observe("Compra no interrumpe la receta", f"El enlace mantiene el foco: {await ingredient.get_by_role('button').evaluate('e => e === document.activeElement')}.")
    v.recommend("Mantener la compra opcional y la vuelta al punto exacto de lectura.", "Al promocionar un rub, mantener separada su identidad del texto al gusto; no convertir la receta en una cesta.")


async def add_on_find(v):
    await v.go("recetas")
    await query(v, "ribeye")
    sheet = await recipe(v, "Ribeye sin hueso")
    headings = await sheet.get_by_role("heading", level=3).all_text_contents()
    side = sheet.get_by_role("heading", name="Acompañamientos habituales", exact=True)
    await v.step("Recorrer la ficha hasta la sección con los acompañamientos", side.scroll_into_view_if_needed(timeout=TIMEOUT))
    v.observe("Orden de contenidos", ", ".join(headings))
    v.observe("Acompañamientos con receta", " · ".join(await side.locator("..").get_by_role("heading", level=4).all_text_contents()))
    if not await sheet.get_by_role("navigation").count():
        v.friction("receta-ficha-larga-sin-indice", f"La ficha tiene {len(headings)} encabezados funcionales y no tiene navegación interna visible para alcanzar acompañamientos o manejo seguro.")
    v.recommend("Conservar encabezados jerárquicos y las notas de inocuidad.", "Evaluar saltos discretos a Ingredientes, Pasos y Acompañamientos cuando hay varios apartados; no volver a llenar la cabecera de CTA.")


async def card_timing(v):
    await v.go("recetas")
    await query(v, "pavo")
    card = v.page.get_by_test_id("recipe-card").filter(has=v.page.get_by_role("heading", name="Pavo entero asado", exact=True))
    timing = await text(card.locator(".recipe-meta"))
    sheet = await recipe(v, "Pavo entero asado")
    full = await text(sheet.locator(".recipe-sheet-meta"))
    v.observe("Estimación antes y después de escoger", f"Tarjeta: {timing}. Ficha: {full}.")
    v.recommend("Conservar «de cocción» al lado del intervalo de tarjeta.", "Si se añade un total, que sea planificable y distinga preparación, cocción y reposo; no mezclar duración activa con espera.")


async def print_view(v, reveal=True):
    await v.step("Emular la vista de impresión del navegador" if reveal else "Regresar a medios de pantalla", v.page.emulate_media(media="print" if reveal else "screen"))


async def print_product(v):
    await v.go("tienda")
    _, _, sheet = await open_product(v, PRODUCTS[3])
    print_button = sheet.get_by_role("button", name="Imprimir ficha", exact=True)
    await expect(print_button).to_be_visible(timeout=TIMEOUT)
    await print_view(v)
    v.observe("Identificación dentro de la impresión", await text(sheet.locator(".product-sheet-intro .section-index")))
    visible_panel = sheet.locator(".product-sheet-intro .product-store-action")
    v.observe("Salida a tienda en papel", f"Enlace visible: {await visible_panel.is_visible()}. Botón Imprimir visible: {await print_button.is_visible()}.")
    v.observe("Contenido conservado", f"Ingredientes: {await sheet.locator('.product-sheet-intro p').filter(has_text=re.compile(r'^Ingredientes:')).is_visible()}. Perfil de sabor: {await sheet.get_by_role('heading', name='¿Qué sabores esperar?').is_visible()}.")
    await print_view(v, False)
    v.recommend("Ocultar botones de pantalla en el documento impreso.", "Si se comparte en papel fuera del portal, indicar fuente/SKU cerca del precio y mantener el texto de ingredientes.")


async def print_recipe_safety(v):
    await v.go("recetas")
    await query(v, "pollo entero")
    sheet = await recipe(v, "Pollo entero asado")
    await print_view(v)
    nodes = sheet.get_by_role("heading", level=3)
    labels = await nodes.all_text_contents()
    safety = sheet.get_by_role("heading", name="Manejo seguro", exact=True)
    v.observe("Seguridad y método impresos", f"Manejo seguro visible: {await safety.is_visible()}; preparación: {await sheet.get_by_role('heading', name='Preparación paso a paso', exact=True).is_visible()}.")
    v.observe("Orden en el documento", " | ".join(labels))
    v.observe("Datos detrás de la ficha", f"Lista de fuentes visible: {await sheet.get_by_role('heading', name='Notas y fuentes', exact=True).is_visible()}.")
    await print_view(v, False)
    v.recommend("No recortar manejo seguro ni fuentes para ahorrar papel.", "Considerar repetir la indicación clave de seguridad junto al primer paso de preparación sin desplazar las referencias.")


async def print_group_plan(v):
    await v.go("recetas")
    await query(v, "hamburguesas")
    dialog = await recipe(v, "Hamburguesas")
    await v.step("Enviar Hamburguesas al calculador de carne", dialog.get_by_role("button", name="Calcular carne para esta receta", exact=True).click(timeout=TIMEOUT))
    meat = v.page.locator("#carne")
    await v.step("Capturar ocho comensales", meat.get_by_label("Personas", exact=True).fill("8", timeout=TIMEOUT))
    purchase = await text(meat.locator(".meat-amount strong"))
    v.observe("Compra para ocho personas", purchase)
    await v.step("Reabrir la receta desde el cálculo de compra", meat.get_by_role("button", name="Ver receta", exact=True).click(timeout=TIMEOUT))
    await expect(dialog).to_be_visible(timeout=TIMEOUT)
    personal = dialog.get_by_role("region", name="Herramientas para esta receta", exact=True)
    v.observe("Planeación personalizada en pantalla", await text(personal))
    labeled = await dialog.get_by_role("button", name="Imprimir mi receta", exact=True).is_visible()
    await print_view(v)
    discrepancies = await review_group_recipe(v, dialog, 8, purchase, burgers=True, printing=True)
    if not labeled:
        discrepancies.append("no aparece «Imprimir mi receta» antes de imprimir")
    if discrepancies:
        v.friction("impresion-no-lleva-calculo-del-grupo", "Hamburguesas para ocho: " + "; ".join(discrepancies) + ".")
        await v.capture("impresion-sin-calculo-personalizado")
    await print_view(v, False)
    v.recommend("Quiero llevar a la cocina las cantidades que vi al comprar.", "Mantener el grupo, el peso y el pan en la ficha impresa, con los tiempos de cocción como referencia por tanda.")


async def print_keyboard(v):
    await v.go("recetas")
    await query(v, "pavo navideño")
    sheet = await recipe(v, "Pavo entero asado")
    button = sheet.get_by_role("button", name="Imprimir ficha", exact=True)
    await v.page.evaluate("() => { window.__uxPrintCalls = 0; window.print = () => { window.__uxPrintCalls++; }; }")
    await v.step("Iniciar el recorrido desde Cerrar ficha de receta", sheet.get_by_role("button", name="Cerrar ficha de receta").focus(timeout=TIMEOUT))
    await v.step("Retroceder un control con Mayús+Tab", v.page.keyboard.press("Shift+Tab"))
    style = await button.evaluate("e => ({outline: getComputedStyle(e).outlineStyle, focus: e.matches(':focus-visible')})")
    await v.step("Activarlo con Intro, interceptando sólo la llamada local", v.page.keyboard.press("Enter"))
    count = await v.page.evaluate("window.__uxPrintCalls")
    v.observe("Acción accesible por teclado", f"Foco visible={style['focus']}; estilo de contorno={style['outline']}; llamadas a impresión capturadas={count}.")
    if count != 1 or not style["focus"]:
        v.friction("impresion-activacion-o-foco-teclado", "Al retroceder desde Cerrar no llegó el foco visible a Imprimir o la acción con Intro no hizo una sola llamada.")
    v.recommend("Conservar el botón nativo y mantener su rótulo no sólo rojo.", "Controlar la vuelta de foco después de imprimir/cancelar en una prueba con diálogo nativo si se hace una ronda humana.")


async def print_nested_sheet(v):
    await v.go("tienda")
    _, _, sheet = await open_product(v, PRODUCTS[1])
    related = sheet.get_by_role("region", name="Recetas con este sazonador").get_by_role("button").first
    await v.step("Abrir una receta desde la ficha antes de imprimir", related.click(timeout=TIMEOUT))
    dialog = v.page.get_by_role("dialog").filter(has=v.page.get_by_role("button", name="Cerrar ficha de receta", exact=True))
    await expect(dialog).to_be_visible(timeout=TIMEOUT)
    current = await text(dialog.get_by_role("heading", level=2))
    dialog = v.page.get_by_role("dialog", name=current, exact=True)
    await print_view(v)
    v.observe("Documento realmente activo", f"Receta «{current}» visible: {await dialog.is_visible()}; ficha comercial también visible: {await sheet.is_visible()}.")
    v.observe("Navegación de pantalla en papel", f"Botón regresar visible: {await dialog.get_by_role('button', name=re.compile(r'Volver al sazonador')).is_visible()}.")
    await print_view(v, False)
    v.recommend("Conservar que sólo se imprima la ficha actual, incluso al llegar desde otra.", "Si se desea imprimir ambas, hacerlo mediante una opción explícita y no añadiendo una segunda ficha por sorpresa.")


def case(name, years, specialty, viewport, scenario, focus, run, section, mode="exploración"):
    return dict(name=name, years=years, specialty=specialty, viewport=viewport, scenario=scenario,
                focus=focus, run=run, section=section, mode=mode)


CASES = [
    case("Amalia Vela", 11, "Arquitectura de catálogo", (1440, 900), "Compara catálogo de cuatro rubs sin conocer Lumbre", "Diferenciación antes de abrir fichas", catalog_scan, "tienda"),
    case("Óscar Villaseñor", 4, "Conversión móvil", (320, 568), "Llega con poco tiempo y busca comprar sin desplazarse", "Visibilidad real arriba del pliegue", fold_cta, "tienda"),
    case("Miranda Quiroz", 9, "UX de comercio y confianza", (390, 844), "Contrasta entrega y destino en tarjeta y ficha", "Microcopy del traspaso de dominio", handoff_language, "tienda"),
    case("Hugo Orozco", 14, "Accesibilidad de interacción", (1280, 720), "Abre una ficha con teclado y sale mediante Escape", "Foco y retorno", store_keyboard, "tienda", "teclado"),
    case("Renata Baeza", 7, "Diseño de adquisición", (414, 896), "Prueba si puede pasarle a otra persona la ficha ya abierta", "Reentrada mediante la URL local", share_product, "tienda"),
    case("Santiago Olvera", 12, "UX omnicanal", (360, 780), "Desde un sazonador explora el último platillo recomendado y vuelve", "Conservación del contexto y punto de partida", round_trip, "tienda"),
    case("Ariadna Serrato", 18, "UX de visualización de datos", (768, 1024), "Lee el perfil sensorial sin depender del radar", "Alternativa textual a la codificación visual", radar_alternative, "tienda"),
    case("Fabián Ayala", 6, "Diseño de servicio minorista", (1024, 768), "Busca cuántas tandas podría preparar con un frasco", "Límite entre guía cualitativa y dato medible", dose_unknown, "tienda"),
    case("Lina Cárdenas", 3, "Diseño de iconografía", (360, 720), "Distingue abrir una ficha de salir a una tienda externa", "Gramática consistente de flechas", arrow_meanings, "tienda"),
    case("Cecilia Montiel", 13, "Diseño de navegación e historial", (1366, 768), "Cambia de Recetas a Tienda, abre una ficha y usa Atrás", "Coherencia de historial y estado modal", browser_back, "tienda", "historial"),
    case("Noé Zamora", 8, "Arquitectura de búsqueda", (390, 844), "Teclea el nombre en plural y con mayúsculas", "Tolerancia ortográfica que no amplía restricciones", alias_search, "recetas"),
    case("Patricia Ruelas", 5, "Diseño de recuperación de errores", (320, 640), "Transpone dos letras al escribir el nombre del brisket", "Diferenciar corrección ortográfica de alternativa", typo_search, "recetas"),
    case("Alonso Bravo", 15, "Microcopy para estados vacíos", (414, 896), "Insiste en un platillo con tofu, luego decide explorar", "Restricciones conservadas y recuperación explícita", protected_gap, "recetas"),
    case("Susana Vera", 9, "UX para filtros exploratorios", (768, 1024), "Filtra Cerdo pero busca un platillo de Res", "Cruce entre filtro activo y coincidencia fuera de categoría", filter_conflict, "recetas"),
    case("Elena Aguirre", 6, "UX de listados y paginación", (390, 844), "Explora página 2, busca pavo y retoma el listado", "Restauración de posición al limpiar", paginate_and_find, "recetas"),
    case("Rafael Escamilla", 17, "UX técnica de formularios", (1280, 720), "Elige costillar y salta a su calculador", "Correspondencia de métodos entre receta y planeador", recipe_to_fuel_variant, "recetas"),
    case("Jimena Andrade", 4, "UX de búsqueda de lenguaje natural", (360, 800), "Busca un menú combinado de dos platos y simplifica la consulta", "Detección de listas en una consulta", compound_menu_search, "recetas"),
    case("Beatriz Guerrero", 10, "UX de catálogo y contenido", (412, 915), "Abre el sazonador desde los ingredientes de Pulled pork y regresa", "Continuidad editorial sin forzar compra", ingredients_to_product, "recetas"),
    case("Emilio Gaitán", 15, "Diseño editorial para web móvil", (320, 640), "Quiere encontrar guarniciones dentro de una ficha extensa", "Escaneo de encabezados y saltos internos", add_on_find, "recetas"),
    case("Diego Solano", 10, "UX de planificación temporal", (1280, 800), "Calcula si puede preparar el pavo según lo leído en tarjeta y ficha", "Diferencia entre tiempo de cocción y preparación total", card_timing, "recetas"),
    case("Sara Nava", 8, "Diseño editorial de impresión", (1440, 900), "Emula la impresión de una ficha comercial compartida", "Identidad conservada sin botones de compra", print_product, "tienda", "impresión"),
    case("Luis Iturbe", 19, "Diseño de documentación de proceso", (1366, 768), "Examina si imprimir una receta elimina la seguridad", "Presencia y orden de controles editoriales", print_recipe_safety, "recetas", "impresión"),
    case("Lorena Vallejo", 12, "Diseño de formularios y documentos", (1024, 768), "Planea ocho hamburguesas y comprueba qué dice la impresión", "Compra, personas y panes en la ficha impresa", print_group_plan, "recetas", "impresión"),
    case("Tomás Esparza", 7, "Accesibilidad en flujos de salida", (1280, 800), "Solicita impresión sin ratón; la llamada se intercepta localmente", "Activación por teclado y foco", print_keyboard, "recetas", "teclado e impresión"),
    case("Nadia Murillo", 11, "Diseño de continuidad documental", (768, 1024), "Abre una receta desde producto y verifica que sólo se imprima la actual", "Aislamiento de ficha y jerarquía de impresión", print_nested_sheet, "tienda", "impresión"),
]
