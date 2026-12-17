import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case("UI-070", "Invalid grams and short aliases block saving, then recover")
@pytest.mark.parametrize("grams", ["", "0", "-1", "201", "50.01", "49.99", "49.999"])
def test_invalid_quantities(page, app_url, grams):
    page.goto(app_url)
    lab = IngredientLab(page)
    lab.open()
    for ingredient in ["sal_kosher", "pimienta_negra"]:
        card = lab.card(ingredient)
        lab.expand(lab.family(card))
        card.get_by_role("button", name="Agregar", exact=True).click()
    lab.set_grams("sal_kosher", 50)
    lab.set_grams("pimienta_negra", 50)
    title = page.get_by_label("Nombre de tu mezcla", exact=True)
    save = page.get_by_role("button", name="Guardar mezcla", exact=True)
    title.fill("AB")
    expect(save).to_be_disabled()
    title.fill("Lote válido")
    expect(save).to_be_enabled()
    salt = page.get_by_label("Gramos de sal kosher", exact=True)
    salt.fill(grams)
    expect(save).to_be_disabled()
    bench = page.locator(".experiment-bench")
    adjust = bench.get_by_role("button", name="Ajustar sabor", exact=True)
    expect(bench.locator("svg.lab-live-radar")).to_have_count(0)
    expect(adjust).to_have_count(0)
    fit = page.get_by_role("button", name="Ajustar a 100 g", exact=True)
    if grams in ("49.99", "50.01"):
        expect(fit).to_be_enabled()
    else:
        expect(fit).to_have_count(0)
    expect(page.get_by_test_id("hypothesis-print-preview")).to_have_count(0)
    salt.fill("50")
    expect(bench.locator("svg.lab-live-radar")).to_have_count(0)
    expect(adjust).to_be_enabled()
    expect(save).to_be_enabled()
    save.click()
    expect(page.get_by_test_id("hypothesis-print-preview")).to_be_visible()
