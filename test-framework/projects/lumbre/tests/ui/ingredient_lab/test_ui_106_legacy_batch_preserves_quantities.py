import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case("UI-106", "Legacy saved batches remain readable without bypassing the current limit")
def test_legacy_batch_is_not_dropped_or_rescaled(lab):
    page = lab.page
    for ingredient in ["sal_mar_gruesa", "pimienta_negra"]:
        lab.add(ingredient)
        lab.set_grams(ingredient, 75)
    lab.save("Lote anterior")
    lab.close_sheet()
    page.evaluate("""() => {
        const key = 'lumbre.ingredient-lab.session-blends.v1';
        const blends = JSON.parse(sessionStorage.getItem(key));
        blends[0].draft.amounts = {sal_mar_gruesa: 100, pimienta_negra: 100};
        sessionStorage.setItem(key, JSON.stringify(blends));
    }""")
    page.reload()
    lab.open()
    card = page.get_by_test_id("session-blends").locator("article")
    expect(card).to_have_count(1)
    expect(card).to_contain_text("Lote anterior")
    expect(card).to_contain_text("sal mar gruesa · 100 g")
    expect(card).to_contain_text("pimienta negra · 100 g")
    card.get_by_role("button", name="Crear variante", exact=True).click()
    expect(page.get_by_label("Gramos de sal mar gruesa", exact=True)).to_have_value("100")
    save = page.get_by_role("button", name="Guardar en esta sesión", exact=True)
    expect(save).to_be_disabled()
    for ingredient in ["sal_mar_gruesa", "pimienta_negra"]:
        lab.set_grams(ingredient, 75)
    expect(save).to_be_enabled()
