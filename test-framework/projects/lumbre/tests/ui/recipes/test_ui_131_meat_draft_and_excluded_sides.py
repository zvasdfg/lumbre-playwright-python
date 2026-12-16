import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-131", "Incomplete inputs keep their values and show the next action")
def test_meat_editing_recovers_context(portal):
    page = portal
    page.goto(page.url.split("#")[0] + "#carne")
    panel = page.locator("#carne")
    people = panel.get_by_label("Personas", exact=True)
    people.fill("0")
    expect(people).to_have_value("0")
    expect(people).to_have_attribute("aria-invalid", "true")
    expect(panel.get_by_role("button", name="Calcular combustible", exact=True)).to_be_disabled()
    page.goto(page.url.split("#")[0] + "#carne")
    people.fill("8")
    portion = panel.locator(".meat-portion-control")
    portion.locator("summary").click()
    field = portion.get_by_label("Gramos cocidos por persona")
    field.fill("1")
    portion.locator("summary").click()
    expect(panel.locator("#meat-portion-error")).to_be_visible()
    portion.locator("summary").click()
    field.fill("180")
    preparation = panel.get_by_label("Preparación", exact=True)
    preparation.select_option("costilla-cerdo")
    expect(field).to_have_value("")
    preparation.select_option("res-sin-hueso")
    expect(field).to_have_value("180")
    panel.get_by_label("Incluir acompañamientos", exact=True).uncheck()
    expect(panel.locator(".meat-sides")).to_contain_text("No incluidos en la lista de compra.")
    expect(panel.locator(".meat-sides li strong")).to_have_count(0)

    preparation.select_option("res-molida")
    people.fill("7")
    panel.get_by_label("Incluir acompañamientos", exact=True).check()
    summary = panel.locator(".meat-purchase-summary")
    fuel = panel.get_by_role("button", name="Calcular combustible", exact=True)
    actions = panel.get_by_role("button", name=re.compile(r"^(Copiar|Imprimir) lista$"))
    planner = page.get_by_test_id("quick-fire-planner")
    field.fill("250")
    for draft in ("1e", "-", "2e-", "150.5"):
        # Typed partial numbers and a true deletion both expose value="" in the DOM.
        field.fill("")
        field.press_sequentially(draft)
        expect(field).to_have_attribute("aria-invalid", "true")
        field.press("Tab")
        expect(field).to_have_attribute("aria-invalid", "true")
        expect(summary).to_contain_text("Revisa la porción")
        expect(actions).to_have_count(0)
        expect(fuel).to_be_disabled()
        expect(planner).to_contain_text("El cálculo de compra quedó incompleto.")
        expect(planner).not_to_contain_text("Compra para 7 personas")
        if draft == "1e":
            panel.get_by_role("button", name="Ver receta", exact=True).click()
            recipe = page.get_by_role("dialog", name="Hamburguesas", exact=True)
            expect(recipe).to_contain_text("Planea esta receta")
            expect(recipe).not_to_contain_text("Compra sugerida:")
            recipe.get_by_role("button", name="Calcular carne para esta receta").click()
        field.fill("250")
        expect(summary).to_contain_text("2.55 kg")
        expect(actions).to_have_count(2)
        expect(fuel).to_be_enabled()
        expect(planner).to_contain_text("Compra para 7 personas: 2.55 kg")

    field.fill("")
    field.press_sequentially("-")
    field.press("Backspace")
    expect(field).to_have_attribute("aria-invalid", "false")
    expect(summary).to_contain_text("1.05 kg")
    field.press_sequentially("2e-")
    portion.get_by_role("button", name=re.compile("^Sugerida")).click()
    expect(field).to_have_value("")
    assert field.evaluate("input => input.validity.valid")
    expect(summary).to_contain_text("1.05 kg")
