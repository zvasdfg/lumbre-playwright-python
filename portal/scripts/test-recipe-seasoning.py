"""Recetario → Laboratorio: check the same batch on screen and in print."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options


BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")
# Independent expectations: recipe ID, search term, diners, number of sides.
RECIPES = [
    (103, "Carne asada", 4, 4),
    (104, "Ribeye sin hueso", 4, 3),
    (105, "Hamburguesas", 4, 2),
    (106, "Costillar de res", 6, 2),
    (107, "Brisket", 16, 2),
    (108, "Costillar de cerdo", 2, 2),
    (109, "Cerdo asado", 4, 3),
    (110, "Pulled pork", 8, 3),
    (111, "Pollo entero asado", 4, 3),
    (112, "Pollo en piezas", 4, 2),
    (113, "Pechuga de pollo", 4, 2),
    (114, "Pavo entero asado", 10, 2),
    (115, "Filete de pescado", 4, 3),
    (116, "Camarones a la parrilla", 4, 3),
]
MARINADES = {
    103: ("900 g", "3.6 cucharadas de jugo de naranja"),
    109: ("800 g", "1.6 cucharadas de mostaza"),
    113: ("850 g", "1.7 cucharadas de jugo de limón"),
}


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def check_sheet(page, sheet, recipe_id, servings, side_count, code, *, salted):
    method = sheet.locator(".recipe-method")
    sides = sheet.locator(".recipe-addons-grid .recipe-addon")
    marinade = sheet.locator(".recipe-addons").filter(has_text="Marinado opcional")
    version = sheet.locator(".recipe-version")
    mix = sheet.locator(".recipe-lab-mix")
    trimmed = recipe_id == 107 and salted
    expected_version = "Mezcla personalizada" if salted else "Receta base"
    if trimmed:
        expected_version = "Cantidades ajustadas · Mezcla personalizada"
        servings = 12  # 3 kg trimmed × 60% cooked yield / 150 g per diner
    for medium in ("screen", "print"):
        page.emulate_media(media=medium)
        expect(version).to_be_visible()
        expect(version).to_have_text(expected_version)
        portions = f"{servings} porciones" if trimmed else f"{servings} porciones aprox."
        expect(sheet.locator(".recipe-sheet-meta")).to_contain_text(portions)
        if trimmed:
            expect(sheet.locator(".recipe-ingredients li").first).to_contain_text("3 kg de brisket crudo, ya recortado")
        side_label = re.compile(f"^Para {servings} personas" + (" · Para servir: " if trimmed else "$"))
        expect(sides.locator("small")).to_have_text([side_label] * side_count)
        expect(sides.first).to_be_visible()
        if recipe_id in (107, 108, 110):
            expect(sides.filter(has_text="Ensalada de col")).to_contain_text(
                f"{15 * servings} g de zanahoria rallada"
            )
        if not salted and recipe_id in MARINADES:
            weight, quantity = MARINADES[recipe_id]
            expect(marinade).to_be_visible()
            expect(marinade).to_contain_text(f"Para {weight} de carne cruda")
            expect(marinade).to_contain_text(quantity)
        else:
            expect(marinade).to_have_count(0)
        expect(method).to_be_visible()
        expect(method.locator("li")).to_have_count(4)
        if not salted:
            expect(mix).to_have_count(0)
            expect(method).to_contain_text(code)
            continue
        expect(method).not_to_contain_text(code)
        expect(method).to_contain_text("sin añadir más sal ni mezcla")
        expect(mix).to_be_visible()
        expect(mix).to_contain_text("Lote de prueba de 100 g")
        expect(mix.locator(".recipe-lab-dose")).to_have_count(0)
        warning = mix.locator(".recipe-lab-warning").filter(has_text="Prueba una porción ya cocida")
        expect(warning).to_be_visible()
        expect(warning).to_contain_text("sin añadir más sal ni mezcla")
        if recipe_id in (115, 116):
            expect(warning).to_contain_text("Si ya está cocido, no vuelvas a asarlo")
            expect(sheet.locator(".recipe-content-note")).to_contain_text("omite los tiempos")
            expect(method.locator("h3")).to_contain_text("Solo para producto crudo")
        if recipe_id == 107:
            expect(mix).to_contain_text("Brisket de prueba")
        else:
            expect(mix).not_to_contain_text("Mi mezcla ·")
        if medium == "print":
            expect(mix.locator(".recipe-mix-confirmation")).to_be_hidden()
            expect(sheet.locator(".recipe-blend-link")).to_be_hidden()
            expect(sheet.locator(".product-sheet-toolbar")).to_be_hidden()
        else:
            expect(mix).to_be_focused()
            expect(mix.get_by_role("status")).to_contain_text("Mezcla aplicada")
            expect(button(sheet, f"Ver producto original · {code}")).to_be_visible()
            assert sheet.evaluate("el => el.scrollWidth <= el.clientWidth")
    page.emulate_media(media="screen")


def check_treated_repeat(page, lab, sheet, recipe_id, servings, side_count, code):
    warning = "Si ya está cocido, no vuelvas a asarlo"
    kitchen = page.locator(".lab-kitchen")
    treated = kitchen.get_by_role("checkbox", name=re.compile("salmuera"))
    button(lab, "Calcular dosis").click()
    button(kitchen, "Repetir mi prueba").click()
    expect(treated).to_be_checked()
    expect(kitchen).to_contain_text(warning)
    for name in ("blend", "food"):
        expect(kitchen.locator(f"input[name={name}]")).to_have_value("")
    page.keyboard.press("Escape")
    button(lab, "Usar en mi receta").click()
    check_sheet(page, sheet, recipe_id, servings, side_count, code, salted=True)

    # Completing both fields must not override a checked condition either.
    button(sheet, "Volver al Laboratorio").click()
    button(lab, "Calcular dosis").click()
    expect(treated).to_be_checked()
    kitchen.locator("input[name=blend]").fill("5")
    kitchen.locator("input[name=food]").fill("500")
    expect(kitchen).to_contain_text(warning)
    expect(kitchen).not_to_contain_text("Mezcla total estimada")
    page.keyboard.press("Escape")
    button(lab, "Usar en mi receta").click()
    expect(sheet.locator(".recipe-lab-mix")).to_contain_text(warning)
    expect(sheet.locator(".recipe-lab-dose")).to_have_count(0)
    button(sheet, "Calcular carne para esta receta").click()
    meat = page.locator("#carne")
    expect(meat.locator(".shopping-mix")).to_contain_text(warning)
    meat.locator("#meat-weight").fill("1200")
    expect(meat.locator(".shopping-mix")).to_contain_text(warning)
    button(meat, "Imprimir lista").click()
    page.wait_for_function("window.printRequested")
    page.emulate_media(media="print")
    printed = page.locator(".shopping-print .shopping-mix")
    expect(printed).to_be_visible()
    expect(printed).to_contain_text(warning)
    expect(printed).not_to_contain_text("Según tu prueba")
    page.emulate_media(media="screen")
    page.evaluate("window.dispatchEvent(new Event('afterprint'))")
    button(meat, "Calcular combustible").click()
    fuel = page.locator("#planificador")
    expect(fuel).to_contain_text(warning)
    button(fuel, "Ver receta").click()
    expect(sheet.locator(".recipe-lab-mix")).to_contain_text(warning)
    expect(sheet.locator(".recipe-lab-dose")).to_have_count(0)


def check_recipe(page, recipe_id, query, servings, side_count):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    if recipe_id in (115, 116):
        page.add_init_script("window.print = () => { window.printRequested = true }")
    page.goto(BASE_URL + "/#recetas")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    page.get_by_role("textbox", name="Buscar recetas", exact=True).fill(query)
    card = page.get_by_test_id("recipe-card").filter(has=page.locator(f'[aria-label="Ficha {recipe_id}"]'))
    card.get_by_role("button").click()
    sheet = page.locator("dialog.product-sheet[open]")
    expect(sheet.locator("#recipe-sheet-title")).to_contain_text(query)
    code = sheet.locator(".recipe-ingredients .recipe-blend-code").inner_text()
    assert re.fullmatch(r"LMB-F-00[1-4]", code), code
    check_sheet(page, sheet, recipe_id, servings, side_count, code, salted=False)
    button(sheet, "Ajustar sabor").click()
    lab = page.locator(f'.lab-designer[data-preset-id="{recipe_id}"]')
    if recipe_id == 107:
        lab.get_by_label("Nombre de tu mezcla", exact=True).fill("Brisket de prueba")
    button(lab, "Calcular dosis").click()
    kitchen = page.locator(".lab-kitchen")
    if recipe_id == 107:
        # The recipe's untrimmed brisket is not a dosing weight.
        kitchen.locator("input[name=target]").fill("3000")
    salted = kitchen.get_by_role("checkbox", name=re.compile("^Ya tiene sal o marinada"))
    salted.check()
    expect(salted).to_be_checked()
    page.keyboard.press("Escape")
    expect(kitchen).to_have_count(0)
    apply = button(lab, "Usar en mi receta")
    apply.click()
    expect(sheet.locator("#recipe-sheet-title")).to_contain_text(query)
    check_sheet(page, sheet, recipe_id, servings, side_count, code, salted=True)
    button(sheet, "Volver al Laboratorio").click()
    expect(apply).to_be_focused()
    if recipe_id in (115, 116):
        check_treated_repeat(page, lab, sheet, recipe_id, servings, side_count, code)
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**browser_launch_options())
        for case in RECIPES:
            # A new visitor for every recipe: no saved drafts, filters or quantities.
            context = browser.new_context(viewport={"width": 390, "height": 844})
            try:
                check_recipe(context.new_page(), *case)
                print(f"PASS {case[0]}: {case[1]} · base + salted · screen + print", flush=True)
            finally:
                context.close()
        browser.close()
