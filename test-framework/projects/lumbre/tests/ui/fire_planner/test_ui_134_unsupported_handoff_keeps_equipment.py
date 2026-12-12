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


@pytest.mark.case("UI-134", "Unsupported ovens do not import settings for a different type of cooker")
def test_electric_oven_does_not_link_to_other_cooker(page, app_url):
    quick = large_rib_batch(page, app_url)
    quick.get_by_label("Equipo", exact=True).select_option("horno_electrico")
    expect(quick.get_by_role("link", name=TRANSFER_TEXT, exact=True)).to_have_count(0)
    quick.get_by_label("Cómo preparar el costillar", exact=True).select_option("hornear")
    expect(quick.get_by_text("No necesitas combustible", exact=True)).to_be_visible()
    expect(quick.get_by_text("El planificador avanzado no calcula hornos eléctricos.", exact=False)).to_be_visible()
    expect(quick.get_by_role("link", name=TRANSFER_TEXT, exact=True)).to_have_count(0)
