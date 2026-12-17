"""A missing recipe chunk must not strand a user below the footer or erase the draft."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options


BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")


def check_missing_sheet(page):
    chunk = "**/recipe-sheet-*.js*"
    page.route(chunk, lambda route: route.fulfill(status=404, body="Missing asset"))
    page.goto(BASE_URL + "/#laboratorio")
    lab = page.locator(".lab-designer")
    preset = lab.get_by_role("combobox", name="Receta de partida", exact=True)
    preset.select_option("108")
    expect(page.locator("#design-start")).to_be_focused()
    title = lab.get_by_label("Nombre de tu mezcla", exact=True)
    title.fill("Costillar de prueba")
    amounts = lab.locator(".design-recipe td[data-grams]")
    expected = amounts.all_inner_texts()
    assert expected
    apply = lab.get_by_role("button", name="Usar en mi receta", exact=True)
    error = page.get_by_role("dialog", name="No se pudo cargar esta sección")
    close = error.get_by_role("button", name="Cerrar aviso")
    reload_page = error.get_by_role("button", name="Recargar página")
    for escape in (True, False):
        apply.click()
        expect(error.get_by_role("alert")).to_be_in_viewport(ratio=1)
        expect(close).to_be_focused()
        expect(reload_page).to_be_in_viewport(ratio=1)
        if escape:
            page.keyboard.press("Escape")
        else:
            close.click()
        expect(error).to_have_count(0)
        expect(apply).to_be_focused()
        expect(title).to_have_value("Costillar de prueba")
        expect(amounts).to_have_text(expected)

    # Dismissing the error must not poison the unrelated product sheet.
    page.get_by_role("button", name="Ver ficha de Sazonador multiuso", exact=True).click()
    expect(page.get_by_role("dialog", name="Sazonador multiuso", exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    apply.click()
    expect(reload_page).to_be_visible()
    page.unroute(chunk)
    with page.expect_navigation(wait_until="domcontentloaded"):
        reload_page.click()
    expect(preset).to_have_value("108")
    expect(title).to_have_value("Costillar de prueba")
    expect(amounts).to_have_text(expected)
    apply.click()
    expect(page.locator(".recipe-lab-mix")).to_contain_text("Costillar de prueba")
    expect(error).to_have_count(0)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(**browser_launch_options())
    for width, height in ((320, 640), (1280, 800)):
        context = browser.new_context(viewport={"width": width, "height": height})
        try:
            check_missing_sheet(context.new_page())
            print(f"PASS {width}: visible 404, dismissal, focus, product access and draft recovery")
        finally:
            context.close()
    browser.close()
