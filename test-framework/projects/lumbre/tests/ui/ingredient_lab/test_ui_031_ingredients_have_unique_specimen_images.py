import pytest
from playwright.sync_api import expect

from projects.lumbre.data.cases import INGREDIENTS

NAMES = {item["id"]: item["nombre"] for item in INGREDIENTS}

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case(
    "UI-031",
    "Every ingredient has a cropped finder thumbnail and a complete observation sheet",
)
def test_ingredients_show_observation_plates(lab, test_log):
    if lab.page.viewport_size["width"] < 520:
        lab.page.set_viewport_size({"width": 320, "height": 640})
    with test_log.step(
        "Check the unique artwork path, description and non-destructive ink on all 60 cards"
    ):
        cards = lab.editor.locator(".design-option")
        expect(cards).to_have_count(0)
        lab.find("")
        expect(cards).to_have_count(60)
        expect(
            cards.locator(".design-art > span[aria-hidden=true] > img.ingredient-observation-image")
        ).to_have_count(60)
        records = cards.evaluate_all(
            "es => es.map(e => { const art = e.querySelector('img'); return {"
            "id: e.dataset.ingredientId, "
            "src: art.getAttribute('src'), "
            "alt: art.alt, loading: art.loading, filter: art.style.filter }; })"
        )
        artwork_paths = {record["src"] for record in records}
        test_log.values(ingredient_count=len(records), unique_illustrations=len(artwork_paths))
        assert len(artwork_paths) == 60
        for record in records:
            assert (
                record["src"]
                == f"/editorial/ingredient-illustrations/observation-r001/{record['id']}.jpg"
            )
            assert record["alt"] == f"Vista general de {NAMES[record['id']]}"
            assert record["loading"] == "lazy"
        definitions = lab.page.locator(".ingredient-ink-definitions filter").evaluate_all(
            r"""es => es.map(e => {
                const attr = (selector, name) => e.querySelector(selector)?.getAttribute(name);
                return {id: e.id, space: e.getAttribute('color-interpolation-filters'),
                    channels: [...e.querySelector('feComponentTransfer').children].map(c =>
                        ({slope: +c.getAttribute('slope'),
                            intercept: +c.getAttribute('intercept')})),
                    radius: attr('feMorphology[operator=dilate]', 'radius'),
                    blur: attr('feGaussianBlur', 'stdDeviation'),
                    pigment: attr('feFlood', 'flood-color'),
                    opacity: +attr('feFlood', 'flood-opacity'),
                    traceAlpha: attr('feColorMatrix', 'values')?.trim()
                        .split(/\s+/).slice(15, 20).map(Number),
                    mask: attr('feComposite[operator=in]', 'in2'),
                    spread: attr('feGaussianBlur', 'result'),
                    blend: attr('feBlend', 'mode') };
            })"""
        )
        assert 1 < len(definitions) < 60
        assert {record["filter"] for record in records} == {
            f'url("#{ink["id"]}")' for ink in definitions
        }
        for ink in definitions:
            assert ink["space"] == "sRGB"
            assert len(ink["channels"]) == 3
            assert all(
                0 <= c["intercept"] < 1 and abs(c["slope"] + c["intercept"] - 1) < 1e-8
                for c in ink["channels"]
            )
            assert ink["radius"] and all(0 < float(n) < 0.1 for n in ink["radius"].split())
            assert ink["blur"] and all(float(n) > 0 for n in ink["blur"].split())
            assert 0 < ink["opacity"] <= 1
            assert ink["pigment"] and ink["id"].endswith(f"-{ink['pigment'][1:].lower()}")
            assert ink["mask"] and ink["mask"] == ink["spread"] and ink["blend"] == "multiply"
            # Opaque white and transparent filter padding must not seed any pigment.
            assert len(ink["traceAlpha"]) == 5
            assert abs(sum(ink["traceAlpha"])) < 1e-8 and abs(ink["traceAlpha"][4]) < 1e-8

    for ingredient_id, expected_markers in (("chile_pasilla", 1), ("ajo_granulado", 0)):
        with test_log.step(
            f"Check the compact overview, full plate and restored focus for {ingredient_id}"
        ):
            card = lab.lookup(ingredient_id)
            name = NAMES[ingredient_id]
            art_button = card.get_by_role("button", name=f"Ver ficha de {name}", exact=True)
            expect(art_button).to_have_count(1)
            expect(art_button).to_have_accessible_name(f"Ver ficha de {name}")
            art = art_button.locator("img")
            art_button.scroll_into_view_if_needed()
            expect(art).to_be_visible()
            art.evaluate("e => e.decode()")
            assert art.evaluate("e => [e.naturalWidth, e.naturalHeight]") == [900, 600]
            card_filter = art.evaluate("e => getComputedStyle(e).filter")
            assert "#ingredient-ink-" in card_filter
            pigment = next(ink["pigment"] for ink in definitions if ink["id"] in card_filter)
            channels = tuple(int(pigment[i : i + 2], 16) for i in (1, 3, 5))
            art_button.hover()
            assert art.evaluate("e => getComputedStyle(e).filter") == card_filter
            card_box = art_button.bounding_box()
            assert 44 <= card_box["width"] <= 52 and 44 <= card_box["height"] <= 56
            crop = art.evaluate("""e => {
                const window = e.parentElement.getBoundingClientRect();
                const image = e.getBoundingClientRect();
                return { ratio: window.width / image.width, start: window.left - image.left,
                    clipped: getComputedStyle(e.parentElement).overflowX === 'hidden' };
            }""")
            assert crop["clipped"] and abs(crop["start"]) < 1 and abs(crop["ratio"] - 0.58) < 0.015
            art_button.click()
            sheet = lab.page.get_by_role("dialog", name=name, exact=True)
            plate = sheet.locator(".ingredient-observation-plate")
            sheet_art = plate.get_by_role(
                "img", name=f"Lámina de observación de {name}", exact=True
            )
            expect(sheet_art).to_be_visible()
            expect(sheet_art).to_have_attribute("src", art.get_attribute("src"))
            sheet_art.evaluate("e => e.decode()")
            assert sheet_art.evaluate("e => [e.naturalWidth, e.naturalHeight]") == [900, 600]
            assert sheet_art.evaluate("e => getComputedStyle(e).filter") == card_filter
            plate_image_box = sheet_art.bounding_box()
            assert abs(plate_image_box["width"] / plate_image_box["height"] - 1.5) < 0.02
            expect(plate.get_by_text("A · Vista general", exact=True)).to_be_visible()
            expect(plate.get_by_text("B · Detalle", exact=True)).to_be_visible()
            expect(plate.get_by_text("Esquema sin escala", exact=True)).to_be_visible()
            expect(plate.locator(".ingredient-observation-tone")).to_contain_text(
                "Tono orientativo:"
            )
            swatch = plate.locator(".ingredient-observation-swatch")
            expect(swatch).to_be_visible()
            expect(swatch).to_have_attribute("aria-hidden", "true")
            expect(swatch).to_have_css("background-color", f"rgb{channels}")
            expect(plate.locator(".ingredient-observation-target")).to_have_count(expected_markers)
            plate_box = plate.bounding_box()
            assert (
                plate_box["x"] >= 0
                and plate_box["x"] + plate_box["width"] <= lab.page.viewport_size["width"]
            )
            assert (
                plate_box["y"] >= 0
                and plate_box["y"] + plate_box["height"] <= lab.page.viewport_size["height"]
            )
            sheet.get_by_role("button", name="Cerrar ficha", exact=True).click()
            expect(sheet).to_have_count(0)
            expect(art_button).to_be_focused()
