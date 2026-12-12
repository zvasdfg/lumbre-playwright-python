"""Tienda y descubrimiento: tareas del panel sintético de 500 visitas."""

import re
from urllib.parse import parse_qs, urlsplit

from playwright.async_api import TimeoutError, expect

from .design_commerce import PRODUCTS, open_product, product, text


TOOLS = (("Recetario", "recetas"), ("Calculador de carne", "carne"),
         ("Calculador de combustible", "planificador"), ("Blend Creator", "laboratorio"))


def variant(v):
    return v.profile["variant"]


def sku(v):
    return PRODUCTS[variant(v) % len(PRODUCTS)]


def mode(v):
    return v.profile["persona_mode"]


def close_btn(sheet):
    return sheet.get_by_role("button", name="Cerrar ficha de producto", exact=True)


async def go_shop(v):
    if urlsplit(v.page.url).fragment in {"", "inicio", "tienda"}:
        await expect(v.page.locator("#tienda")).to_be_visible()
        v.observe("Punto de partida", "La portada ya abre en Tienda; no hace falta repetir la navegación.")
    else:
        await activate_section(v, "Tienda", "tienda")


async def activate_section(v, label, destination, nav=None, *, keyboard=False):
    p = v.page
    if urlsplit(p.url).fragment == destination:
        return
    if nav is None:
        if v.profile["width"] <= 850:
            drawer = p.locator(".mobile-nav")
            summary = drawer.locator(":scope > summary")
            if await drawer.get_attribute("open") is None:
                await v.step("Abrir el menú general", summary.press("Enter") if keyboard else summary.click())
            nav = drawer.get_by_role("navigation")
        else:
            nav = p.get_by_role("navigation", name="Navegación principal", exact=True)
    link = nav.get_by_role("link", name=label, exact=True)
    touch = v.profile["width"] <= 520 and await p.evaluate("navigator.maxTouchPoints > 0")
    await v.step(f"Activar «{label}» con {'teclado' if keyboard else 'toque' if touch else 'puntero'}",
                 link.press("Enter") if keyboard else link.tap() if touch else link.click())
    try:
        await p.wait_for_url(f"**/#{destination}", wait_until="commit", timeout=1500)
    except TimeoutError:
        v.friction("navegacion-enlace-no-activa-al-primer-intento", f"Activar «{label}» no cambió la URL al destino. La navegación alternativa del pie permitió continuar.")
        await v.step(f"Recuperar el recorrido con el enlace a «{label}» del pie", p.locator(f'footer nav a[href="#{destination}"]').press("Enter"))
        await p.wait_for_url(f"**/#{destination}", wait_until="commit")


async def buy_intent(v):
    await go_shop(v)
    code = sku(v)
    card, _, _ = await product(v, code)
    await v.step(f"Encontrar la tarjeta de {code} que coincide con el uso buscado", card.scroll_into_view_if_needed())
    purchase = card.get_by_role("link", name=re.compile("^Comprar"))
    listed = await text(card.locator(".product-purchase-meta"))
    href = await v.step("Comprobar el destino del enlace externo sin abrirlo", purchase.get_attribute("href"))
    v.observe("Elección desde la tarjeta", f"{code} · {await text(card.locator('.product-use'))} · {listed}")
    if not href or urlsplit(href).hostname != "lumbre16.mitiendanube.com":
        v.friction("compra-destino-no-identificado", "El enlace Comprar no apunta al escaparate externo esperado.")
    if mode(v) == "rapido":
        v.observe("Qué se confirma fuera del portal", await text(v.page.locator("#store-availability")))
        return
    _, _, sheet = await open_product(v, code)
    match = href == await sheet.get_by_role("link", name=re.compile("^Comprar")).get_attribute("href")
    v.observe("Compra desde la ficha", f"Mismo destino que en tarjeta: {match}. {await text(sheet.locator('.product-store-action small'))}")
    if not match:
        v.friction("compra-destinos-diferentes", "Comprar en tarjeta y Comprar en ficha no llevan al mismo destino.")
    if mode(v) in {"precavido", "sistematico"}:
        cooking = sheet.get_by_role("heading", name="Al llevarlo al fuego", exact=True).locator("..")
        await v.step("Comprobar si un frasco alcanza antes de decidir compra", cooking.scroll_into_view_if_needed())
        caveat = await text(cooking)
        v.observe("Modo de uso y rendimiento", caveat)
        if "todavía no está medido" in caveat:
            v.friction("tienda-falta-rendimiento-validado", "El portal aclara que el peso del frasco no es una dosis. No hay rendimiento validado para calcular cuántas tandas cubriría.")


