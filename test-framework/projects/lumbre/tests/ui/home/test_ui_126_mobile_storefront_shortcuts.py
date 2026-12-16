import re
import sys

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.navigation, pytest.mark.accessibility]

WAYPOINTS = ("tienda", "recetas", "carne", "planificador", "laboratorio", "metodo")
ANCHORS = ",".join(f'a[href="#{section}"]' for section in WAYPOINTS)
STORE_TOOLS = (
    ("Recetario", "recetas"),
    ("Calculador de carne", "carne"),
    ("Calculador de combustible", "planificador"),
    ("Blend Creator", "laboratorio"),
)


def expect_waypoint(page, navigation, section, *, focus=False):
    expect(page).to_have_url(re.compile(rf"#{section}$"))
    page.wait_for_function("""id => {
        const target = document.getElementById(id);
        const header = document.querySelector('.site-header');
        if (!target || !header || target.getAttribute('aria-busy') === 'true') return false;
        const top = target.getBoundingClientRect().top;
        const headerBottom = header.getBoundingClientRect().bottom;
        return top >= headerBottom - 2 && top <= Math.max(headerBottom, 0) + 96;
    }""", arg=section)
    expect_active_section(navigation, section)
    if focus:
        expect(page.locator(f"#{section}")).to_be_focused()


def expect_active_section(navigation, section):
    active = navigation.locator('a[aria-current="location"]')
    expect(active).to_have_count(1)
    expect(active).to_have_attribute("href", f"#{section}")


@pytest.mark.parametrize("width,height", [(320, 568), (390, 568), (390, 844), (1440, 900)])
@pytest.mark.case(
    "UI-126", "Mobile storefront tools form two columns without hiding the first purchase"
)
def test_storefront_tool_shortcuts(page, app_url, width, height, browser_name):
    page.set_viewport_size({"width": width, "height": height})
    page.goto(app_url.rstrip("/") + "/")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    page.evaluate("document.fonts.ready")
    store = page.locator("#tienda")
    tools = store.locator(".store-tool-links")
    title = store.locator(".store-tool-heading")
    if width == 1440:
        expect(tools).to_be_hidden()
        expect(title).to_be_hidden()
        desktop = page.get_by_role("navigation", name="Navegación principal", exact=True)
        for name, section in STORE_TOOLS:
            link = desktop.get_by_role("link", name=name, exact=True)
            expect(link).to_have_attribute("href", f"#{section}")
        return

    expect(tools).to_have_accessible_name("Herramientas de Lumbre")
    expect(title).to_have_text("Herramientas")
    expect(title).to_be_visible()
    expect(tools.get_by_role("link")).to_have_count(len(STORE_TOOLS))
    first_card = store.get_by_test_id("product-card").first
    cta = first_card.get_by_role("link", name=re.compile(r"^Comprar"))
    expect(cta).to_be_in_viewport(ratio=1)
    cta_box = cta.bounding_box()
    assert cta_box and 0 <= cta_box["y"] and cta_box["y"] + cta_box["height"] <= height, cta_box
    assert page.evaluate(
        "window.scrollY === 0 && document.documentElement.scrollWidth <= innerWidth"
    )
    # The photo and label share a hit target. The caption must not cover the jar.
    for card in store.get_by_test_id("product-card").all():
        photo = card.locator(".product-art").bounding_box()
        caption = card.locator(".product-visual-label").bounding_box()
        assert photo and caption
        assert round(photo["y"] + photo["height"] - caption["y"], 2) <= 0
        assert caption["height"] < 32, caption

    boxes = []
    shortcut_backgrounds = set()
    for name, section in STORE_TOOLS:
        link = tools.get_by_role("link", name=name, exact=True)
        expect(link).to_have_attribute("href", f"#{section}")
        arrow = link.locator(".store-tool-arrow")
        expect(arrow).to_be_visible()
        expect(arrow).to_have_attribute("aria-hidden", "true")
        assert arrow.evaluate(
            "e => getComputedStyle(e).color !== getComputedStyle(e.parentElement).color"
        )
        box = link.bounding_box()
        assert box and round(min(box["width"], box["height"]), 3) >= 44, box
        assert 0 <= box["x"] and box["x"] + box["width"] <= width, box
        style = link.evaluate("""e => {
            const s = getComputedStyle(e);
            return [s.borderTopStyle, s.borderTopWidth, s.backgroundColor];
        }""")
        assert style[0] not in ("none", "hidden") and style[1] != "0px", style
        shortcut_backgrounds.add(style[2])
        boxes.append(box)

    first, second, third, fourth = boxes
    assert first["y"] == pytest.approx(second["y"], abs=1), boxes
    assert third["y"] == pytest.approx(fourth["y"], abs=1), boxes
    assert first["x"] == pytest.approx(third["x"], abs=1), boxes
    assert second["x"] == pytest.approx(fourth["x"], abs=1), boxes
    assert second["x"] - (first["x"] + first["width"]) >= 4, boxes
    assert third["y"] - (first["y"] + first["height"]) >= 4, boxes
    assert cta.evaluate("e => getComputedStyle(e).backgroundColor") not in shortcut_backgrounds

    recipes = tools.get_by_role("link", name="Recetario", exact=True)
    meat = tools.get_by_role("link", name="Calculador de carne", exact=True)
    recipes.focus()
    include_links = sys.platform == "darwin" and browser_name == "webkit"
    page.keyboard.press("Alt+Tab" if include_links else "Tab")
    expect(meat).to_be_focused()
    page.keyboard.press("Enter")
    expect(page).to_have_url(re.compile(r"#carne$"))
    expect(page.locator("#carne")).to_be_focused()
