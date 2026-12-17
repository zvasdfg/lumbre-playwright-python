import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case(
    "UI-021",
    "Removing an ingredient restores its add control and rebalances only accepted ingredients",
)
def test_selected_ingredient_can_be_removed(lab, test_log):
    with test_log.step("Create the three-component salt-pepper-garlic blend"):
        for ingredient in ("sal_kosher", "pimienta_negra", "ajo_granulado"):
            lab.add(ingredient)
        before, goals = lab.weights(), lab.goals()
        assert len(before) == 3 and sum(before.values()) == 100
    with test_log.step("Redistribute only the grams, retain the targets and restore on undo"):
        lab.remove("ajo_granulado")
        expect(lab.row("ajo_granulado")).to_have_count(0)
        after = lab.weights()
        assert set(after) == {"sal_kosher", "pimienta_negra"}
        assert min(after.values()) > 0 and sum(after.values()) == 100
        assert lab.goals() == goals
        card = lab.lookup("ajo_granulado")
        expect(card.get_by_role("button", name="Agregar ajo granulado", exact=True)).to_be_enabled()
        lab.undo()
        assert lab.weights() == before
        assert lab.goals() == goals