async def browse_compare(v):
    await go_shop(v)
    starting = variant(v) % 4
    compare = (starting, (starting + (1 + variant(v) // 4 % 3)) % 4)
    impressions = []
    for i in compare:
        code = PRODUCTS[i]
        card, _, sheet = await open_product(v, code)
        chart = sheet.get_by_role("region", name="¿Qué sabores esperar?", exact=True)
        pairing = sheet.get_by_role("heading", name="¿Con qué combinarlo?", exact=True)
        await v.step("Leer usos de esta mezcla" if mode(v) == "explorador" else "Comparar el perfil de sabor de esta mezcla", (pairing if mode(v) == "explorador" else chart).scroll_into_view_if_needed())
        use_text = await text(card.locator(".product-use"))
        flavors = await chart.get_by_role("listitem").all_inner_texts()
        expected = await text(chart.locator("p").first)
        impressions.append((code, use_text, expected, " / ".join(" ".join(f.split()) for f in flavors)))
        await v.step("Cerrar la ficha para volver al catálogo antes de comparar", close_btn(sheet).click())
        await expect(sheet).not_to_be_visible()
    for code, use, expected, flavors in impressions:
        v.observe(f"Diferencias de {code}", f"Tarjeta: {use}. Ficha: {expected} · {flavors}")
    if any(not use or not expected or not flavors for _, use, expected, flavors in impressions):
        v.friction("tienda-mezclas-dificiles-de-distinguir", "Al menos una ficha comparada no tiene un uso o una explicación cualitativa de sabor legible.")


async def paired_recipe(v):
    await go_shop(v)
    code = sku(v)
    _, _, sheet = await open_product(v, code)
    choices = sheet.get_by_role("region", name="Recetas con este sazonador").get_by_role("button")
    count = await choices.count()
    if not count:
        v.friction("tienda-sin-recetas-relacionadas", f"No hay recetas locales relacionadas con {code}.")
        return
    choice = choices.nth((variant(v) // 4) % count) if mode(v) != "rapido" else choices.first
    label = await text(choice)
    await v.step(f"Elegir la receta sugerida «{label.removesuffix(' →')}»", choice.click())
    dish = v.page.get_by_role("dialog").filter(has=v.page.get_by_role("button", name="Cerrar ficha de receta", exact=True))
    await expect(dish).to_be_visible()
    ingredient = dish.locator(".recipe-blend")
    mismatch = not await ingredient.get_by_text(code, exact=True).count()
    v.observe("Continuidad producto → receta", f"{code} → {await text(dish.get_by_role('heading', level=2))}. Ingrediente vinculado: {not mismatch}.")
    if mismatch:
        v.friction("receta-recomendada-no-cita-sazonador", "La receta recomendada no incluye el sazonador de partida en la formulación pública.")
    if mode(v) in {"comparador", "precavido", "sistematico"}:
        await v.step("Volver a la ficha de origen sin perder el producto", dish.get_by_role("button", name="Volver al sazonador", exact=True).click())
        await expect(sheet).to_be_visible()
        focused = await choice.evaluate("e => e === document.activeElement")
        v.observe("Regreso con contexto", f"Mismo sazonador visible; receta de origen enfocada: {focused}.")
        if not focused:
            v.friction("receta-no-devuelve-foco-al-producto", "La ficha reabierta no devuelve el foco a la receta seleccionada.")


async def share_sku(v):
    await go_shop(v)
    code = sku(v)
    _, _, sheet = await open_product(v, code)
    entry = v.page.url
    if mode(v) in {"precavido", "sistematico", "explorador"}:
        await v.page.evaluate("() => Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText: () => Promise.reject(new Error('Sin permiso de portapapeles'))}})")
        await v.step("Intentar copiar el vínculo con el permiso de portapapeles bloqueado", sheet.get_by_role("button", name="Copiar enlace a esta ficha", exact=True).click())
        fallback = sheet.get_by_role("textbox", name="Enlace de la ficha", exact=True)
        await expect(fallback).to_be_visible()
        entry = await fallback.input_value()
        v.observe("Recuperación sin portapapeles", f"Campo enfocado y listo para copiar: {await fallback.evaluate('e => e === document.activeElement && e.selectionEnd === e.value.length')}.")
    await v.step("Reabrir la dirección compartida de la ficha", v.page.goto(entry, wait_until="domcontentloaded"))
    try:
        await expect(sheet).to_be_visible(timeout=5000)
        reopened = True
    except AssertionError:
        reopened = False
    parts = urlsplit(entry)
    v.observe("Dirección de soporte de la ficha", f"{parts.path}?{parts.query}#{parts.fragment}; mismo producto disponible: {reopened}.")
    if parse_qs(parts.query).get("sazonador") != [code] or not reopened:
        v.friction("tienda-compartir-no-conserva-sku", "El vínculo no abre la ficha individual que se quería compartir.")


async def print_product(v):
    await go_shop(v)
    code = sku(v)
    _, _, sheet = await open_product(v, code)
    if mode(v) == "sistematico":
        await v.page.evaluate("() => { window.__panelPrint = 0; window.print = () => window.__panelPrint++; }")
        await v.step("Activar Imprimir ficha, sin abrir el diálogo del sistema", sheet.get_by_role("button", name="Imprimir ficha", exact=True).press("Enter"))
        v.observe("Evento de impresión", await v.page.evaluate("window.__panelPrint"))
    await v.step("Revisar el documento para imprimir, no sólo la pantalla", v.page.emulate_media(media="print"))
    identifier = await text(sheet.locator(".product-sheet-intro .section-index"))
    ingredients = sheet.locator(".product-sheet-intro p").filter(has_text=re.compile(r"^Ingredientes:"))
    use = sheet.get_by_role("heading", name="Al llevarlo al fuego", exact=True)
    radar = sheet.get_by_role("heading", name="¿Qué sabores esperar?", exact=True)
    cart = sheet.locator(".product-store-action")
    ingredients_shown, usage_shown, radar_shown, cart_shown = [await item.is_visible() for item in (ingredients, use, radar, cart)]
    v.observe("Salida de impresión emulada", f"{identifier}; ingredientes: {ingredients_shown}; uso: {usage_shown}; sabor: {radar_shown}; CTA externo visible: {cart_shown}.")
    if not all((ingredients_shown, usage_shown, radar_shown)):
        v.friction("impresion-ficha-omite-contenido", "La vista de impresión oculta un dato que se requiere para consultar la ficha sin pantalla.")
    await v.step("Regresar a la pantalla y cerrar la ficha", v.page.emulate_media(media="screen"))
    await close_btn(sheet).click()


async def home_wayfinding(v):
    label, destination = TOOLS[variant(v) % len(TOOLS)]
    p = v.page
    await v.step("Mirar el primer pantallazo sin desplazar la página", p.evaluate("() => scrollTo({top:0,left:0,behavior:'instant'})"))
    await p.evaluate("document.fonts.ready")
    buy = p.locator("#tienda .product-store-link").first
    info = await buy.evaluate("""e => { const r=e.getBoundingClientRect(); return {top:Math.round(r.top),bottom:Math.round(r.bottom),height:innerHeight}; }""")
    v.observe("Comprar antes de desplazar", f"Inicio {info['top']} px; término {info['bottom']} px; pantalla {info['height']} px.")
    if info["bottom"] > info["height"] and v.profile["width"] <= 520:
        v.friction("tienda-compra-no-visible-al-abrir", "La primera acción Comprar no queda íntegra en el tamaño usado durante esta visita.")
    mobile = v.profile["width"] <= 850
    menu = p.locator(".mobile-nav")
    button = menu.locator(":scope > summary")
    shortcuts = p.get_by_role("navigation", name="Herramientas de Lumbre", exact=True)
    if mobile:
        cells = await shortcuts.get_by_role("link").evaluate_all("as => as.map(a => [a.offsetLeft, a.offsetTop, a.offsetHeight])")
        v.observe("Composición de Herramientas", f"Columnas: {len({a[0] for a in cells})}; filas: {len({a[1] for a in cells})}; alto de objetivos: {[a[2] for a in cells]} px.")
        if len({a[0] for a in cells}) != 2 or len({a[1] for a in cells}) != 2:
            v.friction("tienda-herramientas-no-forman-cuadricula", "Los cuatro accesos no forman dos columnas y dos filas en este ancho.")
    if mobile and mode(v) in {"precavido", "sistematico"}:
        await v.step("Abrir el menú general en lugar de los accesos de portada", button.press("Enter"))
        nav = menu.get_by_role("navigation")
    else:
        nav = shortcuts if mobile else p.get_by_role("navigation", name="Navegación principal", exact=True)
    await activate_section(v, label, destination, nav, keyboard=mode(v) == "sistematico")
    try:
        await expect(p.locator(f"#{destination}")).to_be_focused(timeout=2200)
        focus = True
    except AssertionError:
        focus = False
    v.observe("Orientación al cambiar de sección", f"Destino #{destination}; sección enfocada: {focus}.")
    if not focus:
        v.friction("portada-destino-sin-foco", f"El enlace a {label} cambia la URL pero no deja el foco en la sección.")


async def read_method(v):
    await activate_section(v, "Método", "metodo", keyboard=mode(v) == "sistematico")
    p = v.page
    panel = p.locator("#metodo")
    chosen = panel.locator(".knowledge-grid article").nth(variant(v) % 4)
    await v.step("Leer el principio de Método que se parece a la duda original", chosen.scroll_into_view_if_needed())
    explanation = await text(chosen)
    choices = await panel.get_by_role("link").all_inner_texts()
    v.observe("Orientación editorial de Método", explanation)
    v.observe("Puentes dentro de Método", ", ".join(choices) or "Ninguno dentro de los principios; las herramientas quedan en el menú y pie.")
    _, dest = TOOLS[0] if mode(v) == "explorador" else TOOLS[2 if variant(v) % 4 < 3 else 3]
    await v.step("Aplicar el principio desde la navegación del pie", p.locator(f'footer nav a[href="#{dest}"]').click())
    await p.wait_for_url(f"**/#{dest}")
    if not choices:
        v.friction("metodo-sin-siguiente-paso-contextual", "Los cuatro principios son legibles, pero ninguno ofrece un salto cercano a una receta, calculador o lámina relacionada. El pie permite continuar.")


async def visual_trust(v):
    await go_shop(v)
    code = sku(v)
    card, _, sheet = await open_product(v, code)
    img = sheet.locator(".product-sheet-intro img")
    await v.step("Verificar la imagen de la ficha por encima de la información técnica", img.scroll_into_view_if_needed())
    await expect(img).not_to_have_js_property("naturalWidth", 0)
    safety = sheet.get_by_role("heading", name="¿Qué sabores esperar?", exact=True).locator("..")
    await v.step("Inspeccionar qué representa el gráfico sin leerlo como medición", safety.scroll_into_view_if_needed())
    heading = await text(v.page.locator("#store-title"))
    alt = await img.get_attribute("alt")
    v.observe("Identidad e imagen de producto", f"{heading} · {await text(card.get_by_role('heading', level=2))} · texto alternativo: {alt}.")
    v.observe("Lenguaje y diseño de la ficha", f"{await text(safety.locator('p').nth(1))} {await text(safety.locator('small'))}")
    if not alt:
        v.friction("tienda-imagen-sin-texto-alternativo", "La imagen descriptiva de la ficha no tiene alternativa textual.")
    if mode(v) in {"precavido", "sistematico"}:
        await v.step("Abrir la nota sobre el origen de la ficha", sheet.locator("details summary").click())
        evidence = await text(sheet.locator("details"))
        v.observe("Transparencia de fuente", evidence)


TASKS = {f.__name__: f for f in (buy_intent, browse_compare, paired_recipe, share_sku, print_product,
                                 home_wayfinding, read_method, visual_trust)}
SCENARIOS = {
    "buy_intent": ("Compra en Tienda", "Identificar un sazonador apropiado y decidir si tiene datos suficientes antes de abrir la tienda.", "Fricción de compra, destino y expectativas de producto"),
    "browse_compare": ("Comparar productos", "Comparar dos sazonadores por usos y perfil de sabor antes de elegir.", "Diferenciación, identidad y claridad del sabor"),
    "paired_recipe": ("Sazonador → receta", "Abrir una idea de preparación desde un producto y conservar el sazonador de origen.", "Continuidad de tareas, descubrimiento e intención de compra"),
    "share_sku": ("Compartir ficha", "Pasar una ficha concreta a quien hará la compra y verificar que abra el mismo sazonador.", "Recuperación, accesibilidad, continuidad y privacidad"),
    "print_product": ("Ficha de producto en papel", "Consultar ingredientes y forma de uso fuera de pantalla sin imprimir controles innecesarios.", "Legibilidad y completitud de la salida para imprimir"),
    "home_wayfinding": ("Tienda y accesos principales", "Llegar a la herramienta correcta sin perder de vista cómo comprar.", "Jerarquía visible, diseño móvil, accesibilidad y navegación"),
    "read_method": ("Método → aplicación", "Traducir un principio de fuego en un siguiente paso para preparar la parrillada.", "Identidad editorial y utilidad del recorrido"),
    "visual_trust": ("Identidad y confianza de marca", "Distinguir una ficha técnica de una promesa publicitaria o información cuantitativa.", "Identidad técnica, legibilidad, calidad percibida y fundamento"),
}
