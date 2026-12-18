"""Regression: turn a real portion trial into a dose without prescribing one."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options


BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")


def check_guide(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 760})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE_URL + "/#laboratorio")
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True).select_option("vegetales")
    lab.get_by_role("button", name="Usar ejemplo", exact=True).click()
    dose_button = lab.get_by_role("button", name="Calcular dosis", exact=True)
    dose_button.click()
    kitchen = page.locator(".lab-kitchen")

    def field(name):
        return kitchen.locator(f"input[name={name}]")

    def button(name):
        return kitchen.get_by_role("button", name=name, exact=True)

    def no_overflow():
        assert kitchen.evaluate("""panel => [panel, panel.closest('.lab-dialog-paper')]
            .every(el => el.scrollWidth <= el.clientWidth + 1)"""), width

    # Fixture weights exercise the arithmetic only; none are suggested by the UI.
    measure = button("Medir con el frasco")
    result = kitchen.locator(".lab-kitchen-result")
    used = kitchen.locator(".lab-kitchen-consumed")
    field("target").fill("1000")
    expect(result).to_contain_text("Prueba en una porción")
    expect(measure).to_be_visible()
    no_overflow()
    measure.click()
    expect(button("Repetir mi prueba")).to_have_attribute("aria-pressed", "true")
    expect(field("jarBefore")).to_be_focused()
    expect(field("target")).to_have_value("1000")
    field("food").fill("200")
    field("jarBefore").fill("150")
    expect(result).to_have_count(0)
    field("jarAfter").fill("148")
    expect(used).to_have_text("Mezcla usada: 2 g")
    expect(result).to_have_text("Mezcla total estimada: 10 g.")
    no_overflow()
    page.keyboard.press("Escape")
    dose_button.click()
    expect(field("jarAfter")).to_have_value("148")
    expect(result).to_contain_text("10 g")
    for invalid in ("", "150", "151", "49", "0", "2.333", "100001", "abc"):
        field("jarAfter").fill(invalid)
        expect(used).to_be_empty()
        expect(result).to_have_count(0)
        if invalid:
            expect(field("jarAfter")).to_have_attribute("aria-invalid", "true")
        if invalid == "150":
            expect(kitchen).to_contain_text("No añadas más mezcla")
        no_overflow()
    field("jarBefore").fill("150,10")
    field("jarAfter").fill("148.85")
    expect(used).to_have_text("Mezcla usada: 1.25 g")
    expect(result).to_contain_text("6.25 g")
    button("Ingresar mezcla usada").click()
    expect(field("blend")).to_have_value("1.25")
    expect(field("blend")).to_be_focused()
    expect(result).to_contain_text("6.25 g")
    button("Primera vez").click()
    kitchen.get_by_role("combobox", name="Alimento", exact=True).select_option("mariscos")
    expect(measure).to_have_count(0)
    kitchen.locator("select[name=shellfish]").select_option("otro")
    expect(kitchen).to_contain_text("No usamos la dosis del camarón")
    # Move on as soon as the fields mount. A deferred autofocus must not
    # steal the second reading and concatenate both weights (150148).
    assert measure.evaluate("""async button => {
        const panel = button.closest('.lab-kitchen');
        button.click();
        await Promise.resolve();
        const after = panel.querySelector('[name=jarAfter]');
        const initial = document.activeElement.name;
        after.focus();
        await new Promise(resolve => requestAnimationFrame(resolve));
        return [initial, document.activeElement.name];
    }""") == ["jarBefore", "jarAfter"]
    expect(field("food")).to_have_value("")
    expect(field("jarBefore")).to_have_value("")
    expect(field("target")).to_have_value("1000")
    field("jarBefore").fill("150")
    field("jarAfter").fill("148")
    field("food").fill("200")
    expect(result).to_contain_text("10 g")
    kitchen.get_by_role("checkbox").check()
    expect(result).to_contain_text("La guía es para producto crudo sin sazonar")
    expect(result).not_to_contain_text("10 g")
    button("Primera vez").click()
    expect(measure).to_have_count(0)
    button("Limpiar datos").click()
    expect(field("target")).to_have_value("")
    button("Repetir mi prueba").click()
    expect(field("blend")).to_have_value("")
    expect(field("food")).to_have_value("")
    assert not errors, errors
    page.close()


def check_recipe(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 760})
    page.goto(BASE_URL + "/#laboratorio")
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="Receta de partida", exact=True).select_option("103")
    lab.locator(".mix-preferences summary").click()
    lab.get_by_role("checkbox", name="Sin sal", exact=True).check()
    lab.get_by_role("button", name="Calcular dosis", exact=True).click()
    kitchen = page.locator(".lab-kitchen")
    kitchen.locator("input[name=target]").fill("1800")
    expect(kitchen.locator(".lab-kitchen-result")).to_contain_text("Prueba en una porción")
    kitchen.get_by_role("button", name="Medir con el frasco", exact=True).click()
    expect(kitchen.locator("input[name=jarBefore]")).to_be_focused()
    for name, weight in (("jarBefore", "160"), ("jarAfter", "155"), ("food", "500")):
        kitchen.locator(f"input[name={name}]").fill(weight)
    expect(kitchen.locator(".lab-kitchen-result")).to_contain_text("18 g")
    page.keyboard.press("Escape")
    lab.get_by_role("button", name="Usar en mi receta", exact=True).click()
    mix = page.locator("dialog.product-sheet[open] .recipe-lab-mix")
    for medium in ("screen", "print"):
        page.emulate_media(media=medium)
        expect(mix).to_contain_text("Según tu prueba: 18 g de mezcla para 1,800 g")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**browser_launch_options())
        for width in (320, 1280):
            check_guide(browser, width)
            check_recipe(browser, width)
            print(f"PASS: jar readings, scaling, invalidation, seafood guard, recipe and print at {width}px")
        browser.close()
