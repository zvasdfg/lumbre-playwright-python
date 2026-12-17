import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case(
    "UI-018", "Duplicate formula offers open or rename; variant preserves saved amounts"
)
def test_duplicate_and_variant(lab):
    page = lab.page
    lab.add("sal_mar_gruesa")
    lab.add("pimienta_negra")
    saved = lab.weights()
    lab.save("Original")
    sheet = page.get_by_test_id("hypothesis-print-preview")
    document_id = sheet.locator(".hypothesis-print-header dd").first.inner_text()
    lab.close_sheet()
    alias = page.get_by_label("Nombre de tu mezcla", exact=True)
    alias.fill("Otro nombre")
    notice = page.get_by_text("Esta mezcla ya está guardada como «Original».", exact=False)
    expect(notice).to_be_visible()
    page.get_by_role("button", name="Abrir ficha guardada", exact=True).click()
    expect(page.locator("#hypothesis-sheet-title")).to_have_text("Original")
    lab.close_sheet()
    expect(alias).to_have_value("Otro nombre")
    page.get_by_role("button", name="Renombrar ficha guardada", exact=True).click()
    expect(page.locator("#hypothesis-sheet-title")).to_have_text("Otro nombre")
    expect(sheet.locator(".hypothesis-print-header dd").first).to_have_text(document_id)
    lab.close_sheet()
    cards = page.get_by_test_id("session-blends").locator("article")
    expect(cards).to_have_count(1)
    cards.get_by_role("button", name="Crear variante", exact=True).click()
    expect(page.locator("#design-start")).to_be_focused()
    expect(alias).to_have_value("Otro nombre · variante")
    assert lab.weights() == saved
    lab.add("ajo_granulado")
    adjusted = lab.weights()
    assert len(adjusted) == 3 and sum(adjusted.values()) == 100
    lab.save("Variante")
    lab.close_sheet()
    expect(cards).to_have_count(2)
    page.reload()
    lab.open()
    original = cards.filter(has=page.get_by_role("heading", name="Otro nombre", exact=True))
    variant = cards.filter(has=page.get_by_role("heading", name="Variante", exact=True))
    expect(original).not_to_contain_text("ajo granulado")
    expect(variant).to_contain_text("ajo granulado")
    for card, amounts in ((original, saved), (variant, adjusted)):
        for grams in amounts.values():
            expect(card).to_contain_text(f"{grams} g")
