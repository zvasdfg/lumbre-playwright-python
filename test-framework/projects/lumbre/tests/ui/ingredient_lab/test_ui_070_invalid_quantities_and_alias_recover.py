import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case(
    "UI-070", "Legacy invalid grams require explicit adaptation; short aliases block saving"
)
@pytest.mark.parametrize("grams", ["", "0", "-1", "201", "50.01", "49.99", "49.999"])
def test_invalid_quantities(page, app_url, grams):
    page.goto(app_url)
    lab = IngredientLab(page)
    page.evaluate(
        """grams => localStorage.setItem('lumbre.ingredient-lab.editor-draft.v1', JSON.stringify({
            title: "Borrador anterior", heat: "directo",
            selection: {
                ids: ["sal_kosher", "pimienta_negra"],
                amounts: {sal_kosher: grams ? Number(grams) : null, pimienta_negra: 50},
                typed: {sal_kosher: grams}
            }
        }))""",
        grams,
    )
    page.reload()
    lab.open()
    save = lab.editor.get_by_role("button", name="Guardar mezcla", exact=True)
    adapt = lab.editor.get_by_role("button", name="Adaptar a 100 g", exact=True)
    expect(lab.rows).to_have_count(2)
    expect(lab.row("pimienta_negra")).to_contain_text("50 g")
    expect(lab.row("sal_kosher").get_by_role("button", name="Retirar sal kosher")).to_be_disabled()
    expect(lab.editor.locator(".design-warning")).to_contain_text("borrador")
    expect(lab.editor.locator("td[data-grams]")).to_have_count(0)
    expect(save).to_have_count(0)
    expect(page.get_by_test_id("hypothesis-print-preview")).to_have_count(0)
    adapt.click()
    expect(adapt).to_have_count(0)
    after = lab.weights()
    assert set(after) == {"sal_kosher", "pimienta_negra"}
    assert min(after.values()) > 0 and sum(after.values()) == 100
    lab.undo()
    expect(adapt).to_be_enabled()
    expect(save).to_have_count(0)
    adapt.click()
    assert lab.weights() == after
    title = page.get_by_label("Nombre de tu mezcla", exact=True)
    title.fill("AB")
    expect(save).to_be_disabled()
    title.fill("Lote válido")
    expect(save).to_be_enabled()
    save.click()
    expect(page.get_by_test_id("hypothesis-print-preview")).to_be_visible()
