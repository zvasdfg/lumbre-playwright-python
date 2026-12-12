import re

import pytest
from playwright.sync_api import expect


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.planner]

TRANSFER_TEXT = "ajusta la duración en el planificador avanzado"
STORAGE_KEY = "lumbre.fire-planner.presets.v1"


def large_rib_batch(page, app_url):
    page.goto(app_url.rstrip("/") + "/#carne")
    meat = page.locator("#carne .meat-calculator")
    meat.get_by_label("Preparación", exact=True).select_option("costilla-cerdo")
    meat.get_by_label("Personas", exact=True).fill("30")
    meat.get_by_role("button", name="Calcular combustible", exact=True).click()
    quick = page.get_by_test_id("quick-fire-planner")
    expect(quick.get_by_label("Cómo preparar el costillar", exact=True)).to_have_value("ahumar")
    return quick


@pytest.mark.case("UI-135", "An unconfirmed setup still requires the exact equipment verification")
def test_handoff_does_not_confirm_model_on_behalf_of_user(page, app_url):
    quick = large_rib_batch(page, app_url)
    quick.get_by_label("Equipo", exact=True).select_option("kamado")
    expect(quick.get_by_text("Confirma el montaje", exact=True)).to_be_visible()
    quick.get_by_role("link", name=TRANSFER_TEXT, exact=True).click()
    editor = page.get_by_test_id("fire-planner")
    expect(editor.get_by_label("Equipo", exact=True)).to_have_value("kamado")
    expect(editor.locator("input[name=capabilityVerified]")).not_to_be_checked()
    editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()
    expect(editor.get_by_role("alert")).to_contain_text("Confirma la capacidad del modelo")
    expect(editor.get_by_role("status", name="Plan de fuego listo")).to_have_count(0)
