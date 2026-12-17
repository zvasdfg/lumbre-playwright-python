"""Guided blends, reversible A/B changes and local tasting notes on the static portal."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")
A, B = "Mezcla para pollo", "Pollo · Otra prueba"
DRAFT = "Ajuste sin guardar"
NOTE = "Para la próxima prueba, comparar con la versión dulce."


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def open_lab(context, errors):
    page = context.new_page()
    page.set_default_timeout(6500)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE_URL + "/#laboratorio")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    expect(page.get_by_role("region", name="Diseñador de sazonadores", exact=True)).to_be_visible()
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


def save(page, title):
    page.get_by_label("Nombre de tu mezcla", exact=True).fill(title)
    button(page, "Guardar mezcla").click()
    sheet = page.get_by_test_id("hypothesis-print-preview")
    expect(sheet.get_by_role("heading", name=title, exact=True)).to_be_visible()
    expect(sheet).to_contain_text("Guardada en este navegador")
    expect(sheet).not_to_contain_text("Borrador")
    expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
    expect(sheet.locator(".lab-sheet-goals tbody tr")).to_have_count(10)
    expect(sheet.locator(".lab-live-radar")).to_have_count(2)
    button(sheet, "Cerrar ficha técnica").click()
    expect(sheet).to_have_count(0)
    expect(card(page, title)).to_have_count(1)


def check_journal(panel):
    entry = panel.locator(".lab-tasting")
    expect(entry).to_have_count(1)
    expect(entry.get_by_role("heading")).to_have_text("Alitas de prueba")
    expect(entry).to_contain_text(NOTE)
    expect(entry).to_contain_text("¿Repetir? Con ajustes")


def run(context):
    errors = []
    page = open_lab(context, errors)
    panel = page.locator(".lab-designer")
    food = panel.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True)
    heat = panel.get_by_label("Tipo de fuego", exact=True)
    title = panel.get_by_label("Nombre de tu mezcla", exact=True)
    food.select_option("mariscos")
    panel.get_by_label("Mi báscula").select_option("0.1")
    button(panel, "Usar ejemplo").click()
    button(panel, "Calcular dosis").click()
    dose = dialog(page, "¿Cuánta mezcla usar?")
    expect(dose.get_by_role("combobox", name="Alimento", exact=True)).to_have_value("mariscos")
    dose.locator("input[name=target]").fill("750")
    expect(dose.locator(".lab-kitchen-result")).to_have_count(0)
    dose.get_by_role("combobox", name="Tipo de marisco", exact=True).select_option("camaron")
    expect(dose.locator(".lab-kitchen-result strong")).to_have_text("3.7 g de mezcla")
    button(dose, "Cerrar").click()
    button(panel, "Deshacer").click()
    food.select_option("pollo")
    button(panel, "Usar ejemplo").click()
    heat.select_option("indirecto")
    save(page, A)
    # Change an independent goal and explicitly add one ingredient.
    panel.locator(".mix-preferences summary").click()
    panel.get_by_label("Buscar ingrediente para excluir").fill("levadura")
    panel.get_by_role("button", name="Excluir levadura nutricional").click()
    panel.locator(".mix-preferences summary").click()
    panel.get_by_role("slider", name="Dulce", exact=True).press("End")
    panel.locator(".design-search summary").click()
    panel.get_by_label("Buscar ingrediente", exact=True).fill("paprika dulce")
    button(panel, "Agregar paprika dulce").click()
    panel.locator(".design-search summary").click()
    save(page, B)

    library = page.locator(".session-blend-library")
    expect(library.locator(".session-blend-card")).to_have_count(2)
    button(library, "Comparar mezclas").click()
    comparison = dialog(page, "Comparar mezclas")
    left = comparison.get_by_role("combobox", name="Versión A", exact=True)
    right = comparison.get_by_role("combobox", name="Versión B", exact=True)
    expect(left).to_have_value("SES-001")
    expect(right).to_have_value("SES-002")
    expect(comparison.locator(".lab-comparison-traits tbody tr")).to_have_count(10)
    expect(comparison.locator(".lab-comparison-grams")).to_contain_text("paprika dulce")
    left.select_option("SES-002")
    expect(right).to_have_value("SES-001")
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
    panel.get_by_role("slider", name="Umami", exact=True).press("End")
    before = panel.locator("td[data-grams]").all_inner_texts()
    for action in ("Cancelar", "Conservar y continuar"):
        button(card(page, A), "Crear variante").click()
        confirm = dialog(page, "¿Cambiar de mezcla?")
        expect(confirm).to_contain_text(DRAFT)
        button(confirm, action).click()
        expect(confirm).to_have_count(0)
        if action == "Cancelar":
            expect(title).to_have_value(DRAFT)
            assert panel.locator("td[data-grams]").all_inner_texts() == before
    expect(title).to_have_value(A + " · variante")
    expect(panel.locator(".design-recipe")).not_to_contain_text("paprika dulce")
    button(page, "Recuperar borrador").click()
    expect(title).to_have_value(DRAFT)
    expect(heat).to_have_value("directo")
    assert panel.locator("td[data-grams]").all_inner_texts() == before
    other = open_lab(context, errors)
    expect(other.get_by_label("Nombre de tu mezcla", exact=True)).to_have_value(DRAFT)
    expect(other.get_by_label("Mi báscula")).to_have_value("0.1")
    expect(other.locator(".mix-banned")).to_contain_text("levadura nutricional")
    expect(other.get_by_role("slider", name="Umami", exact=True)).to_have_value("5")
    assert other.locator("td[data-grams]").all_inner_texts() == before
    expect(other.locator(".session-blend-card")).to_have_count(2)
    expect(card(other, A)).to_contain_text("paprika ahumada · 28 g")
    expect(card(other, B)).to_contain_text("paprika dulce")
    expect(button(card(other, B), "Bitácora (0)")).to_be_visible()
    button(card(other, A), "Bitácora (1)").click()
    check_journal(dialog(other, "Bitácora de pruebas"))
    assert not errors, errors


def check_tools(context):
    errors = []
    page = open_lab(context, errors)
    page.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True).select_option("vegetales")
    heat = page.get_by_label("Tipo de fuego", exact=True)
    button(page, "Usar ejemplo").click()
    values = page.locator(".design-recipe td[data-grams]").all_inner_texts()
    button(page, "Calcular dosis").click()
    use = dialog(page, "¿Cuánta mezcla usar?")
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
    button(page, "Calcular dosis").click()
    expect(use.locator("input[name=blend]")).to_have_value("2,5")
    button(use, "Cerrar").click()
    expect(button(page, "Escalar mezcla")).to_have_count(0)
    assert page.locator(".design-recipe td[data-grams]").all_inner_texts() == values
    heat.select_option("indirecto")
    button(page, "Calcular dosis").click()
    expect(use).to_contain_text("Primera prueba a fuego indirecto")
    expect(use.locator("input[name=blend]")).to_have_count(0)
    button(use, "Cerrar").click()
    assert not errors, errors


def check_recipe_tuning(context):
    errors = []
    page = open_lab(context, errors)
    panel = page.locator(".lab-designer")
    picker = panel.get_by_role("combobox", name="Receta de partida", exact=True)
    expect(picker.locator("option")).to_have_count(15)  # 14 recipes + free design
    picker.select_option("108")
    expect(panel.locator(".live-baseline")).to_have_count(2)
    sweet = panel.get_by_role("slider", name="Dulce", exact=True)
    sweet.press("Home")
    for _ in range(9):
        sweet.press("ArrowRight")
    expect(sweet).to_have_value("0.9")
    salt = panel.get_by_role("slider", name="Salado", exact=True)
    assert abs(float(salt.input_value()) - float(salt.get_attribute("data-score"))) <= .055
    amounts = panel.locator(".design-recipe td[data-grams]").all_inner_texts()
    assert 1 < float(amounts[0].split()[0]) < 50
    button(panel, "Volver a la receta").click()
    recipe = page.get_by_role("dialog")
    expect(recipe.locator("#recipe-sheet-title")).to_contain_text("Costillar de cerdo")
    expect(recipe.locator(".recipe-lab-mix")).to_contain_text("no es la dosis")
    page.emulate_media(media="print")
    expect(recipe.locator(".recipe-lab-mix")).to_be_visible()
    for amount in amounts:
        expect(recipe.locator(".recipe-lab-mix")).to_contain_text(amount + " de ")
    page.emulate_media(media="screen")
    button(recipe, "Volver al Laboratorio").click()
    expect(panel.locator(".design-recipe td[data-grams]")).to_have_text(amounts)
    button(panel, "Guardar mezcla").click()
    sheet = page.get_by_test_id("hypothesis-print-preview")
    expect(sheet.locator(".live-baseline")).to_have_count(2)
    tables = sheet.locator(".lab-sheet-goals")
    expect(tables).to_have_count(2)
    for table in tables.all():
        expect(table.locator("thead th")).to_have_text(["Rasgo", "Base", "Objetivo", "Mezcla"])
        assert table.evaluate("e => e.getBoundingClientRect().right <= innerWidth + 1")
    page.emulate_media(media="print")
    for table in tables.all():
        expect(table).to_be_visible()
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
            check_recipe_tuning(context)
            print(f"PASS {width}: recipe tuning, return, saved comparison and print", flush=True)
        finally:
            context.close()
        context = browser.new_context(viewport={"width": width, "height": height})
        try:
            check_tools(context)
            print(f"PASS {width}: personal ratio, fixed batch and fire", flush=True)
        finally:
            context.close()
    browser.close()
