"""Isolated contexts: corrupt/denied storage must never crash the public portal."""
from browser_test_options import browser_launch_options
from playwright.sync_api import sync_playwright, expect
import os

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(**browser_launch_options())
    scenarios = [
        "localStorage.setItem('lumbre.fire-planner.presets.v1', '[{}]')",
        "sessionStorage.setItem('lumbre.ingredient-lab.session-blends.v1', '[{\"id\":\"SES-001\",\"title\":\"test\",\"protocol\":{\"firma\":\"test\"}}]')",
        "sessionStorage.setItem('lumbre.ingredient-lab.editor-draft.v1', '{broken')",
        "localStorage.setItem('lumbre.fire-planner.presets.v1', '{broken')",
        "Storage.prototype.getItem = () => { throw new DOMException('Denied', 'SecurityError'); }",
        "Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); }",
    ]
    for scenario in scenarios:
        context = browser.new_context()
        context.add_init_script(scenario)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE_URL + "/#planificador-avanzado")
        editor = page.get_by_test_id("fire-planner")
        editor.get_by_role("button", name="Comida directa", exact=False).click()
        expect(editor.get_by_role("region", name="Plan de fuego", exact=True)).to_be_visible()
        if "setItem =" in scenario:
            editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()
            editor.get_by_label("Nombre del plan", exact=True).fill("Prueba sin espacio")
            editor.get_by_role("button", name="Guardar plan", exact=True).click()
            expect(editor.get_by_role("status").filter(has_text="No se pudo guardar")).to_be_visible()
            expect(editor.get_by_test_id("fire-presets").locator("article")).to_have_count(0)
        # Exercise storage recovery after the deferred laboratory mounts too.
        page.get_by_role("navigation", name="Navegación principal", exact=True).get_by_role(
            "link", name="Blend Creator", exact=True
        ).click()
        expect(page.get_by_role("searchbox", name="Buscar componente", exact=True)).to_be_visible()
        if "setItem =" in scenario or "getItem =" in scenario:
            expect(page.get_by_text("El navegador no permite conservar el borrador en esta pestaña.", exact=False)).to_be_visible()
            page.get_by_label("Nombre de tu blend", exact=True).fill("Borrador sin permisos")
            expect(page.get_by_label("Nombre de tu blend", exact=True)).to_have_value("Borrador sin permisos")
        assert not errors, errors
        context.close()
    browser.close()
print("PASS: corrupt storage, denied reads and quota failures")
