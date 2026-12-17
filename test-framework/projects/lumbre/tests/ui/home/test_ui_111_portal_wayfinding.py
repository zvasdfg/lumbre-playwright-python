import re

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
    ("Laboratorio", "laboratorio"),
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


@pytest.mark.parametrize("width,height", [(320, 568), (390, 844), (768, 1024), (1440, 900)])
@pytest.mark.case("UI-111", "Store-first layout, keyboard navigation and contextual links")
def test_portal_wayfinding(page, app_url, width, height, browser_name, new_context):
    page.set_viewport_size({"width": width, "height": height})
    page.emulate_media(reduced_motion="reduce")
    origin = app_url.rstrip("/")
    page.goto(origin + "/")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    home = page.get_by_role("link", name="Lumbre, inicio", exact=True)
    expect(home).to_have_attribute("href", "#inicio")
    expect(home).to_have_text("")
    expect(home.locator("img")).to_have_attribute("src", "/brand/lumbre-mark-header.png")
    expect(page.locator(".footer-brand img")).to_have_attribute("src", "/brand/lumbre-mark-white.png")
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    headings = page.locator(
        "#recetas .section-heading h2, #carne .meat-heading h2, "
        "#planificador .quick-fire-heading h2"
    )
    metrics = headings.evaluate_all("""nodes => nodes.map(node => {
        const style = getComputedStyle(node);
        return [style.fontFamily, style.fontSize, style.fontStyle, style.lineHeight];
    })""")
    assert len(metrics) == 3 and metrics[0] == metrics[1] == metrics[2], metrics
    assert "ui-monospace" in metrics[0][0]
    if width == 320:
        first_purchase = page.locator("#tienda .product-store-link").first.bounding_box()
        assert first_purchase and 0 <= first_purchase["y"] and (
            first_purchase["y"] + first_purchase["height"] <= height
        ), first_purchase
    assert page.evaluate("""ids => {
        const positions = ids.map(id => {
            const target = document.getElementById(id);
            return target ? target.getBoundingClientRect().top : null;
        });
        const footer = document.querySelector('footer').getBoundingClientRect().top;
        return positions.every((top, i) => top !== null && (i === 0 || top > positions[i - 1]))
            && footer > positions.at(-1);
    }""", list(WAYPOINTS)), "Physical page order must match the visible navigation"

    menu = page.locator(".site-header .mobile-nav")
    mobile = width <= 850
    if mobile:
        expect(menu).to_be_visible()
        navigation = menu
        summary = menu.locator("summary")
        summary.focus()
        page.keyboard.press("Enter")
        expect(menu).to_have_attribute("open", "")
        boxes = [link.bounding_box() for link in navigation.locator(ANCHORS).all()]
        assert len(boxes) == len(WAYPOINTS)
        assert all(box and box["height"] >= 44 and box["width"] >= 44 and 0 <= box["x"]
                   and box["x"] + box["width"] <= width and 0 <= box["y"]
                   and box["y"] + box["height"] <= height for box in boxes), boxes
        page.keyboard.press("Escape")
        expect(menu).not_to_have_attribute("open", "")
        expect(summary).to_be_focused()
    else:
        navigation = page.get_by_role("navigation", name="Navegación principal", exact=True)
        expect(navigation).to_be_visible()
        expect(menu).to_be_hidden()

    for links in (navigation.locator(ANCHORS), page.locator("footer").locator(ANCHORS)):
        hashes = links.evaluate_all("links => links.map(link => link.hash)")
        assert hashes == [f"#{s}" for s in WAYPOINTS]
    expect(page.locator('footer a[href="#laboratorio"]')).to_have_accessible_name("Laboratorio")
    expect_active_section(navigation, "tienda")

    for i, section in enumerate(WAYPOINTS):
        if mobile:
            summary.focus()
            page.keyboard.press("Enter")
            expect(menu).to_have_attribute("open", "")
        link = navigation.locator(f'a[href="#{section}"]')
        if i == 0:
            if not mobile:
                page.locator(".site-header .brand").focus()
            # WebKit on macOS uses Option+Tab to include links in keyboard navigation.
            page.keyboard.press("Alt+Tab" if browser_name == "webkit" else "Tab")
            expect(link).to_be_focused()
            page.keyboard.press("Enter")
        else:
            link.click()
        if mobile:
            expect(menu).not_to_have_attribute("open", "")
        expect_waypoint(page, navigation, section, focus=True)

    page.go_back()
    expect_waypoint(page, navigation, "laboratorio")
    page.go_forward()
    expect_waypoint(page, navigation, "metodo")
    method = page.locator("#metodo")
    expect(method.locator("article > a")).to_have_count(4)
    for number in ("004", "089", "004"):
        link = method.locator(f'a[href="?lamina={number}#metodo"]')
        link.click()
        expect(page.get_by_test_id("almanac-page-status")).to_contain_text(f"DOC. {number}")
        page.keyboard.press("Escape")
        expect(link).to_be_focused()
        expect(page).to_have_url(origin + "/#metodo")
    for destination in ("planificador", "laboratorio"):
        method.locator(f'a[href="#{destination}"]').click()
        expect_waypoint(page, navigation, destination, focus=True)
        page.go_back()
        expect_waypoint(page, navigation, "metodo")
    page.goto("about:blank")
    page.goto(origin + "/#laboratorio")
    expect_waypoint(page, navigation, "laboratorio", focus=True)
    page.locator("#carne").evaluate("e => e.scrollIntoView({block: 'start', behavior: 'instant'})")
    expect_active_section(navigation, "carne")
    expect(page).to_have_url(re.compile(r"#laboratorio$"))

    if width == 1440:
        # Use a cold context: WebKit can otherwise reuse the module from the
        # previous navigation before the interception handler gets a chance.
        cold = new_context().new_page()
        cold.set_viewport_size({"width": width, "height": height})
        cold.emulate_media(reduced_motion="reduce")
        cold_nav = cold.get_by_role("navigation", name="Navegación principal", exact=True)
        lab_script = re.compile(r"/ingredient-lab-[^/]+\.js$")
        held = []
        cold.route(lab_script, lambda route: held.append(route))
        with cold.expect_request(lab_script):
            cold.goto(origin + "/?qa=deferred-anchor#metodo", wait_until="domcontentloaded")
        expect(cold.locator('#laboratorio > [aria-busy="true"]')).to_be_visible()
        expect_waypoint(cold, cold_nav, "metodo", focus=True)
        assert len(held) == 1
        held[0].continue_()
        expect(cold.locator('#laboratorio > [aria-busy="true"]')).to_have_count(0)
        expect_waypoint(cold, cold_nav, "metodo", focus=True)

        # A second layout pass above the destination must not switch the active
        # link back to Laboratorio. Disable native anchoring to isolate our own.
        cold.evaluate("""async () => {
            document.documentElement.style.overflowAnchor = 'none';
            const lab = document.getElementById('laboratorio');
            lab.style.paddingBottom = '48px';
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }""")
        cold.wait_for_function("""() => Math.abs(document.getElementById('metodo').getBoundingClientRect().top
            - document.querySelector('.site-header').getBoundingClientRect().bottom) <= 2""", timeout=3000)
        expect_waypoint(cold, cold_nav, "metodo", focus=True)

        # Once the user scrolls back, later layout updates cannot force a jump.
        cold.mouse.wheel(0, -260)
        expect_active_section(cold_nav, "laboratorio")
        cold.wait_for_function("() => document.getElementById('metodo').getBoundingClientRect().top > 200")
        cold.evaluate("""async () => {
            document.getElementById('laboratorio').style.paddingBottom = '60px';
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }""")
        expect_active_section(cold_nav, "laboratorio")
        assert cold.locator("#metodo").bounding_box()["y"] > 200
