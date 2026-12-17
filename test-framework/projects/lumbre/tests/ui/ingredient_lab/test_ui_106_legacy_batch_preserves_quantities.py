import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case("UI-106", "Legacy batches stay intact when creating a 100 g variant")
@pytest.mark.parametrize("legacy_total", [150, 200])
def test_legacy_batch_is_not_dropped_or_rescaled(lab, legacy_total):
    page = lab.page
    legacy_grams = legacy_total // 2
    for ingredient in ["sal_mar_gruesa", "pimienta_negra"]:
        lab.add(ingredient)
    lab.save("Lote anterior")
    lab.close_sheet()
    page.evaluate(
        """grams => {
        const key = 'lumbre.ingredient-lab.session-blends.v1';
        const blends = JSON.parse(localStorage.getItem(key));
        blends[0].draft.amounts = {sal_mar_gruesa: grams, pimienta_negra: grams};
        // Simulate a saved batch from the session-only version of the lab.
        sessionStorage.setItem(key, JSON.stringify(blends));
        localStorage.removeItem(key);
        localStorage.removeItem('lumbre.ingredient-lab.editor-draft.v1');
    }""",
        legacy_grams,
    )
    page.reload()
    lab.open()
    card = page.get_by_test_id("session-blends").locator("article")
    expect(card).to_have_count(1)
    expect(card).to_contain_text("Lote anterior")
    expect(card).to_contain_text(f"sal mar gruesa · {legacy_grams} g")
    expect(card).to_contain_text(f"pimienta negra · {legacy_grams} g")
    card.get_by_role("button", name="Abrir ficha", exact=True).click()
    sheet = page.get_by_test_id("hypothesis-print-preview")
    expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text(f"{legacy_total} g")
    note = sheet.locator(".lab-sheet-quantities small")
    expect(note).to_contain_text("Registro anterior")
    expect(note).not_to_contain_text("1 g = 1 %")
    lab.close_sheet()
    migrated = page.evaluate(
        "JSON.parse(localStorage.getItem('lumbre.ingredient-lab.session-blends.v1'))"
    )
    assert len(migrated) == 1
    old = {"sal_mar_gruesa": legacy_grams, "pimienta_negra": legacy_grams}
    assert migrated[0]["draft"]["amounts"] == old
    card.get_by_role("button", name="Crear variante", exact=True).click()
    for ingredient in old:
        expect(lab.row(ingredient)).to_contain_text(f"{legacy_grams} g")
    expect(lab.editor.locator("td[data-grams]")).to_have_count(0)
    save = page.get_by_role("button", name="Guardar mezcla", exact=True)
    expect(save).to_have_count(0)
    page.get_by_role("button", name="Adaptar a 100 g", exact=True).click()
    assert lab.weights() == dict.fromkeys(old, 50)
    expect(save).to_be_enabled()
    lab.save("Versión de 100 g")
    expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
    expect(note).to_contain_text("1 g = 1 %")
    lab.close_sheet()
    stored = page.evaluate(
        "JSON.parse(localStorage.getItem('lumbre.ingredient-lab.session-blends.v1'))"
    )
    by_title = {row["title"]: row["draft"]["amounts"] for row in stored}
    assert by_title == {"Lote anterior": old, "Versión de 100 g": dict.fromkeys(old, 50)}
