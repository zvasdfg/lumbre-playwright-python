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


@pytest.mark.case("UI-132", "The mobile drawer closes on Escape, outside focus or outside touch")
def test_mobile_menu_dismissal(page, app_url):
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(app_url.rstrip("/") + "/")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    menu = page.locator(".mobile-nav")
    summary = menu.locator("summary")

    summary.press("Enter")
    within_menu = menu.get_by_role("link", name="Recetario", exact=True)
    within_menu.focus()
    expect(menu).to_have_attribute("open", "")
    within_menu.press("Escape")
    expect(menu).not_to_have_attribute("open", "")
    expect(summary).to_be_focused()

    summary.press("Enter")
    home = page.get_by_role("link", name="Lumbre, inicio")
    home.focus()
    expect(menu).not_to_have_attribute("open", "")
    expect(home).to_be_focused()

    summary.press("Enter")
    expect(menu).to_have_attribute("open", "")
    # A non-focusable target outside the drawer also dismisses it.
    page.locator("#store-title").tap(position={"x": 4, "y": 4})
    expect(menu).not_to_have_attribute("open", "")

    summary.press("Enter")
    within_menu.press("Enter")
    expect(page).to_have_url(re.compile(r"#recetas$"))
    expect(page.locator("#recetas")).to_be_focused()
    expect(menu).not_to_have_attribute("open", "")
