"""Exercise the two calculator routes and a measured repeat on the built portal."""
import os
from pathlib import Path
from tempfile import mkdtemp

from playwright.sync_api import expect, sync_playwright
from browser_test_options import browser_launch_options

BASE = os.getenv("BASE_URL", "http://127.0.0.1:3001").rstrip("/")
OUT = Path(mkdtemp(prefix="lumbre-continuidad-"))


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def check_hidden_measurements(page):
    page.goto(BASE + "/#laboratorio")
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="Receta de partida", exact=True).select_option("103")
    expect(lab).to_have_attribute("data-preset-id", "103")
    kitchen = page.locator(".lab-kitchen")
    button(lab, "Calcular dosis").click()
    button(kitchen, "Repetir mi prueba").click()
    for name, value in (("blend", "5"), ("food", "500"), ("target", "1800")):
        kitchen.locator(f"input[name={name}]").fill(value)
    expect(kitchen.locator(".lab-kitchen-result")).to_contain_text("18 g")
    button(kitchen, "Primera vez").click()
    page.keyboard.press("Escape")
    lab.locator(".mix-preferences summary").click()
    lab.get_by_role("checkbox", name="Sin sal", exact=True).check()
    expect(lab.locator('[data-ingredient-id="sal_kosher"]')).to_have_count(0)
    button(lab, "Calcular dosis").click()
    button(kitchen, "Repetir mi prueba").click()
    expect(kitchen.locator("input[name=target]")).to_have_value("1800")
    for name in ("blend", "food"):
        expect(kitchen.locator(f"input[name={name}]")).to_have_value("")
    expect(kitchen.locator(".lab-kitchen-result")).to_have_count(0)
    page.keyboard.press("Escape")
    button(lab, "Usar en mi receta").click()
    recipe = page.locator("dialog.product-sheet[open]")
    expect(recipe.locator(".recipe-lab-mix")).to_be_visible()
    expect(recipe.locator(".recipe-lab-dose")).to_have_count(0)


def check(page, width, via_meat):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(6500)
    # Capture the native print call in the isolated context, not the user's printer.
    page.add_init_script("window.print = () => {document.documentElement.dataset.printRequested = 'yes'}")
    page.goto(BASE + "/#laboratorio")
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="Receta de partida", exact=True).select_option("103")
    expect(page.locator("#design-start")).to_be_focused()
    if via_meat:
        controls = lab.locator(".lab-goals")
        button(controls, "Fijar objetivo Salado").click()
        button(controls, "Quitar objetivo Salado").click()
        button(controls, "Evitar Salado").click()
        expect(controls.get_by_role("slider", name="Salado", exact=True)).to_have_value("0")
        button(controls, "Quitar objetivo Salado").click()
        controls.screenshot(path=OUT / f"controles-{width}.png")
        assert controls.evaluate("el => el.scrollWidth <= el.clientWidth")
    lab.get_by_label("Nombre de tu mezcla", exact=True).fill("Arrachera de prueba")
    button(lab, "Calcular dosis").click()
    kitchen = page.locator(".lab-kitchen")
    button(kitchen, "Repetir mi prueba").click()
    weights = ("5", "500", "1800") if via_meat else ("2.5", "300", "1350")
    dose = "18 g de mezcla para 1,800 g" if via_meat else "11.25 g de mezcla para 1,350 g"
    for name, value in zip(("blend", "food", "target"), weights):
        kitchen.locator(f"input[name={name}]").fill(value)
    page.keyboard.press("Escape")
    button(lab, "Usar en mi receta").click()
    recipe = page.locator("dialog.product-sheet[open]")
    mix = recipe.locator(".recipe-lab-mix")
    expect(mix).to_be_focused()
    expect(mix).to_contain_text(dose)
    expect(recipe.locator(".recipe-blend-link")).to_contain_text("Ver producto original")
    original = mix.inner_text()
    if not via_meat:
        for medium in ("print", "screen"):
            page.emulate_media(media=medium)
            expect(mix.locator(".recipe-lab-warning")).to_be_visible()
            expect(mix).to_contain_text("Tu báscula mide de 1 g en 1 g")
            expect(mix).to_contain_text(dose)
        page.screenshot(path=OUT / f"dosis-{width}.png")
    button(recipe, "Calcular carne para esta receta" if via_meat else "Calcular combustible").click()
    meat = page.locator("#carne")
    fuel = page.locator("#planificador")
    expect(meat.locator("#meat-weight")).to_have_value(weights[-1])
    expect(meat.locator("#meat-unit")).to_have_value("g")
    row = meat.locator(".shopping-mix")
    expect(row).to_contain_text(dose)
    expect(row).to_contain_text("Arrachera de prueba")
    expect(meat.locator(".meat-ingredients")).not_to_contain_text("LMB-F-002")
    expect(fuel).to_contain_text("Arrachera de prueba")
    expect(fuel).not_to_contain_text("Si ya está cocido, no vuelvas a asarlo")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    button(meat if via_meat else fuel, "Ver receta").click()
    expect(mix).to_have_text(original, use_inner_text=True)
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("8 porciones" if via_meat else "6 porciones")
    expect(recipe.locator(".recipe-version")).to_have_text("Cantidades ajustadas · Mezcla personalizada")
    button(recipe, "Volver al calculador").click()
    button(meat, "Imprimir lista").click()
    expect(page.locator("html")).to_have_attribute("data-print-requested", "yes")
    page.emulate_media(media="print")
    printed = page.locator(".shopping-print .shopping-mix")
    expect(printed).to_be_visible()
    expect(printed).to_contain_text(dose)
    if not via_meat:
        expect(printed).to_contain_text("Tu báscula")
    page.emulate_media(media="screen")
    page.evaluate("window.dispatchEvent(new Event('afterprint'))")
    meat.locator("#meat-weight").fill("2400")
    adjusted = "24 g de mezcla para 2,400 g" if via_meat else "20 g de mezcla para 2,400 g"
    expect(row).to_contain_text(adjusted)
    expect(row).not_to_contain_text("Tu báscula")
    button(meat, "Calcular combustible").click()
    button(fuel, "Ver receta").click()
    expect(mix).to_contain_text(adjusted)
    expect(mix).not_to_contain_text(dose)
    expect(recipe.locator(".recipe-ingredients li").first).to_contain_text("2.4 kg")
    button(recipe, "Volver al calculador").click()
    if via_meat:
        button(meat, "Volver al sazonador original").click()
        expect(meat.locator("#meat-weight")).to_have_value("2400")
    else:
        meat.locator("#meat-cut").select_option("costilla-cerdo")
        expect(meat.locator("#meat-weight")).to_have_value("")
        meat.locator("#meat-weight").fill("1.4")
    expect(row).to_have_count(0)
    expect(meat.locator(".meat-ingredients")).to_contain_text("LMB-F-002" if via_meat else "LMB-F-003")
    assert not errors, errors


with sync_playwright() as driver:
    browser = driver.chromium.launch(**browser_launch_options())
    print(OUT, flush=True)
    for width in (320, 1280):
        page = browser.new_page(viewport={"width": width, "height": 800}, reduced_motion="reduce")
        check_hidden_measurements(page)
        page.close()
        print(f"PASS {width}: cambio de fórmula con pesos de prueba ocultos", flush=True)
        for via_meat in (True, False):
            page = browser.new_page(viewport={"width": width, "height": 800}, reduced_motion="reduce")
            check(page, width, via_meat)
            page.close()
            print(f"PASS {width}: {'carne' if via_meat else 'combustible'}, dosis, porciones, impresión y cambio de peso", flush=True)
    browser.close()
