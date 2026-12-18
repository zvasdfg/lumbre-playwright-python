import re

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case("UI-015", "Lab search, quantities, radar, alias and deletion")
def test_lab_search_recalculation_and_alias(portal):
    page = portal
    lab = IngredientLab(page)
    lab.open()
    expect(
        page.locator(".experiment-bench, .lab-profile-panel, .ingredient-family-group")
    ).to_have_count(0)
    expect(lab.editor).to_have_count(1)
    lab.find("zz-no-ingredient-zz")
    expect(lab.editor.locator(".design-option")).to_have_count(0)
    for ingredient in ("sal_kosher", "pimienta_negra", "ajo_granulado"):
        lab.add(ingredient)
        expect(lab.row(ingredient)).to_be_visible()
    before = lab.weights()
    assert len(before) == 3 and min(before.values()) > 0 and sum(before.values()) == 100
    expect(lab.editor.locator("svg.lab-live-radar")).to_have_count(2)
    for name, labels in (
        ("Sabores", ["Salado", "Dulce", "Ácido", "Amargo", "Umami"]),
        ("Picor y aromas", ["Picante", "Ahumado", "Herbal", "Cítrico", "Terroso"]),
    ):
        group = lab.show_group(name)
        expect(group).to_have_attribute(
            "aria-label", re.compile(rf"^{name} · Aporte por ingrediente(?: · .+ seleccionado)?$")
        )
        expect(group).to_have_attribute("data-view", "contributions")
        expect(group.locator("desc")).to_contain_text("mezcla por peso")
        expect(group.locator("title")).to_have_count(0)
        expect(group.locator("text[data-axis]")).to_have_text(labels)
    lab.show_group("Sabores")
    salt = lab.slider("Salado")
    goals = lab.goals()
    # This salt-heavy starting mix already reaches the top of the dry scale.
    expect(salt).to_have_attribute("data-score", "5")
    salt.press("End")
    expect(salt).to_have_value("5")
    assert lab.weights() == before
    expect(lab.editor.locator('svg[data-view="weight"]')).to_have_count(2)
    expect(lab.editor.locator('.live-goal[data-target="salado"]')).to_have_count(1)
    lab.editor.get_by_role("button", name="Por ingrediente", exact=True).click()
    expect(lab.editor.locator(".live-goal, .goal-target, .live-scale")).to_have_count(0)
    expect(salt).to_have_value("5")
    salt.press("ArrowLeft")
    expect(lab.editor.locator('svg[data-view="weight"]')).to_have_count(2)
    salt.press("End")
    assert lab.goals() == {**goals, "Salado": 5}
    after = lab.weights()
    assert after.keys() == before.keys() and sum(after.values()) == 100
    expect(salt).to_have_attribute("data-score", "5")
    assert after["sal_kosher"] <= before["sal_kosher"]
    lab.remove("ajo_granulado")
    assert set(lab.weights()) == {"sal_kosher", "pimienta_negra"}
    assert sum(lab.weights().values()) == 100
    lab.save("Prueba pimientas")
    sheet = page.get_by_test_id("hypothesis-print-preview")
    expect(sheet.locator("#hypothesis-sheet-title")).to_have_text("Prueba pimientas")
    expect(sheet.locator(".lab-sheet-quantities tbody tr")).to_have_count(2)
    expect(sheet.locator(".lab-sheet-quantities table")).not_to_contain_text("%")
    expect(sheet.locator(".lab-sheet-quantities small")).to_contain_text("1 g = 1 %")
    expect(sheet).not_to_contain_text("codex-clipboard")
    page.get_by_role("button", name="Cerrar ficha técnica", exact=True).click()
    page.reload()
    lab.open()
    expect(page.get_by_test_id("session-blends")).to_contain_text("Prueba pimientas")
    page.get_by_role("button", name="Eliminar mezcla Prueba pimientas", exact=True).click()
    expect(page.get_by_test_id("session-blends")).to_have_count(0)
