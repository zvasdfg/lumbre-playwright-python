import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case(
    "UI-060", "A locally saved technical sheet presents an A4 preview and invokes browser printing"
)
def test_hypothesis_sheet_prints_from_preview(lab, test_log):
    page = lab.page
    with test_log.step("Create the current local technical sheet"):
        lab.add("sal_kosher")
        lab.add("pimienta_negra")
        lab.set_grams("sal_kosher", 62)
        lab.set_grams("pimienta_negra", 38)
        lab.save("Ficha para imprimir")
        sheet = page.get_by_test_id("hypothesis-print-preview")
        expect(sheet).to_contain_text("Vista previa · formato A4")
    if page.viewport_size["width"] <= 850:
        with test_log.step("Keep print and close above the mobile reading area at the end"):
            body = sheet.get_by_role("region", name="Ficha para imprimir", exact=True)
            toolbar = sheet.get_by_role("group", name="Acciones de la ficha técnica", exact=True)
            body.evaluate("el => { el.scrollTop = el.scrollHeight; }")
            assert body.evaluate("el => el.scrollTop") > 0
            expect(body.get_by_text("Registrada el")).to_be_in_viewport(ratio=0.999)
            reading_top = body.bounding_box()["y"]
            bar = toolbar.bounding_box()
            assert bar["y"] + bar["height"] <= reading_top
            for name in ("Imprimir ficha", "Cerrar ficha técnica"):
                button = toolbar.get_by_role("button", name=name, exact=True)
                expect(button).to_be_in_viewport(ratio=0.999)
                box = button.bounding_box()
                assert box["y"] + box["height"] <= reading_top, name
                button.click(trial=True)
    with test_log.step("Check the browser-print action without opening a native print dialog"):
        page.evaluate(
            "() => { window.__lumbrePrintCalls = 0; "
            "window.print = () => { window.__lumbrePrintCalls += 1; }; }"
        )
        sheet.get_by_role("button", name="Imprimir ficha", exact=True).click()
        assert page.evaluate("window.__lumbrePrintCalls") == 1
    with test_log.step("Check the dedicated print presentation"):
        page.emulate_media(media="print")
        expect(sheet.get_by_role("button", name="Imprimir ficha", exact=True)).to_be_hidden()
        expect(sheet).to_be_visible()
