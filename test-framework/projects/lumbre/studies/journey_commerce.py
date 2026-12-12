"""Local browser decisions around discovery, the store handoff and make-or-buy.

Never contact outside stores, infer stock, or treat the public declaration as
a nutrition panel or manufacturing formula. The runner owns the blocked exit.
"""
from dataclasses import dataclass
import re
import unicodedata

from playwright.async_api import expect

from .first_visit_food import open_recipe, visible_text


_TIMEOUT = 5000
_SKU = ("LMB-F-001", "LMB-F-002", "LMB-F-003", "LMB-F-004")
_COMPARE = dict(zip(_SKU, ("LMB-F-002", "LMB-F-001", "LMB-F-001", "LMB-F-001")))


def _simple(value):
    return "".join(c for c in unicodedata.normalize("NFD", value.casefold()) if not unicodedata.combining(c))


@dataclass
class ProductRead:
    sku: str
    name: str
    price: int
    weight: str
    ingredients: str
    uses: str
    handoff_note: str


async def _open_in_store(v, sku):
    card = v.page.locator("#tienda").get_by_test_id("product-card").filter(
        has=v.page.get_by_text(sku, exact=True)
    )
    title = await visible_text(card.get_by_role("heading", level=2))
    await v.step(f"Abre la ficha de {title}", card.get_by_role("button", name=f"Ver ficha de {title}", exact=True).click())
    sheet = v.page.get_by_role("dialog", name=title, exact=True)
    await expect(sheet).to_be_visible(timeout=_TIMEOUT)
    return sheet


async def _read(v, sheet, sku):
    intro = sheet.locator(".product-sheet-intro")
    name = await visible_text(intro.get_by_role("heading", level=2))
    package = await visible_text(intro.locator(".section-index"))
    code, weight = map(str.strip, package.split("·", 1))
    assert code == sku, f"{code} no corresponde a la ficha {sku}"
    price_text = await visible_text(intro.get_by_text(re.compile(r"^\$\s*[\d,.]+\s*MXN$")))
    price = int(re.sub(r"\D", "", price_text))
    ingredients = await visible_text(intro.locator("p").filter(has_text=re.compile(r"^Ingredientes:")))
    note = await visible_text(intro.locator(".product-store-action small"))
    uses = await visible_text(sheet.locator(".product-sheet-body section").filter(
        has=v.page.get_by_role("heading", name="Al llevarlo al fuego", exact=True)
    ).locator("p"))
    v.observe(f"{sku} • ficha leída", f"{name} · {price_text} · {weight}. {ingredients}")
    v.observe(f"{sku} • uso al fuego", uses)
    v.observe(f"{sku} • traspaso comercial", note)
    return ProductRead(sku, name, price, weight, ingredients, uses, note)


async def _close_product(v, sheet):
    await v.step("Cierra la ficha de producto", sheet.get_by_role("button", name="Cerrar ficha de producto", exact=True).click())
    await expect(sheet).to_have_count(0, timeout=_TIMEOUT)


async def _close_recipe(v, sheet):
    await v.step("Cierra la ficha de receta", sheet.get_by_role("button", name="Cerrar ficha de receta", exact=True).click())
    await expect(sheet).to_have_count(0, timeout=_TIMEOUT)


def _excluded(v, option):
    excluded = v.profile.get("exclude", "")
    terms = [excluded] if isinstance(excluded, str) else list(excluded or [])
    ingredients = _simple(option.ingredients)
    return [term for term in terms if term and _simple(term) in ingredients]


