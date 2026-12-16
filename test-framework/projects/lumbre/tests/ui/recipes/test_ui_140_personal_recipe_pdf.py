from io import BytesIO

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes,
              pytest.mark.print_pdf]


def check_recipe_pdf(page, recipe, expected, excluded):
    from pypdf import PdfReader

    button = recipe.get_by_role("button", name="Imprimir mi receta", exact=True)
    page.evaluate("""() => {
        document.body.dataset.printCalls = "0";
        window.print = () => { document.body.dataset.printCalls++; };
    }""")
    button.click()
    expect(page.locator("body")).to_have_attribute("data-print-calls", "1")
    screen = " ".join(recipe.inner_text().casefold().split())
    try:
        page.emulate_media(media="print")
        expect(recipe).to_be_visible()
        expect(recipe.locator("img.sheet-mark:visible")).to_have_count(1)
        expect(recipe.locator(".product-sheet-toolbar")).to_be_hidden()
        expect(recipe.locator(".connected-actions")).to_be_hidden()
        page.evaluate("document.fonts.ready")
        pdf = PdfReader(BytesIO(page.pdf(prefer_css_page_size=True)))
        pages = [p.extract_text() or "" for p in pdf.pages]
        assert all(len(text.strip()) > 40 for text in pages), "Empty or near-empty print page"
        pdf_text = " ".join(" ".join(pages).casefold().split())
        for source, normalized in (("screen", screen), ("PDF", pdf_text)):
            for term in (*expected, "Preparación paso a paso", "Notas y fuentes"):
                assert term.casefold() in normalized, f"{source} missing: {term}"
            for term in excluded:
                assert term.casefold() not in normalized, f"{source} unexpectedly includes: {term}"
        for action in ("Imprimir mi receta", "Calcular combustible", "Ver ficha del sazonador",
                       "Imprimir lista"):
            assert action.casefold() not in pdf_text, action
    finally:
        page.emulate_media(media="screen")
    expect(button).to_be_visible()


@pytest.mark.case("UI-140", "Recipe PDFs use group quantities or the exact raw weight on hand")
def test_personal_recipe_pdf(portal, test_log, browser_name):
    if browser_name != "chromium":
        pytest.skip("Printing to PDF requires Chromium")
    page = portal
    page.goto(page.url.split("#")[0] + "#carne")
    meat = page.locator("#carne")
    preparation = meat.get_by_label("Preparación", exact=True)
    sides = meat.get_by_label("Incluir acompañamientos", exact=True)
    open_recipe = meat.get_by_role("button", name="Ver receta", exact=True)

    with test_log.step("Seven burgers without sides: count buns by person, oil by raw weight"):
        preparation.select_option("res-molida")
        meat.get_by_label("Personas", exact=True).fill("7")
        sides.uncheck()
        meat.locator(".meat-portion-control summary").click()
        meat.get_by_label("Gramos cocidos por persona", exact=True).fill("155")
        expect(meat.locator(".meat-amount")).to_contain_text("1.6 kg")
        open_recipe.click()
        recipe = page.get_by_role("dialog", name="Hamburguesas", exact=True)
        expect(recipe.locator(".recipe-ingredients li").first).to_contain_text("1.6 kg")
        expect(recipe.locator("#recipe-sides-heading")).to_have_count(0)
        expect(recipe.get_by_role("link", name="Acompañamientos", exact=True)).to_have_count(0)
        check_recipe_pdf(
            page, recipe,
            expected=("Hamburguesas", "7 personas", "1.6 kg de carne molida de res",
                      "Pan para hamburguesa: 7 pzas.", "Aceite neutro: 21 g",
                      "Forma 7 hamburguesas", "15–20 min", "71 °C"),
            excluded=("4 porciones de 150 g", "Forma cuatro hamburguesas", "Papas",
                      "Ensalada de col", "Acompañamientos para tu grupo"),
        )

    with test_log.step("Switch to exact bone-in weight and six portions of sides"):
        recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
        preparation.select_option("costilla-res")
        sides.check()
        meat.get_by_role("radio", name="Ya tengo la carne", exact=True).check()
        meat.locator("#meat-weight").fill("2,713")
        expect(meat.locator(".meat-amount")).to_contain_text("6 porciones")
        open_recipe.click()
        recipe = page.get_by_role("dialog", name="Costillar de res", exact=True)
        expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("6 porciones")
        expect(recipe.locator(".recipe-ingredients li").first).to_contain_text("2.713 kg")
        beans = recipe.locator(".recipe-addon").filter(has_text="Frijoles")
        expect(beans).to_contain_text("540 g")
        check_recipe_pdf(
            page, recipe,
            expected=("2.713 kg de costillar de res", "6 porciones", "7–9 h",
                      "Acompañamientos para tu grupo", "Frijoles", "540 g"),
            excluded=("Pan para hamburguesa", "Compra sugerida:"),
        )

    with test_log.step("Only selected sides follow the group when returning to the same recipe"):
        recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
        preparation.select_option("res-sin-hueso")
        meat.locator("#meat-weight").fill("1,5")
        chorizo = meat.get_by_role("checkbox", name="Chorizo fresco", exact=True)
        chorizo.check()
        open_recipe.click()
        recipe = page.get_by_role("dialog", name="Carne asada · arrachera o bistec", exact=True)
        extra = recipe.locator(".recipe-addon").filter(has_text="Chorizo fresco")
        expect(extra).to_contain_text("300 g de chorizo fresco")
        recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
        chorizo.uncheck()
        open_recipe.click()
        expect(extra).to_have_count(0)
        check_recipe_pdf(
            page, recipe,
            expected=("1.5 kg de arrachera", "6 porciones", "Tortillas", "Nopales"),
            excluded=("Chorizo fresco", "Frijoles cocidos"),
        )
