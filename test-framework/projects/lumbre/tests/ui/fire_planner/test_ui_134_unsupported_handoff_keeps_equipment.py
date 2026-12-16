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


@pytest.mark.case("UI-134", "Alternative equipment preserves preparation, weight and method")
def test_electric_oven_does_not_link_to_other_cooker(page, app_url):
    quick = large_rib_batch(page, app_url)
    equipment = quick.get_by_label("Equipo", exact=True)
    variant = quick.get_by_label("Cómo preparar el costillar", exact=True)
    purchase = quick.locator(".quick-fire-note").filter(has_text="Compra para 30 personas:")
    original = purchase.inner_text()
    equipment.select_option("horno_electrico")
    expect(quick.get_by_role("link", name=TRANSFER_TEXT, exact=True)).to_have_count(0)
    alternatives = quick.locator(".quick-fire-alternatives")
    alternatives.locator("summary").click()
    expect(equipment).to_have_value("horno_electrico")
    invalid = alternatives.get_by_role("button", name=re.compile("abierta|eléctrico"))
    expect(invalid).to_have_count(0)
    alternatives.get_by_role("button", name="Kamado · carbón", exact=True).click()
    expect(alternatives).to_have_count(0)
    expect(equipment).to_be_focused()
    expect(equipment).to_have_value("kamado")
    expect(quick.get_by_label("Preparación", exact=True)).to_have_value("costilla-cerdo")
    expect(variant).to_have_value("ahumar")
    expect(purchase).to_have_text(original)
    confirm = quick.get_by_role("checkbox")
    expect(confirm).not_to_be_checked()
    expect(quick.get_by_text("Confirma el montaje", exact=True)).to_be_visible()
    confirm.check()
    expect(quick.locator(".quick-fire-quantity")).to_contain_text("Carbón vegetal")
    equipment.select_option("abierta")
    alternatives.locator("summary").click()
    alternatives.get_by_role("button", name="Kamado · carbón", exact=True).click()
    expect(confirm).not_to_be_checked()

    equipment.select_option("horno_electrico")
    variant.select_option("hornear")
    expect(quick.get_by_text("No necesitas combustible", exact=True)).to_be_visible()
    expect(quick).to_contain_text("El planificador avanzado no calcula hornos eléctricos.")
    expect(quick.get_by_role("link", name=TRANSFER_TEXT, exact=True)).to_have_count(0)
    equipment.select_option("abierta")
    alternatives.locator("summary").click()
    alternatives.get_by_role("button", name="Horno eléctrico", exact=True).click()
    expect(equipment).to_have_value("horno_electrico")
    expect(variant).to_have_value("hornear")
    expect(quick.get_by_text("No necesitas combustible", exact=True)).to_be_visible()

    page.set_viewport_size({"width": 320, "height": 640})
    meat = page.locator("#carne")
    meat.get_by_role("radio", name="Ya tengo la carne", exact=True).check()
    meat.locator("#meat-weight").fill("2.57")
    meat.get_by_role("button", name="Calcular combustible", exact=True).click()
    variant.select_option("ahumar")
    alternatives.locator("summary").click()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(quick).to_contain_text("2.57 kg")
    alternatives.get_by_role("button", name="Kamado · carbón", exact=True).click()
    expect(meat.locator("#meat-weight")).to_have_value("2.57")
    expect(quick).to_contain_text("2.57 kg")
    expect(variant).to_have_value("ahumar")
    expect(confirm).not_to_be_checked()
