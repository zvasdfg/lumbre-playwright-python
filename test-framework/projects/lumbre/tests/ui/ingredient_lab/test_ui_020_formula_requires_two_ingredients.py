import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case("UI-020", "A saved blend requires at least two ingredients")
def test_formula_requires_two_ingredients(lab, test_log):
    save = lab.page.get_by_role("button", name="Guardar mezcla", exact=True)
    with test_log.step("Ten target values are not a recipe"):
        expect(save).to_have_count(0)
        lab.slider("Salado").press("End")
        expect(lab.rows).to_have_count(0)
        expect(lab.suggestions.first).to_be_visible()
        expect(save).to_have_count(0)
    with test_log.step("One ingredient is provisional, not a batch of pure salt"):
        lab.add("sal_kosher")
        expect(lab.rows).to_have_count(1)
        expect(lab.rows.locator("td[data-grams='100']")).to_have_count(0)
        expect(save).to_have_count(0)
        expect(lab.editor.get_by_role("button", name="Usar ejemplo", exact=True)).to_have_count(0)
    with test_log.step("The second ingredient completes exactly 100 g; undo restores the boundary"):
        lab.add("pimienta_negra")
        lab.page.get_by_label("Nombre de tu mezcla", exact=True).fill("Prueba mínima")
        expect(save).to_be_enabled()
        amounts = lab.weights()
        assert set(amounts) == {"sal_kosher", "pimienta_negra"}
        assert min(amounts.values()) > 0 and sum(amounts.values()) == 100
        expect(lab.editor.locator(".design-recipe input")).to_have_count(0)
        expect(lab.editor.get_by_role("button", name="Escalar mezcla")).to_have_count(0)
        lab.undo()
        expect(save).to_have_count(0)
        expect(lab.rows).to_have_count(1)
        expect(lab.row("sal_kosher")).to_be_visible()
        lab.add("pimienta_negra")
        assert lab.weights() == amounts
        expect(save).to_be_enabled()
