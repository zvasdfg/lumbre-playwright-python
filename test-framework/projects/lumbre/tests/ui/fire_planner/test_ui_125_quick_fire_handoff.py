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


@pytest.mark.case("UI-125", "Opening the advanced editor carries the selected equipment and one reference batch")
@pytest.mark.parametrize("selection,equipment,fuel,verify", [
    ("offset", "offset", "lena", False),
    ("kamado", "kamado", "carbon", True),
    ("gas_natural", "gas", "gas_natural", True),
    ("kettle", "kettle", "briquetas", False),
])
def test_handoff_preserves_quick_setup(page, app_url, selection, equipment, fuel, verify):
    quick = large_rib_batch(page, app_url)
    quick.get_by_label("Equipo", exact=True).select_option(selection)
    if verify:
        quick.get_by_role("checkbox").check()
    quick.get_by_role("link", name=TRANSFER_TEXT, exact=True).click()
    expect(page).to_have_url(re.compile(r"#planificador-avanzado$"))
    editor = page.get_by_test_id("fire-planner")
    expect(editor.get_by_text("Punto de partida del calculador cargado.", exact=False)).to_be_visible()
    expect(editor.get_by_label("Equipo", exact=True)).to_have_value(equipment)
    expect(editor.get_by_label("Combustible principal", exact=True)).to_have_value(fuel)
    expect(editor.get_by_label("Objetivo de cocción", exact=True)).to_have_value("ahumar")
    expect(editor.get_by_label("Tipo de cocción", exact=True)).to_have_value("indirecto")
    expect(editor.get_by_label("Horas de cocción", exact=True)).to_have_value("5")
    expect(editor.get_by_label("Temperatura de trabajo", exact=True)).to_have_value("125")
    expect(editor.get_by_role("status", name="Plan de fuego listo")).to_have_count(0)
    for field in editor.locator("input[name=capabilityVerified], input[name=smokeVerified]").all():
        expect(field).to_be_checked()
    assert page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY) is None