async def _select_and_maybe_exit(v, sheet, option):
    profile = v.profile
    units = max(1, int(profile.get("units") or 1))
    total = units * option.price
    v.observe("Subtotal calculado por el perfil", f"{units} × $ {option.price} = $ {total} MXN; no incluye envío y no es un precio confirmado de la tienda.")
    excluded = _excluded(v, option)
    if excluded:
        v.decision("Compra", "Descarta el producto", f"Ve {', '.join(excluded)} en su declaración y el escenario pide evitarlo.")
        return
    limit = profile.get("max_spend", profile.get("max_spend_mxn"))
    if limit is not None and total > int(limit):
        v.decision("Compra", "Aplaza por presupuesto", f"El subtotal de referencia de $ {total} supera su tope simulado de $ {limit} antes de envío.")
        return

    need_delivery = bool(profile.get("require_delivery"))
    need_stock = bool(profile.get("require_stock"))
    confirm = profile.get("verify_before_exit")
    # Older profile rows can express a soft preference without obligating the branch.
    if not any(key in profile for key in ("require_delivery", "require_stock", "verify_before_exit")):
        need_delivery = int(profile["id"][1:]) % 3 == 0

    if need_delivery or need_stock:
        need = "el costo y plazo de envío" if need_delivery else "la disponibilidad"
        if need_delivery and need_stock:
            need = "la disponibilidad y el costo/plazo de envío"
        v.friction("compra-verificacion-externa", f"Antes de decidir necesita {need}; en la ficha encontró «{option.handoff_note}», sin ese dato en el portal local.")
        v.decision("Compra", "Aplaza el paso a tienda", f"La ficha le sirve para elegir {option.sku}, pero su escenario exige conocer {need} antes de salir. No se verificó en Tiendanube.")
        return

    if confirm:
        v.observe("Pregunta que sigue abierta", f"Quería confirmar «{confirm}» antes de cambiar de sitio; revisó el listado de ingredientes y las indicaciones de uso de la ficha.")
        v.decision("Compra", "Aplaza para confirmar un dato", f"No trató «{confirm}» como verificado a partir de la composición pública ni de la guía cualitativa.")
        return

    buy = sheet.get_by_role("link", name=re.compile(r"^Comprar en la tienda"))
    await expect(buy).to_be_visible(timeout=_TIMEOUT)
    v.decision("Compra", "Continúa al enlace de compra", f"Eligió {option.sku} con el precio y la presentación visibles; quiere comprobar existencias y envío en la tienda. Esto no es una compra.")
    await v.follow_buy(buy)


async def _from_product_into_recipe(v, product, option, *, first_recipe=False):
    live_options = product.get_by_role("region", name="Recetas con este sazonador").get_by_role("button")
    if await live_options.count() == 0:
        return
    named_option = live_options.filter(has_text=re.compile(rf"^{re.escape(v.profile['dish_name'])}$"))
    recipe_link = named_option if await named_option.count() else live_options.first
    if first_recipe:
        recipe_link = live_options.first
    recipe_title = " ".join((await recipe_link.text_content()).split())
    await v.step(f"Abre {recipe_title} desde los usos de {option.sku}", recipe_link.click())
    recipe = v.page.get_by_role("dialog", name=recipe_title, exact=True)
    await expect(recipe).to_be_visible(timeout=_TIMEOUT)
    await expect(recipe.locator(".recipe-blend")).to_contain_text(option.sku, timeout=_TIMEOUT)
    v.observe("Receta vinculada desde producto", f"{recipe_title}; la ficha de la receta recomienda {option.sku}.")
    back = recipe.get_by_role("button", name=re.compile(r"^Volver al sazonador"))
    fixed_return = bool(await back.count())
    if fixed_return and int(v.profile["id"][1:]) % 2:
        await v.step("Usa «Volver al sazonador» para regresar al producto", back.click())
        await expect(recipe).to_have_count(0, timeout=_TIMEOUT)
    else:
        await _close_recipe(v, recipe)
    if fixed_return:
        await expect(product).to_be_visible(timeout=_TIMEOUT)
        await expect(product.locator(".section-index").first).to_contain_text(option.sku, timeout=_TIMEOUT)
        await expect(recipe_link).to_be_focused(timeout=_TIMEOUT)
        v.observe("Regreso al producto", f"Volvió a {option.sku} y conservó el foco en la receta {recipe_title}.")
        return product
    if not await product.count():
        v.friction("compra-retorno-desde-receta", f"Abrió {recipe_title} desde {option.sku}; al cerrar la receta desapareció la ficha de producto. Para volver al botón de compra tuvo que reabrir la ficha.")
        return await _open_in_store(v, option.sku)
    return product


