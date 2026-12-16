import pytest
from playwright.sync_api import expect

from projects.lumbre.data.cases import ALMANAC_DOCUMENTS

pytestmark = [
    pytest.mark.ui,
    pytest.mark.portal,
    pytest.mark.almanac,
    pytest.mark.matrix,
    pytest.mark.almanac_matrix,
    pytest.mark.regression,
]


@pytest.mark.case("UI-092", "Every published almanac document loads at both viewports")
@pytest.mark.parametrize("document", ALMANAC_DOCUMENTS, ids=lambda n: f"DOC-{n}")
def test_every_document(almanac, document):
    reader = almanac
    total = len(ALMANAC_DOCUMENTS)
    expect(reader.index.locator("option")).to_have_count(total + 1)  # Cover
    reader.select(document)
    ordinal = ALMANAC_DOCUMENTS.index(document) + 1
    expect(reader.status).to_contain_text(f"DOC. {document} ·")
    if document == "059":
        expect(reader.status).to_contain_text("sartén")
    expect(reader.page.get_by_test_id("almanac-page")).to_have_attribute("data-page", str(ordinal))
    expect(reader.image).to_have_attribute("src", f"/editorial/almanac/page-{document}.jpeg")
    width, height = (1254, 1254)
    expect(reader.image).to_have_js_property("naturalWidth", width)
    expect(reader.image).to_have_js_property("naturalHeight", height)
    assert len(reader.image.get_attribute("alt") or "") > 15
    assert reader.dialog.evaluate("e => e.scrollWidth <= e.clientWidth")
    expect(reader.page.locator(".almanac-progress strong")).to_have_text(f"{ordinal:02d} / {total}")
    reader.dialog.get_by_role("button", name="Leer como texto", exact=True).click()
    text = reader.dialog.locator(".almanac-reading-text")
    expect(text).to_contain_text(f"DOC. {document} · Versión de lectura")
    title = reader.index.locator("option:checked").inner_text().split(" · ", 1)[1]
    expect(text.locator("h2")).to_have_text(title)
    expect(text.locator("section p").first).to_be_visible()
    expect(reader.image).to_have_count(0)
    expect(reader.dialog.get_by_role("complementary", name="Nota editorial")).to_be_visible()
    assert reader.dialog.locator(".almanac-page-scroll").evaluate(
        "e => e.clientHeight > 0 && e.scrollWidth <= e.clientWidth + 1"
    )
    reader.dialog.get_by_role("button", name="Ver lámina", exact=True).click()
    expect(reader.image).to_have_attribute("src", f"/editorial/almanac/page-{document}.jpeg")
    reader.close()
