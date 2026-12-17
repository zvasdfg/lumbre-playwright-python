import pytest
from playwright.sync_api import expect

from projects.lumbre.data.cases import BLEND_COMPONENT_IDS

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.laboratory, pytest.mark.regression]


@pytest.mark.case("UI-099", "3/6/12 component automatic weights survive saving, reload and variant")
@pytest.mark.parametrize("count", [3, 6, 12])
@pytest.mark.parametrize("heat", ["directo", "indirecto"])
def test_large_blend_roundtrip(lab, count, heat):
    page = lab.page
    page.get_by_label("Tipo de fuego", exact=True).select_option(heat)
    ids = BLEND_COMPONENT_IDS[:count]
    for ingredient in ids:
        lab.add(ingredient)
    amounts, goals = lab.weights(), lab.goals()
    assert set(amounts) == set(ids)
    assert min(amounts.values()) > 0 and sum(amounts.values()) == 100
    alias = f"Mezcla QA {count} {heat} " + "larga " * 7
    page.get_by_label("Nombre de tu mezcla", exact=True).fill(alias)
    save = page.get_by_role("button", name="Guardar mezcla", exact=True)
    expect(save).to_be_enabled()
    lab.save(alias)
    sheet = page.get_by_test_id("hypothesis-print-preview")
    expect(sheet.get_by_role("heading", name=alias.strip(), exact=True)).to_be_visible()
    rows = sheet.locator(".lab-sheet-quantities tbody tr")
    expect(rows).to_have_count(count)
    expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
    for row, grams in zip(rows.all(), amounts.values(), strict=True):
        expect(row.locator("td")).to_have_text(f"{grams:g} g")
    assert "% del lote" not in sheet.inner_text()
    lab.close_sheet()
    page.reload()
    lab.open()
    card = (
        page.get_by_test_id("session-blends")
        .locator("article")
        .filter(has=page.get_by_role("heading", name=alias.strip(), exact=True))
    )
    expect(card).to_be_visible()
    card.get_by_role("button", name="Crear variante", exact=True).click()
    expect(page.get_by_label("Tipo de fuego", exact=True)).to_have_value(heat)
    assert lab.weights() == amounts and lab.goals() == goals
    expect(page.get_by_role("button", name="Abrir ficha guardada", exact=True)).to_be_visible()
    expect(save).to_have_count(0)
    lab.remove(ids[-1])
    expect(save).to_be_enabled()
    smaller = lab.weights()
    assert set(smaller) == set(ids[:-1]) and sum(smaller.values()) == 100
    lab.undo()
    assert lab.weights() == amounts and lab.goals() == goals
    expect(save).to_have_count(0)
    expect(page.get_by_role("button", name="Abrir ficha guardada", exact=True)).to_be_visible()
