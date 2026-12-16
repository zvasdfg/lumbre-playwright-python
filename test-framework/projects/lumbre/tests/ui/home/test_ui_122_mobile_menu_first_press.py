import re

import pytest
from playwright.sync_api import expect


pytestmark = [
    pytest.mark.ui,
    pytest.mark.portal,
    pytest.mark.regression,
    pytest.mark.navigation,
    pytest.mark.accessibility,
    pytest.mark.cross_browser,
    pytest.mark.browser_context_args(has_touch=True),
]


@pytest.mark.case("UI-122", "A mobile drawer link works on the first touch or click")
@pytest.mark.parametrize("activation", ["tap", "click"])
@pytest.mark.parametrize("width,height", [(320, 568), (390, 844)])
def test_mobile_menu_first_press(page, app_url, width, height, activation):
    page.set_viewport_size({"width": width, "height": height})
    page.goto(app_url.rstrip("/") + "/")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    menu = page.locator(".mobile-nav")
    summary = menu.locator("summary")

    for name, section in (
        ("Calculador de carne", "carne"),
        ("Calculador de combustible", "planificador"),
        ("Blend Creator", "laboratorio"),
        ("Método", "metodo"),
    ):
        # A real pointer press on an anchor need not focus the anchor in
        # WebKit. Start with the summary focused to cover that transition.
        summary.focus()
        getattr(summary, activation)()
        expect(menu).to_have_attribute("open", "")
        link = menu.get_by_role("link", name=name, exact=True)
        getattr(link, activation)()
        expect(page).to_have_url(re.compile(rf"#{section}$"))
        expect(menu).not_to_have_attribute("open", "")
        expect(page.locator(f"#{section}")).to_be_focused()
        if section == "laboratorio":
            # Check the real lazy-loaded control, not the narrower placeholder.
            heat = page.get_by_label("Primero, el fuego", exact=True)
            expect(heat).to_be_visible()
            heat.select_option("indirecto")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), section
