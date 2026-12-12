import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.laboratory, pytest.mark.accessibility]


@pytest.mark.case("UI-108", "Grams appear in the selected card and remain editable when filtered")
def test_quantity_editor_follows_selection(portal):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    lab = IngredientLab(page)
    lab.open()
    area = page.locator("#laboratorio")
    expect(area.get_by_role("heading", name="Blend Creator", exact=True)).to_be_visible()
    search = area.get_by_role("searchbox", name="Buscar componente", exact=True)
    search.fill("sal kosher")
    card = lab.card("sal_kosher")
    card.get_by_role("button", name="Agregar", exact=True).press("Enter")
    grams = area.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)
    expect(grams).to_have_count(1)
    expect(card.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)).to_be_focused()
    expect(grams).to_be_in_viewport(ratio=1)
    assert grams.evaluate("""el => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
    }""")
    expect(grams).to_have_value("")
    grams.fill("10")

    search.fill("pimienta")
    expect(card).to_have_count(0)
    area.get_by_role("button", name="Ver mi mezcla (1)", exact=True).click()
    expect(area.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    selected = area.get_by_role("list", name="Componentes seleccionados", exact=True)
    expect(selected.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)).to_have_value("10")
    expect(grams).to_have_count(1)
    grams.fill("12.5")

    area.get_by_role("button", name="Volver a ingredientes", exact=True).click()
    expect(search).to_be_focused()
    search.fill("sal kosher")
    expect(card.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)).to_have_value("12.5")
    expect(grams).to_have_count(1)
