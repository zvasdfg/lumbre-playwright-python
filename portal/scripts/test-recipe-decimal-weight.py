"""A measured lab weight survives recipe preview, shopping, unit changes and fuel."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options


BASE = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def check(page, target, grams, kilograms, dose_weight):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE + "/#laboratorio")
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="Receta de partida", exact=True).select_option("103")
    button(lab, "Calcular dosis").click()
    kitchen = page.locator(".lab-kitchen")
    button(kitchen, "Repetir mi prueba").click()
    for field, value in (("blend", "2,5"), ("food", "300"), ("target", target)):
        kitchen.locator(f"input[name={field}]").fill(value)
    expect(kitchen.locator("input[name=target]")).to_have_attribute("aria-invalid", "false")
    page.keyboard.press("Escape")
    button(lab, "Usar en mi receta").click()
    recipe = page.locator("dialog.product-sheet[open]")
    dose = f"11.25 g de mezcla para {dose_weight} g"
    if dose_weight:
        expect(recipe.locator(".recipe-lab-dose")).to_contain_text(dose)
        expect(recipe).not_to_contain_text("no se han escalado")
        expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("6 porciones")
        expect(recipe.locator(".recipe-ingredients li").first).to_contain_text(f"{kilograms} kg")
        expect(recipe).to_contain_text(f"Para {kilograms} kg de carne cruda")
    else:
        expect(recipe).to_contain_text("Al continuar se usará el peso de la receta base")
        expect(recipe.locator(".recipe-ingredients li").first).to_contain_text("900 g")

    button(recipe, "Calcular carne para esta receta").click()
    meat = page.locator("#carne")
    weight, unit = meat.locator("#meat-weight"), meat.locator("#meat-unit")
    expect(unit).to_have_value("g")
    expect(weight).to_have_value(grams)
    expect(weight).to_have_attribute("aria-invalid", "false")
    if dose_weight:
        expect(meat.locator(".meat-amount")).to_contain_text("6 porciones completas")
        expect(meat.locator(".shopping-mix")).to_contain_text(dose)
        weight.fill("200")
        button(meat, "Ver receta").click()
        for medium in ("screen", "print"):
            page.emulate_media(media=medium)
            expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("Menos de una porción")
            expect(recipe.locator(".recipe-ingredients li").first).to_contain_text("200 g de arrachera")
            expect(recipe.locator(".recipe-lab-dose")).to_contain_text("1.67 g de mezcla para 200 g")
            expect(recipe).to_contain_text("Para 200 g de carne cruda")
            expect(recipe.locator("#recipe-sides-heading")).to_have_count(0)
        page.emulate_media(media="screen")
        button(recipe, "Volver al calculador").click()
        expect(weight).to_have_value("200")
        weight.fill(grams)
    unit.select_option("kg")
    expect(weight).to_have_value(kilograms)
    expect(weight).to_have_attribute("aria-invalid", "false")
    unit.select_option("g")
    expect(weight).to_have_value(grams)
    if dose_weight:
        button(meat, "Calcular combustible").click()
        fuel = page.get_by_test_id("quick-fire-planner")
        expect(fuel).to_contain_text(f"Dispones de {kilograms} kg")
        expect(fuel).not_to_contain_text("no vuelvas a asarlo")
        button(fuel, "Ver receta").click()
        expect(recipe.locator(".recipe-lab-dose")).to_contain_text(dose)
        expect(recipe.locator(".recipe-ingredients li").first).to_contain_text(f"{kilograms} kg")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as driver:
        browser = driver.chromium.launch(**browser_launch_options())
        for width in (320, 1280):
            for case in (("1350.5", "1350.5", "1.3505", "1,350.5"),
                         ("1350,57", "1350.57", "1.35057", "1,350.57"),
                         ("0,5", "900", "0.9", None)):
                page = browser.new_page(viewport={"width": width, "height": 800}, reduced_motion="reduce")
                try:
                    check(page, *case)
                    print(f"PASS {width}px: {case[0]} g → receta → carne → kg → g", flush=True)
                finally:
                    page.close()
        browser.close()
