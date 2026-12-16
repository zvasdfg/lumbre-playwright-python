import re

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.fire_planner import FirePlanner

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.navigation, pytest.mark.accessibility]


def luminance(rgb):
    channels = [int(v) / 255 for v in re.findall(r"\d+", rgb)[:3]]
    linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
              for v in channels]
    return sum(v * weight for v, weight in zip(linear, [0.2126, 0.7152, 0.0722]))


@pytest.mark.case("UI-105", "Storefront and tool layouts remain clear without floating obstructions")
@pytest.mark.parametrize("width,height", [(320, 568), (320, 640), (390, 844), (520, 700),
                                        (521, 700), (568, 320), (669, 700), (670, 700),
                                        (768, 1024), (844, 390), (850, 700), (851, 700),
                                        (1024, 768), (1280, 720), (1440, 900)])
def test_storefront_and_tools_layout(page, app_url, width, height):
    page.set_viewport_size({"width": width, "height": height})
    lab_requests = []
    page.on("request", lambda request: lab_requests.append(request.url)
            if re.search(r"ingredient-lab[^/]*\.js", request.url) else None)
    page.goto(app_url.rstrip("/") + "/#tienda")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    page.evaluate("document.fonts.ready")
    first = page.get_by_test_id("product-card").first
    expect(first.locator("img")).not_to_have_js_property("naturalWidth", 0)
    # Check before any interaction can scroll the page. A sliver of the
    # button in the viewport must not count as an available purchase action.
    buy = first.get_by_role("link", name=re.compile(r"^Comprar "))
    expect(buy).to_be_in_viewport(ratio=0.999)
    assert round(buy.bounding_box()["height"], 3) >= 44
    expect(first.locator(".product-purchase-meta")).to_be_in_viewport(ratio=0.999)
    expect(page.locator("main > section").first).to_have_attribute("id", "tienda")
    assert not lab_requests, "Opening the first storefront must not request the laboratory"
    expect(page.locator("#store-title")).to_have_count(1)
    title = page.locator("#store-title").bounding_box()
    assert title and title["height"] < 180, title
    navigation = page.get_by_role("navigation", name="Herramientas de Lumbre" if width <= 850 else "Navegación principal")
    if width > 850:
        expect(page.locator(".store-tool-links")).to_be_hidden()
    for link in navigation.get_by_role("link").all():
        box = link.bounding_box()
        assert box and box["y"] >= 0 and box["y"] + box["height"] <= height, box
    columns = page.locator("#tienda .product-grid").evaluate(
        "e => getComputedStyle(e).gridTemplateColumns.split(' ').length"
    )
    compact = width < 670 or (width <= 850 and height <= 500)
    assert columns == (1 if compact else 2 if width <= 1100 else 4), columns
    shortcuts = navigation.get_by_role("link")
    labels = ["Recetario", "Calculador de carne", "Calculador de combustible", "Blend Creator"]
    expected_labels = labels if width <= 850 else ["Tienda", *labels, "Método"]
    expect(shortcuts).to_have_count(len(expected_labels))
    for index, label in enumerate(expected_labels):
        expect(shortcuts.nth(index)).to_have_accessible_name(label)
    boxes = [link.bounding_box() for link in shortcuts.all()]
    assert all(box and box["height"] >= 44 and box["x"] >= 0 and box["x"] + box["width"] <= width for box in boxes), boxes
    if width <= 850:
        assert boxes[0]["y"] == boxes[1]["y"] and boxes[2]["y"] == boxes[3]["y"], boxes
        assert boxes[2]["y"] >= boxes[0]["y"] + boxes[0]["height"], boxes
    else:
        assert max(box["y"] for box in boxes) - min(box["y"] for box in boxes) <= 2, boxes

    almanac = page.locator("header").get_by_role("button", name="Almanaque", exact=False)
    expect(almanac).to_be_visible()
    assert almanac.evaluate("e => getComputedStyle(e).position") != "fixed"
    for card in page.get_by_test_id("product-card").all():
        photo = card.locator(".product-image-open").bounding_box()
        assert photo and abs(photo["width"] - photo["height"]) <= 2, photo
        controls = card.get_by_role("button")
        expect(controls).to_have_count(1)
        expect(controls.first.locator(".product-image-open")).to_be_visible()
        expect(controls.first.locator(".product-visual-label")).to_be_visible()
        for control in controls.all():
            box = control.bounding_box()
            assert box and box["height"] >= 44, box
        assert card.locator(".product-card-open").evaluate("e => getComputedStyle(e).position") != "absolute"
        expect(card.get_by_role("heading", level=2)).to_have_count(1)
    expect(page.locator("#store-availability")).to_have_count(1)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    if width <= 850:
        menu = page.locator(".mobile-nav")
        menu.locator("summary").click()
        expect(menu).to_have_attribute("open", "")
        expect(menu.get_by_role("link", name="Método", exact=True)).to_be_in_viewport(ratio=0.999)
        menu.locator("summary").press("Escape")
        expect(menu).not_to_have_attribute("open", "")
        expect(menu.locator("summary")).to_be_focused()

    navigation.get_by_role("link", name="Calculador de combustible", exact=True).click()
    planner = FirePlanner(page)
    expect(planner.details).not_to_have_attribute("open", "")
    expect(planner.editor).to_be_hidden()
    planner.open()
    planner.editor.get_by_label("Horas de cocción", exact=True).fill("2")
    planner.build()
    expect(planner.editor.get_by_role("status", name="Plan de fuego listo")).to_be_visible()
    colors = planner.editor.locator(".planner-output .planner-help").evaluate("""e => ({
        text: getComputedStyle(e).color,
        background: getComputedStyle(e.closest('.planner-output')).backgroundColor
    })""")
    light, dark = sorted([luminance(colors["text"]), luminance(colors["background"])], reverse=True)
    assert (light + 0.05) / (dark + 0.05) >= 4.5, colors
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
