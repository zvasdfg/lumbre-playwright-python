import re
from pathlib import Path

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.fire_planner import FirePlanner
from projects.lumbre.components.ingredient_lab import IngredientLab
from projects.lumbre.data.cases import BLEND_COMPONENT_IDS, lab_sample_amounts

pytestmark = [
    pytest.mark.ui,
    pytest.mark.portal,
    pytest.mark.navigation,
    pytest.mark.print_pdf,
    pytest.mark.regression,
]


@pytest.mark.case(
    "UI-103", "A4 PDF keeps visible title, steps/quantities, final section and no portal chrome"
)
@pytest.mark.parametrize(
    "feature",
    ["product", "product-2", "product-3", "product-4", "recipe", "blend-3", "blend-12", "plan"],
)
def test_print_content(page, app_url, feature, request):
    from pypdf import PdfReader  # Project PDF dependency; not needed for matrix collection.

    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto(app_url)
    tokens = []
    if feature.startswith("product"):
        index = 1 if feature == "product" else int(feature.split("-")[1])
        name = (
            "Sazonador multiuso",
            "Sazonador para carne de res",
            "Sazonador para carne de cerdo",
            "Sazonador para carne de pollo",
        )[index - 1]
        page.get_by_role("button", name=f"Ver ficha de {name}", exact=True).click()
        tokens = [name, f"LMB-F-{index:03d}", "$99 MXN", "Al llevarlo al fuego",
                  "Sabores", "Picor y aromas", "no una medición del producto"]
    elif feature == "recipe":
        card = page.get_by_test_id("recipe-card").first
        title = card.locator("h3").inner_text()
        card.get_by_role("button").click()
        tokens = [title, "Preparación paso a paso", "Notas y fuentes"]
        tokens += page.locator(".recipe-method li strong").all_text_contents()
    elif feature.startswith("blend"):
        lab = IngredientLab(page)
        lab.open()
        count = int(feature.split("-")[1])
        ids = BLEND_COMPONENT_IDS[:count]
        for ingredient in ids:
            lab.add(ingredient)
        for ingredient, grams in lab_sample_amounts(ids).items():
            lab.set_grams(ingredient, grams)
        alias = "QA impresión " + "mezcla larga " * 4
        lab.save(alias)
        tokens = [
            alias.strip(),
            "SES-001",
            "Cantidades para preparar tu mezcla",
            "Total del lote",
            "100 g",
        ]
        tokens += page.locator(".lab-sheet-quantities tbody th").all_text_contents()
        tokens += page.locator(".lab-sheet-quantities tbody td").all_text_contents()
    else:
        planner = FirePlanner(page)
        planner.configure("asar", "kettle", "briquetas")
        planner.editor.locator(".planner-customize summary").click()
        planner.add_stage(1, name="Sellado PDF", notes="Marcar ambos lados")
        planner.add_stage(2, name="Reposo PDF", kind="pausa", notes="Fuera del fuego")
        planner.build()
        planner.editor.get_by_role("button", name="Imprimir / PDF", exact=True).click()
        tokens = [
            "PLAN DE FUEGO",
            "Sellado PDF",
            "Reposo PDF",
            "Fuera del fuego",
            "REGISTRO EN CAMPO",
        ]
    sheet = page.get_by_role("dialog")
    expect(sheet).to_be_visible()
    for token in tokens:
        expect(sheet).to_contain_text(token)
    # Wait for images/fonts before Chromium captures print, including lazy sheet assets.
    broken_images = page.evaluate("""async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('[role=dialog] img,dialog img')]
        .map(img => img.decode().catch(() => {})));
      return [...document.querySelectorAll('[role=dialog] img,dialog img')]
        .filter(img => !img.complete || img.naturalWidth === 0).map(img => img.src);
    }""")
    assert not broken_images, f"Cannot print broken images: {broken_images}"
    expect(sheet.locator("img.sheet-mark")).to_be_hidden()
    page.emulate_media(media="print")
    mark = sheet.get_by_role("img", name="Lumbre", exact=True)
    expect(mark).to_have_count(1)
    expect(mark).to_have_attribute("src", "/brand/lumbre-mark-black.png")
    expect(mark).to_be_visible()
    if feature.startswith("product"):
        for group in ("Sabores", "Picor y aromas"):
            chart = sheet.locator(f'svg.taste-radar[data-group="{group}"]')
            expect(chart).to_be_visible()
            expect(chart.locator("text[data-axis]")).to_have_count(5)
        # Product identifiers must remain searchable/copyable as one exact code.
        # Tracking can turn LMB into "L MB" in PDF text extraction on Linux fonts.
        expect(sheet.locator(".product-sheet-intro .section-index")).to_have_css(
            "letter-spacing", "normal"
        )
    output = Path(request.config.getoption("--output")) / "pdf-contracts"
    output.mkdir(parents=True, exist_ok=True)
    pdf = output / f"UI-103-{feature}.pdf"
    page.pdf(path=str(pdf), prefer_css_page_size=True, print_background=True)
    reader = PdfReader(pdf)
    texts = [p.extract_text() or "" for p in reader.pages]
    assert 1 <= len(texts) <= 6, f"Unexpected page count: {len(texts)}"
    assert all(len(text.strip()) > 40 for text in texts), "Empty or near-empty print page"
    normalized = re.sub(r"\s+", " ", " ".join(texts))
    folded = normalized.casefold()
    for token in tokens:
        assert re.sub(r"\s+", " ", token).casefold() in folded, (
            f"PDF missing screen content: {token}"
        )
    for chrome in (
        "Entrar al laboratorio", "Tus fuegos repetibles", "El fuego nos reúne",
        "Sazonadores para cocinar al fuego", "Cuatro mezclas. Encuentra la tuya",
    ):
        assert chrome.casefold() not in folded, f"Portal leaked into print: {chrome}"
    for p in reader.pages:
        assert abs(float(p.mediabox.width) - 595.28) < 2
        assert abs(float(p.mediabox.height) - 841.89) < 2
        origins = []

        def collect_origin(text, cm, tm, font, size, origins=origins):
            if text.strip():
                origins.append(
                    (
                        text.strip()[:60],
                        tm[4] * cm[0] + tm[5] * cm[2] + cm[4],
                        tm[4] * cm[1] + tm[5] * cm[3] + cm[5],
                    )
                )

        p.extract_text(visitor_text=collect_origin)
        # This catches off-page text origins, not arbitrary visual overlap or glyph clipping.
        assert all(
            -2 <= x <= float(p.mediabox.width) + 2 and -2 <= y <= float(p.mediabox.height) + 2
            for _, x, y in origins
        ), origins
    assert "codex-clipboard" not in normalized
    assert "captura aportada por el usuario" not in folded
    if feature.startswith("blend"):
        assert "% del lote" not in normalized
    print(f"PDF evidence: {pdf}; {len(texts)} pages")
