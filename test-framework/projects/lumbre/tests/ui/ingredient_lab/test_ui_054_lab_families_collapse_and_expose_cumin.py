import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case(
    "UI-054",
    "The ingredient finder can be expanded, collapsed and reopened without losing its ingredient",
)
def test_lab_finder_collapses_and_keeps_cumin(lab, test_log):
    summary = lab.editor.locator("summary").filter(has_text="Buscar ingrediente")
    with test_log.step("Reveal cumin via the ingredient finder"):
        card = lab.lookup("comino")
        expect(card).to_be_visible()
    with test_log.step("Collapse and reopen the finder without losing the query"):
        summary.click()
        expect(card).not_to_be_visible()
        summary.click()
        expect(card).to_be_visible()
        expect(lab.search).to_have_value("comino")
    with test_log.step("Accept the ingredient directly from the reference sheet"):
        card.get_by_role("button", name="Ver ficha de comino", exact=True).click()
        dialog = lab.page.get_by_role("dialog", name="comino", exact=True)
        dialog.get_by_role("button", name="Agregar a la fórmula", exact=True).click()
        expect(dialog).to_have_count(0)
        expect(lab.row("comino")).to_be_visible()
        expect(lab.rows).to_have_count(1)
