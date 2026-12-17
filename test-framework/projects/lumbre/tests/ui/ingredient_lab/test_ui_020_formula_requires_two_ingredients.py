import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case("UI-020", "A saved blend requires at least two ingredients")
def test_formula_requires_two_ingredients(lab, test_log):
    save = lab.page.get_by_role("button", name="Guardar mezcla", exact=True)
    bench = lab.page.locator(".experiment-bench")
    adjust = bench.get_by_role("button", name="Ajustar sabor", exact=True)
    with test_log.step("Give the blend a valid alias and check the empty boundary"):
        lab.page.get_by_label("Nombre de tu mezcla", exact=True).fill("Prueba mínima")
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Agrega ingredientes para empezar.")
    with test_log.step("One ingredient is insufficient"):
        lab.add("sal_kosher")
        lab.set_grams("sal_kosher", 20)
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Agrega al menos otro ingrediente.")
    with test_log.step("A partial batch cannot be adjusted or saved"):
        lab.add("pimienta_negra")
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Anota una cantidad mayor que cero para cada ingrediente.")
        lab.set_grams("pimienta_negra", 30)
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Lote: 50 / 100 g. Faltan 50 g")
        expect(bench.locator("svg.lab-live-radar")).to_have_count(0)
        expect(adjust).to_have_count(0)
    with test_log.step("Normalize explicitly, undo and recover from an excess of 0.01 g"):
        fit = bench.get_by_role("button", name="Ajustar a 100 g", exact=True)
        fit.click()
        salt = bench.get_by_label("Gramos de sal kosher", exact=True)
        pepper = bench.get_by_label("Gramos de pimienta negra", exact=True)
        expect(salt).to_have_value("40")
        expect(pepper).to_have_value("60")
        expect(save).to_be_enabled()
        expect(adjust).to_be_enabled()
        expect(fit).to_have_count(0)
        expect(bench.get_by_role("button", name="Escalar mezcla")).to_have_count(0)
        bench.get_by_role("button", name="Deshacer cambio", exact=True).click()
        expect(salt).to_have_value("20")
        expect(pepper).to_have_value("30")
        expect(save).to_be_disabled()
        pepper.fill("80,01")
        expect(save).to_be_disabled()
        expect(bench).to_contain_text("Lote: 100.01 / 100 g. Reduce 0.01 g")
        expect(bench.locator("svg.lab-live-radar")).to_have_count(0)
        expect(adjust).to_have_count(0)
        pepper.press("ArrowDown")
        expect(pepper).to_have_value("80")
        expect(bench).to_contain_text("Lote: 100 / 100 g.")
        expect(adjust).to_be_enabled()
        expect(save).to_be_enabled()