async def buy_compare(v):
    """Inspect two actual fichas, compare options and make a bounded choice."""
    await v.go("tienda")
    sku = v.profile["sku"]
    second = v.profile.get("compare_sku") or _COMPARE[sku]
    if second not in _SKU or second == sku:
        second = _COMPARE[sku]
    first_sheet = await _open_in_store(v, sku)
    primary = await _read(v, first_sheet, sku)
    await _close_product(v, first_sheet)
    second_sheet = await _open_in_store(v, second)
    alternate = await _read(v, second_sheet, second)
    options = f"{primary.sku}: $ {primary.price} / {primary.weight}; {alternate.sku}: $ {alternate.price} / {alternate.weight}."
    v.observe("Comparación de dos presentaciones", options)
    v.friction("compra-comparacion-en-fichas", f"Para cotejar ingredientes y usos entre {primary.sku} y {alternate.sku} abrió la primera ficha, la cerró y abrió la segunda. Las tarjetas mostraban precio y peso, no ingredientes ni el uso.")

    picked = primary
    if _excluded(v, primary) and not _excluded(v, alternate):
        picked = alternate
        v.decision("Comparación", "Cambia al segundo sazonador", f"La primera ficha contiene {', '.join(_excluded(v, primary))}; ese nombre no aparece en la declaración de la alternativa. No se interpreta como certificación de ausencia.")
    elif not _excluded(v, primary) and not _excluded(v, alternate) and v.profile.get("choose_multiuse"):
        picked = next((o for o in (primary, alternate) if o.sku == "LMB-F-001"), primary)
        v.decision("Comparación", "Prioriza el uso en varios platillos", f"{picked.sku} muestra indicaciones para distintos usos en su ficha. {options}")
    else:
        v.decision("Comparación", "Prefiere la primera opción por su uso", f"El precio y peso de referencia no inclinaron la elección: {options}")

    if picked.sku == primary.sku:
        await _close_product(v, second_sheet)
        picked_sheet = await _open_in_store(v, primary.sku)
    else:
        picked_sheet = second_sheet

    if v.profile.get("check_recipe", int(v.profile["id"][1:]) % 4 == 1) and not _excluded(v, picked):
        picked_sheet = await _from_product_into_recipe(v, picked_sheet, picked) or picked_sheet
    await _select_and_maybe_exit(v, picked_sheet, picked)


async def buy_from_recipe(v):
    """Find a dish, inspect how the rub is used, and verify both directions."""
    await v.go("recetas")
    recipe = await open_recipe(v)
    sku = v.profile["sku"]
    seasoning = recipe.locator(".recipe-blend")
    await expect(seasoning).to_contain_text(sku, timeout=_TIMEOUT)
    v.observe("Sazón de la receta", await visible_text(seasoning))
    link = seasoning.get_by_role("button", name=f"Ver ficha del sazonador {sku}", exact=True)
    await v.step(f"Abre {sku} desde los ingredientes de la receta", link.click())
    product = v.page.locator("dialog").filter(has=v.page.get_by_role("button", name="Cerrar ficha de producto"))
    await expect(product).to_be_visible(timeout=_TIMEOUT)
    option = await _read(v, product, sku)

    if _excluded(v, option):
        excluded = ", ".join(_excluded(v, option))
        v.observe("Separación entre platillo y compra", f"La receta sigue disponible aunque se evite {option.sku}; en ingredientes lo señala como sazonador al gusto.")
    await v.step("Usa «Volver a la receta» antes de decidir", product.get_by_role("button", name=re.compile(r"Volver a la receta")).click())
    await expect(recipe).to_be_visible(timeout=_TIMEOUT)
    await expect(link).to_be_focused(timeout=_TIMEOUT)
    v.observe("Regreso a la receta", f"Vuelve a {v.profile['dish_name']} y recupera el foco en el sazonador {sku}.")
    if _excluded(v, option):
        v.decision("Compra", "Usa la receta sin elegir ese frasco", f"Encontró {excluded} en la ficha; conserva la receta sin tratar la marca como requisito del método.")
        return

    await v.step("Compara el tamaño de la tanda con la indicación de sazón", recipe.locator(".recipe-sheet-meta").scroll_into_view_if_needed())
    batch = await visible_text(recipe.locator(".recipe-sheet-meta"))
    v.observe("Porciones de receta vs. uso del rub", batch)
    if re.search(r"al gusto", await visible_text(seasoning), re.I):
        v.friction("compra-rendimiento-sin-referencia", f"En {v.profile['dish_name']} la cantidad del sazonador aparece «al gusto»; la ficha aporta peso neto ({option.weight}) y una guía de uso, pero eso no permite decidir cuántos frascos comprar para una tanda.")
    await v.step(f"Vuelve a abrir {sku} para decidir si continúa a comprar", link.click())
    await expect(product).to_be_visible(timeout=_TIMEOUT)
    await _select_and_maybe_exit(v, product, option)


