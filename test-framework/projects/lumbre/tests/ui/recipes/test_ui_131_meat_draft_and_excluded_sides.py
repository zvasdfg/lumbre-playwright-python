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
