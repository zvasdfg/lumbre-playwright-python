import re
from io import BytesIO

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes,
              pytest.mark.print_pdf]


def check_exports(page, title, expected, excluded):
    from pypdf import PdfReader

    meat = page.locator("#carne")
    page.evaluate("""() => {
        window.copiedList = null;
        document.body.dataset.printCalls = "0";
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async text => { window.copiedList = text; } },
        });
        window.print = () => { document.body.dataset.printCalls++; };
    }""")
    meat.get_by_role("button", name="Copiar lista", exact=True).click()
    expect(meat.get_by_text("Lista copiada.", exact=True)).to_be_visible()
    copied = page.evaluate("window.copiedList")
    assert copied.splitlines()[0] == title
    meat.get_by_role("button", name="Imprimir lista", exact=True).click()
    expect(page.locator("body")).to_have_attribute("data-print-calls", "1")
    sheet = page.locator("article.shopping-print")
    try:
        page.emulate_media(media="print")
        expect(sheet).to_be_visible()
        expect(sheet.get_by_role("heading", level=2)).to_have_text(title)
        expect(sheet.locator("img.sheet-mark:visible")).to_have_count(1)
        for section in ("#tienda", "#recetas", "#carne", "#planificador", "#laboratorio"):
            expect(page.locator(section)).to_be_hidden()
        printed = sheet.inner_text()
        pdf = PdfReader(BytesIO(page.pdf(prefer_css_page_size=True)))
        assert len(pdf.pages) == 1
        pdf_text = pdf.pages[0].extract_text()
        # Chromium on Linux can position individual glyphs in the bold title.
        # pypdf infers spaces ("d e r es"). Keep word boundaries, every letter
        # and the serving count mandatory; allow added gaps only in this line.
        title_pattern = r"\s+".join(r"\s*".join(map(re.escape, word)) for word in title.split())
        assert any(
            re.fullmatch(title_pattern, line.strip()) for line in pdf_text.splitlines()
        ), pdf_text
        for text in (copied, printed, pdf_text):
            normalized = " ".join(text.lower().split())
            for term in expected:
                assert term.lower() in normalized, text
            for term in excluded:
                assert term.lower() not in normalized, text
    finally:
        page.emulate_media(media="screen")
        page.evaluate("window.dispatchEvent(new Event('afterprint'))")
    expect(sheet).to_have_count(0)
    expect(meat).to_be_visible()


@pytest.mark.case("UI-138", "Copy and print only the current personalized shopping list")
def test_personal_shopping_list(portal, test_log):
    page = portal
    page.goto(page.url.split("#")[0] + "#carne")
    meat = page.locator("#carne")
    preparation = meat.get_by_label("Preparación", exact=True)
    sides = meat.get_by_label("Incluir acompañamientos", exact=True)

    with test_log.step("Burger buns follow headcount, not optional sides or patty size"):
        preparation.select_option("res-molida")
        bread = meat.locator(".meat-ingredients li").filter(has_text="Pan para hamburguesa")
        people = meat.get_by_label("Personas", exact=True)
        people.fill("5")
        expect(bread).to_contain_text("5 pzas.")
        people.fill("7")
        sides.uncheck()
        meat.locator(".meat-portion-control summary").click()
        meat.get_by_label("Gramos cocidos por persona", exact=True).fill("155")
        expect(bread).to_contain_text("7 pzas.")
        expect(meat.locator(".meat-amount")).to_contain_text("1.6 kg")
        check_exports(
            page,
            title="Hamburguesas · 7 personas",
            expected=("1.6 kg", "155 g", "Pan para hamburguesa", "7 pzas."),
            excluded=("Papas", "Ensalada de col"),
        )

    with test_log.step("Use actual bone-in weight and recalculate sides for complete portions"):
        preparation.select_option("costilla-res")
        sides.check()
        meat.get_by_role("radio", name="Ya tengo la carne", exact=True).check()
        weight = meat.locator("#meat-weight")
        weight.fill("2,5")
        check_exports(
            page,
            title="Costillar de res · 6 personas",
            expected=("2.5 kg", "6 porciones", "Frijoles", "540 g"),
            excluded=("Hamburguesa", "Pan para hamburguesa"),
        )
        expect(weight).to_have_value("2,5")
        weight.fill("0")
        for action in ("Copiar lista", "Imprimir lista"):
            expect(meat.get_by_role("button", name=action, exact=True)).to_be_hidden()
