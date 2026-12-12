import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case("UI-020", "A saved blend requires at least two ingredients")
def test_formula_requires_two_ingredients(lab, test_log):
    save = lab.page.get_by_role("button", name="Guardar en esta sesión", exact=True)
    bench = lab.page.locator(".experiment-bench")
    with test_log.step("Give the blend a valid alias and check the empty boundary"):
        lab.page.get_by_label("Nombre de tu blend", exact=True).fill("Prueba mínima")
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Agrega ingredientes para empezar.")
    with test_log.step("One ingredient is insufficient"):
        lab.add("sal_kosher")
        lab.set_grams("sal_kosher", 20)
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Agrega al menos otro ingrediente.")
    with test_log.step("A second ingredient completes the minimum"):
        lab.add("pimienta_negra")
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Anota una cantidad mayor que cero para cada ingrediente.")
        lab.set_grams("pimienta_negra", 30)
        expect(save).to_be_enabled()
        expect(bench).to_contain_text("Lote: 50 / 150 g")
    with test_log.step("Show both total and required reduction when the cap is exceeded"):
        lab.set_grams("pimienta_negra", 135)
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Lote: 155 / 150 g. Reduce 5 g para guardar.")