_PANTRY = ("sal_mar_gruesa", "pimienta_negra", "ajo_granulado", "comino", "paprika_dulce", "sumac")


async def _try_small_blend(v):
    """Use only illustrative, small pantry experiments; never replicate a Lumbre blend."""
    await v.go("laboratorio")
    lab = v.page.locator("#laboratorio")
    fire = lab.get_by_label("Primero, el fuego", exact=True)
    await fire.wait_for(timeout=_TIMEOUT)
    number = int(v.profile["id"][1:])
    if number % 2 == 0:
        fire_options = await fire.locator("option").evaluate_all("options => options.filter(o => o.value && !o.disabled).map(o => [o.value, o.textContent])")
        if fire_options:
            value, name = fire_options[number % len(fire_options)]
            await v.step(f"Define el fuego para su muestra: {name.strip()}", fire.select_option(value))

    pantry = list(v.profile.get("pantry") or _PANTRY)
    research = v.profile.get("action") in {"radar", "picor", "experimento"}
    blocked = v.profile.get("exclude", "") or []
    if isinstance(blocked, str):
        blocked = [blocked]
    # Build a draft from the browser catalog without assuming all suggested pantry ingredients exist.
    catalog = lab.get_by_test_id("ingredient-catalog")
    picked = []
    offset = 0 if v.profile.get("pantry") else number % len(pantry)
    for pantry_id in pantry[offset:] + pantry[:offset]:
        marker = v.page.locator(f'[data-ingredient-id="{pantry_id}"]')
        card = catalog.get_by_test_id("ingredient-card").filter(has=marker)
        if not await card.count():
            continue
        name = (await card.locator("h3").text_content()).strip()
        if any(_simple(term) in _simple(name) for term in blocked if term):
            continue
        group = catalog.locator("details.ingredient-family-group").filter(has=marker)
        if await group.get_attribute("open") is None:
            await v.step(f"Despliega la familia para encontrar {name}", group.locator(":scope > summary").click())
        if research and not picked:
            await v.step(f"Abre la ficha de {name} antes de usarlo", card.get_by_role("button", name="Ficha", exact=True).click())
            ingredient = v.page.get_by_role("dialog", name=name, exact=True)
            details = await visible_text(ingredient.locator(".ingredient-data-status"))
            v.observe(f"Datos visibles de {name}", details)
            await v.step(f"Añade {name} directamente desde su ficha", ingredient.get_by_role("button", name="Agregar a la fórmula", exact=True).click())
        else:
            await v.step(f"Añade {name} de su despensa ficticia", card.get_by_role("button", name="Agregar", exact=True).click())
        picked.append(name)
        if len(picked) >= 2:
            break
    assert len(picked) == 2, "El guion necesita dos componentes disponibles que cumplan la condición del perfil."
    quantities = (6 + number % 3, 3 + number % 5)
    for count, name in zip(quantities, picked):
        await v.step(f"Indica el peso de prueba de {name}", lab.get_by_label(f"Gramos de {name}", exact=True).fill(str(count)))
    await v.step("Revisa su lote en la mesa de trabajo", lab.get_by_role("button", name="Ver mi mezcla (2)", exact=True).click())
    if research:
        radar = lab.locator(".lab-radar")
        original = await visible_text(radar.locator("p").last)
        before = await visible_text(radar.locator("small"))
        await v.step(f"Cambia la cantidad de {picked[0]} y vuelve a leer la escala", lab.get_by_label(f"Gramos de {picked[0]}", exact=True).fill(str(quantities[0] + 4)))
        await v.step("Regresa al resumen de la fórmula", lab.get_by_role("button", name="Ver mi mezcla (2)", exact=True).click())
        altered = await visible_text(radar.locator("p").last)
        v.observe("Radar al ajustar un ingrediente", f"Antes: {original}. Después: {altered}. {before}")
        if v.profile.get("action") == "picor" and "no mide aromas ni picor" in before.casefold():
            v.friction("blend-picor-fuera-del-radar", "Abrió la ficha de un componente, ajustó gramos y revisó el resumen. La escala relativa avisa que no mide picor; no debe leerse como una medida de intensidad al cocinar.")
    title = f"Prueba en casa {v.profile['id']}"
    await v.step("Nombra su muestra antes de decidir si la usa", lab.get_by_label("Nombre de tu blend", exact=True).fill(title))
    await v.step("Guarda el borrador únicamente en su sesión de prueba", lab.get_by_role("button", name="Guardar en esta sesión", exact=True).click())
    draft = v.page.get_by_test_id("hypothesis-print-preview")
    await expect(draft.get_by_role("heading", name=title, exact=True)).to_be_visible(timeout=_TIMEOUT)
    total = await visible_text(draft.locator(".lab-sheet-quantities tfoot"))
    v.observe("Prueba de mezcla en despensa ficticia", f"{picked[0]} y {picked[1]}; {total}. Es una muestra inventada, no un sazonador Lumbre.")
    await v.step("Cierra la ficha del borrador", v.page.get_by_role("button", name="Cerrar ficha técnica", exact=True).click())
    local_note = await visible_text(lab.locator(".read-only-note").filter(has_text="Se conserva al recargar"))
    v.observe("Duración del borrador local", local_note)
    return title


