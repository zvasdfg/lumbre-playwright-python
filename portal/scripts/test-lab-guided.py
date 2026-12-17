"""Guided blends, reversible A/B changes and local tasting notes on the static portal."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")
A, B = "Mezcla para pollo", "Pollo · Dulce"
DRAFT = "Ajuste sin guardar"
NOTE = "Para la próxima prueba, comparar con la versión dulce."


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def open_lab(context, errors):
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE_URL + "/#laboratorio")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    expect(page.get_by_role("region", name="Guía para crear un sazonador", exact=True)).to_be_visible()
    return page


def dialog(page, name):
    panel = page.get_by_role("dialog", name=name, exact=True)
    expect(panel).to_be_visible()
    assert panel.evaluate("el => el.contains(document.activeElement)"), name
    return panel


def card(page, name):
    return page.locator(".session-blend-card").filter(
        has=page.get_by_role("heading", name=name, exact=True)
    )


def grams(page, name):
    return page.locator(".selected-ingredients").get_by_role(
        "spinbutton", name=f"Gramos de {name}", exact=True
    )


def save(page, title):
    page.get_by_label("Nombre de tu mezcla", exact=True).fill(title)
    button(page, "Guardar mezcla").click()
    sheet = page.get_by_test_id("hypothesis-print-preview")
    expect(sheet.get_by_role("heading", name=title, exact=True)).to_be_visible()
    expect(sheet).to_contain_text("Guardada en este navegador")
    expect(sheet).not_to_contain_text("Borrador")
    expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
    button(sheet, "Cerrar ficha técnica").click()
    expect(sheet).to_have_count(0)
    expect(card(page, title)).to_have_count(1)


def check_comparison(panel):
    comparison = panel.get_by_role("region", name="Diferencias entre A y B", exact=True)
    expect(comparison.locator(".lab-comparison-traits tbody tr")).to_have_count(10)
    # Paprika contributes 4 × 28 / 100 to smoke in A; the other two ingredients contribute zero.
    expect(comparison.locator('[data-axis="ahumado"] td')).to_have_text(["1.12", "0", "−1.12"])
    expect(comparison.get_by_role("status")).to_contain_text("la nota ahumada baja")
    weights = comparison.get_by_role("table", name="Ingredientes en gramos", exact=True)
    expect(weights.locator('[data-ingredient-id="paprika_ahumada"] td')).to_have_text(["28", "0", "−28"])
    expect(weights.locator('[data-ingredient-id="paprika_dulce"] td')).to_have_text(["0", "28", "+28"])
    expect(weights.locator("tfoot td")).to_have_text(["100", "100", "0"])
    assert panel.locator(".lab-dialog-content").evaluate("el => el.scrollWidth <= el.clientWidth + 1")


def check_journal(panel):
    entry = panel.locator(".lab-tasting")
    expect(entry).to_have_count(1)
    expect(entry.get_by_role("heading")).to_have_text("Alitas de prueba")
    expect(entry).to_contain_text(NOTE)
    expect(entry).to_contain_text("¿Repetir? Con ajustes")


def check_tools(context):
    errors = []
    page = open_lab(context, errors)
    guide = page.locator(".lab-guide")
    guide.get_by_role("combobox", name="¿Qué vas a cocinar?").select_option("vegetales")
    expect(guide.get_by_role("slider", name="Cítrico", exact=True)).to_have_attribute("data-score", "1.4")
    button(guide, "Usar esta mezcla").click()
    heat = page.get_by_label("Tipo de fuego", exact=True)
    expect(heat).to_have_value("directo")
    focus = page.locator(".lab-focus-readout")
    expect(focus).to_contain_text("Cítrico · 1.4/5")
    lemon = page.locator("#lab-bench-grams-cascara_limon")
    lemon.fill("40")
    expect(button(page, "Guardar mezcla")).to_be_disabled()
    button(page, "Ajustar a 100 g").click()
    expect(focus).to_contain_text("1.4 → 2/5")
    expect(focus).to_contain_text("Sal: de 60 % a 50 %")
    page.get_by_label("Nombre de tu mezcla", exact=True).fill("Prueba con limón")
    page.reload()
    expect(focus).to_contain_text("1.4 → 2/5")
    button(page, "Ajustar sabor").click()
    adjust = dialog(page, "Ajustar sabor")
    expect(adjust.get_by_role("slider", name="Cítrico", exact=True)).to_have_attribute("data-score", "2")
    tastes = button(adjust, "Sabores")
    if tastes.is_visible():
        tastes.click()
    salt = adjust.get_by_role("slider", name="Salado", exact=True)
    expect(salt).to_have_attribute("data-score", "2.5")
    salt.press("ArrowLeft")
    salt_score = float(salt.get_attribute("data-score"))
    assert 0 < salt_score < 2.5
    button(adjust, "Aplicar ajuste").click()
    expect(focus).to_contain_text("Salado")
    # The calculated weight, not the relative level, determines salinity.
    assert abs(float(grams(page, "sal kosher").input_value()) - 20 * salt_score) <= .101
    button(page, "Deshacer cambio").click()
    expect(grams(page, "sal kosher")).to_have_value("50")
    expect(lemon).to_have_value("33.33")
    button(page, "Cómo usarla").click()
    use = dialog(page, "¿Cuánta mezcla usar?")
    expect(use).to_contain_text("Primera prueba a fuego directo")
    expect(use.get_by_role("combobox", name="Alimento", exact=True)).to_have_value("vegetales")
    button(use, "Repetir mi prueba").click()
    expect(use.locator("input[name=blend]")).to_have_value("")
    expect(use.get_by_role("button", name="Escalar a")).to_have_count(0)
    # Synthetic weights for arithmetic only, not a seasoning recommendation.
    for name, value in (("blend", "2,5"), ("food", "100"), ("target", "18000")):
        use.locator(f"input[name={name}]").fill(value)
    expect(use).to_contain_text("4,000 g de alimento")
    expect(use).to_contain_text("450 g")
    expect(use).to_contain_text("No alcanza un solo lote de 100 g")
    page.keyboard.press("Escape")
    button(page, "Cómo usarla").click()
    expect(use.locator("input[name=blend]")).to_have_value("2,5")
    button(use, "Cerrar").click()
    expect(button(page, "Escalar mezcla")).to_have_count(0)
    expect(grams(page, "sal kosher")).to_have_value("50")
    expect(lemon).to_have_value("33.33")
    expect(grams(page, "comino")).to_have_value("16.67")
    expect(page.locator(".lab-bench-save")).to_contain_text("100 / 100 g")
    heat.select_option("indirecto")
    button(page, "Cómo usarla").click()
    expect(use).to_contain_text("Primera prueba a fuego indirecto")
    expect(use.locator("input[name=blend]")).to_have_count(0)
    button(use, "Cerrar").click()
    assert not errors, errors


def run(context):
    errors = []
    page = open_lab(context, errors)
    guide = page.get_by_role("region", name="Guía para crear un sazonador", exact=True)
    title = page.get_by_label("Nombre de tu mezcla", exact=True)
    heat = page.get_by_label("Tipo de fuego", exact=True)
    button(guide, "Crear desde cero").click()
    expect(page.get_by_role("searchbox", name="Buscar componente", exact=True)).to_be_focused()
    # From a preview, a dose should not require replacing or saving a draft.
    guide.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True).select_option("mariscos")
    guide.get_by_label("Mi báscula").select_option("0.1")
    button(guide, "Calcular dosis").click()
    dose = dialog(page, "¿Cuánta mezcla usar?")
    expect(dose.get_by_role("combobox", name="Alimento", exact=True)).to_have_value("mariscos")
    dose.locator("input[name=target]").fill("750")
    expect(dose.locator(".lab-kitchen-result")).to_have_count(0)
    dose.get_by_role("combobox", name="Tipo de marisco", exact=True).select_option("camaron")
    expect(dose.locator(".lab-kitchen-result strong")).to_have_text("3.7 g de mezcla")
    button(dose, "Cerrar").click()
    expect(button(guide, "Calcular dosis")).to_be_focused()
    expect(guide.get_by_label("Mi báscula")).to_have_value("0.1")
    expect(page.locator(".selected-ingredients li")).to_have_count(0)
    guide.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True).select_option("pollo")
    expect(guide.get_by_role("radio")).to_have_count(0)
    expect(guide).to_contain_text("100 g")
    expect(guide.locator("svg.lab-live-radar")).to_have_count(2)
    guide.get_by_role("slider", name="Picante", exact=True).press("ArrowRight")
    button(guide, "Restablecer").click()
    expect(guide.get_by_role("slider", name="Ahumado", exact=True)).to_have_attribute("data-score", "1.12")
    expect(heat).to_have_value("directo")
    heat.select_option("indirecto")
    expect(heat).to_have_value("indirecto")
    expect(guide).to_contain_text("1 g = 1 %")
    expect(page.locator(".selected-ingredients li")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    button(guide, "Usar esta mezcla").click()
    expect(page.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    expect(title).to_have_value(A)
    expect(heat).to_have_value("indirecto")
    expect(page.locator(".lab-focus-readout")).to_contain_text("Ahumado · 1.12/5")
    expect(page.locator(".selected-ingredients li")).to_have_count(3)
    for name, value in (("sal kosher", "43"), ("ajo granulado", "29"), ("paprika ahumada", "28")):
        expect(grams(page, name)).to_have_value(value)
    expect(page.locator(".experiment-bench .lab-radar")).to_have_count(0)
    button(page, "Ajustar sabor").click()
    expect(dialog(page, "Ajustar sabor").locator(".lab-live-radar")).to_have_count(2)
    page.keyboard.press("Escape")
    save(page, A)

    for action in ("Conservar A", "Usar versión B"):
        button(page, "Cambiar un ingrediente").click()
        preview = dialog(page, "Cambiar un ingrediente")
        preview.get_by_role("combobox", name="Ingrediente actual", exact=True).select_option("paprika_ahumada")
        target = preview.get_by_role("combobox", name="Sustituir por", exact=True)
        expect(target.locator('option[value="sal_kosher"]')).to_have_count(0)
        target.select_option("paprika_dulce")
        check_comparison(preview)
        expect(button(preview, action)).to_be_in_viewport(ratio=1)
        button(preview, action).click()
        expect(preview).to_have_count(0)
        if action == "Conservar A":
            expect(title).to_have_value(A)
            expect(grams(page, "paprika ahumada")).to_have_value("28")
            expect(grams(page, "paprika dulce")).to_have_count(0)
    expect(grams(page, "paprika ahumada")).to_have_count(0)
    expect(grams(page, "paprika dulce")).to_have_value("28")
    expect(page.locator(".lab-focus-readout")).to_contain_text("1.12 → 0/5")
    save(page, B)

    library = page.locator(".session-blend-library")
    expect(library.locator(".session-blend-card")).to_have_count(2)
    button(library, "Comparar mezclas").click()
    comparison = dialog(page, "Comparar mezclas")
    left = comparison.get_by_role("combobox", name="Versión A", exact=True)
    right = comparison.get_by_role("combobox", name="Versión B", exact=True)
    expect(left).to_have_value("SES-001")
    expect(right).to_have_value("SES-002")
    check_comparison(comparison)
    left.select_option("SES-002")
    expect(right).to_have_value("SES-001")
    expect(comparison.locator('[data-axis="ahumado"] td')).to_have_text(["0", "1.12", "+1.12"])
    button(comparison, "Cerrar").click()

    button(card(page, A), "Bitácora (0)").click()
    journal = dialog(page, "Bitácora de pruebas")
    expect(journal.get_by_role("heading", name=A, exact=True)).to_be_visible()
    journal.get_by_label("¿Qué cocinaste?", exact=True).fill("Alitas de prueba")
    journal.get_by_label("¿Cómo quedó y qué cambiarías?", exact=True).fill(NOTE)
    journal.get_by_role("combobox", name="¿La repetirías?", exact=True).select_option(label="Con ajustes")
    button(journal, "Guardar prueba").click()
    expect(journal.get_by_role("status")).to_have_text("Prueba guardada.")
    check_journal(journal)
    button(journal, "Cerrar").click()
    expect(button(card(page, B), "Bitácora (0)")).to_be_visible()

    title.fill(DRAFT)
    heat.select_option("directo")
    grams(page, "paprika dulce").fill("1,25")
    for action in ("Cancelar", "Conservar y continuar"):
        button(card(page, A), "Crear variante").click()
        confirm = dialog(page, "¿Cambiar de mezcla?")
        expect(confirm).to_contain_text(DRAFT)
        button(confirm, action).click()
        expect(confirm).to_have_count(0)
        if action == "Cancelar":
            expect(title).to_have_value(DRAFT)
            expect(grams(page, "paprika dulce")).to_have_value("1,25")
    expect(title).to_have_value(A + " · variante")
    expect(grams(page, "paprika ahumada")).to_have_value("28")
    expect(page.locator(".lab-backup")).to_contain_text(DRAFT)
    button(page, "Recuperar borrador").click()
    expect(title).to_have_value(DRAFT)
    expect(heat).to_have_value("directo")
    expect(grams(page, "paprika dulce")).to_have_value("1,25")

    # A new page in the same browser context shares localStorage, not sessionStorage.
    other = open_lab(context, errors)
    expect(other.get_by_label("Nombre de tu mezcla", exact=True)).to_have_value(DRAFT)
    expect(other.get_by_label("Tipo de fuego", exact=True)).to_have_value("directo")
    expect(grams(other, "paprika dulce")).to_have_value("1,25")
    expect(other.locator(".session-blend-card")).to_have_count(2)
    expect(card(other, A)).to_contain_text("paprika ahumada · 28 g")
    expect(card(other, B)).to_contain_text("paprika dulce · 28 g")
    expect(button(card(other, B), "Bitácora (0)")).to_be_visible()
    button(card(other, A), "Bitácora (1)").click()
    check_journal(dialog(other, "Bitácora de pruebas"))
    assert not errors, errors


def check_preferences(context):
    errors = []
    page = open_lab(context, errors)
    guide = page.locator(".lab-guide")
    guide.get_by_label("¿Qué vas a cocinar?").select_option("pollo")
    guide.get_by_label("Mi báscula").select_option("0.01")
    guide.locator(".mix-preferences summary").click()
    search = guide.get_by_role("searchbox", name="Buscar ingrediente para excluir")
    search.fill("levadura")
    search.press("Enter")
    expect(button(guide, "Permitir levadura nutricional")).to_be_visible()
    guide.locator(".mix-preferences summary").click()
    tastes = button(guide, "Sabores")
    if tastes.is_visible():
        tastes.click()
    button(guide, "Fijar Salado").click()
    slider = guide.get_by_role("slider", name="Umami", exact=True)
    slider.press("End")
    expect(slider).to_have_value("5")
    weighted = slider.get_attribute("data-score")
    expect(guide.locator(".mix-reading").filter(has_text="Umami")).to_contain_text("Nivel 5")
    button(guide, "Usar esta mezcla").click()
    title = "Pollo sin levadura"
    save(page, title)
    other = open_lab(context, errors)
    button(card(other, title), "Crear variante").click()
    expect(other.get_by_label("Nombre de tu mezcla", exact=True)).to_have_value(title + " · variante")
    button(other, "Restricciones").click()
    adjust = dialog(other, "Ajustar sabor")
    expect(adjust.get_by_label("Mi báscula")).to_have_value("0.01")
    expect(button(adjust, "Permitir levadura nutricional")).to_be_visible()
    slider = adjust.get_by_role("slider", name="Umami", exact=True)
    expect(slider).to_have_value("5")
    expect(slider).to_have_attribute("data-score", weighted)
    expect(adjust.locator('tr[data-ingredient-id="levadura_nutricional"]')).to_have_count(0)
    expect(adjust.locator('tr[data-ingredient-id="shiitake_seco"]')).to_have_count(1)
    assert not errors, errors


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(**browser_launch_options())
    for width, height in ((320, 640), (1280, 800)):
        context = browser.new_context(viewport={"width": width, "height": height})
        try:
            run(context)
            print(f"PASS {width}: guided blend, A/B, tasting journal, draft recovery and new tab", flush=True)
        finally:
            context.close()
        context = browser.new_context(viewport={"width": width, "height": height})
        try:
            check_tools(context)
            print(f"PASS {width}: focus + adjustment, undo, personal ratio, fixed batch and fire", flush=True)
        finally:
            context.close()
        context = browser.new_context(viewport={"width": width, "height": height})
        try:
            check_preferences(context)
            print(f"PASS {width}: saved veto, scale and adjustment survive a new tab and variant", flush=True)
        finally:
            context.close()
    browser.close()
