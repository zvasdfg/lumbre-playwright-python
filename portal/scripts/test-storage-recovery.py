"""Isolated contexts: corrupt/denied storage must never crash the public portal."""
from browser_test_options import browser_launch_options
from playwright.sync_api import sync_playwright, expect
import os

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")
LOCAL_DENIED = """Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Denied', 'SecurityError'); }
});"""

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(**browser_launch_options())
    scenarios = [
        "localStorage.setItem('lumbre.fire-planner.presets.v1', '[{}]')",
        "sessionStorage.setItem('lumbre.ingredient-lab.session-blends.v1', '[{\"id\":\"SES-001\",\"title\":\"test\",\"protocol\":{\"firma\":\"test\"}}]')",
        "sessionStorage.setItem('lumbre.ingredient-lab.editor-draft.v1', '{broken')",
        "localStorage.setItem('lumbre.ingredient-lab.session-blends.v1', '[{}]')",
        "localStorage.setItem('lumbre.ingredient-lab.editor-draft.v1', '{broken')",
        "localStorage.setItem('lumbre.fire-planner.presets.v1', '{broken')",
        LOCAL_DENIED,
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
            "link", name="Laboratorio", exact=True
        ).click()
        designer = page.get_by_role("region", name="Diseñador de sazonadores", exact=True)
        designer.locator(".design-search summary").click()
        expect(designer.get_by_role("searchbox", name="Buscar ingrediente", exact=True)).to_be_visible()
        designer.get_by_role("button", name="Usar ejemplo", exact=True).click()
        expect(designer.locator(".design-recipe tfoot")).to_contain_text("100 g")
        expect(designer.locator(".mix-row input[data-score]")).to_have_count(10)
        if scenario == LOCAL_DENIED:
            title = page.get_by_label("Nombre de tu mezcla", exact=True)
            expected_grams = designer.locator(".design-recipe tbody").inner_text()
            sliders = designer.locator(".mix-row input[type=range]")
            desired = sliders.evaluate_all("bars => bars.map(bar => bar.value)")
            assert len(desired) == 10 and any(float(value) for value in desired)
            title.fill("Borrador de sesión")
            page.wait_for_function("""() =>
                JSON.parse(sessionStorage.getItem('lumbre.ingredient-lab.editor-draft.v1'))?.title
                    === 'Borrador de sesión'""")
            page.reload()
            expect(title).to_have_value("Borrador de sesión")
            expect(designer.locator(".design-recipe tfoot")).to_contain_text("100 g")
            expect(designer.locator(".mix-row input[data-score]")).to_have_count(10)
            assert designer.locator(".design-recipe tbody").inner_text() == expected_grams
            assert sliders.evaluate_all("bars => bars.map(bar => bar.value)") == desired
        if "setItem =" in scenario or "getItem =" in scenario:
            expect(page.get_by_role("alert").filter(has_text="No se pudo guardar el borrador")).to_be_visible()
            page.get_by_label("Nombre de tu mezcla", exact=True).fill("Borrador sin permisos")
            expect(page.get_by_label("Nombre de tu mezcla", exact=True)).to_have_value("Borrador sin permisos")
        assert not errors, errors
        context.close()
    browser.close()
print("PASS: corrupt storage, session fallback, denied reads and quota failures")