async def blend_or_buy(v):
    """Compare a pantry-sized prototype with the commercial jar before deciding."""
    profile = v.profile
    sku = profile["sku"]
    number = int(profile["id"][1:])
    if profile.get("start_with_blend", number % 3 == 2):
        await _try_small_blend(v)
        await v.go("tienda")
        sheet = await _open_in_store(v, sku)
        option = await _read(v, sheet, sku)
    else:
        await v.go("tienda")
        sheet = await _open_in_store(v, sku)
        option = await _read(v, sheet, sku)
        await _close_product(v, sheet)
        await _try_small_blend(v)
        await v.go("tienda")
        sheet = await _open_in_store(v, sku)

    prefer_make = profile.get("prefer_make", number % 2 == 1)
    avoided = _excluded(v, option)
    if avoided or prefer_make:
        reason = (f"{option.sku} declara {', '.join(avoided)}; en el borrador pudo elegir sus propios componentes." if avoided
                  else f"Ya organizó una muestra de dos componentes y no necesita comprar un frasco de {option.weight} para esta prueba.")
        v.decision("Preparar o comprar", "Conserva su mezcla de prueba", reason)
        if profile.get("share_blend") or number % 4 == 1:
            v.friction("blend-compartir-borrador", "La mesa indica que la mezcla se conserva al recargar esta pestaña y se elimina al cerrar la sesión. La ficha se pudo abrir; no se verificó un enlace compartible para continuar en otro dispositivo.")
        return

    v.decision("Preparar o comprar", "Prefiere explorar el sazonador listo", f"La muestra ya requirió elegir componentes, anotar sus pesos y guardar. Para el evento prefiere la presentación de {option.weight} y revisa {option.sku}.")
    await _select_and_maybe_exit(v, sheet, option)
