import re

import pytest
from playwright.sync_api import expect


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-121", "History, oven variant and the scope of printing stay consistent")
def test_product_address_and_back(portal):
    page = portal
    origin = page.url.split("#")[0]
    page.goto(origin + "#recetas")
    if page.viewport_size["width"] <= 850:
        page.locator(".mobile-nav summary").click()
        nav = page.get_by_role("navigation", name="Secciones del portal")
    else:
        nav = page.get_by_role("navigation", name="Navegación principal")
    nav.get_by_role("link", name="Tienda", exact=True).click()
    expect(page).to_have_url(re.compile(r"#tienda$"))
    page.get_by_role("button", name="Ver ficha de Sazonador para carne de res", exact=True).click()
    dialog = page.get_by_role("dialog", name="Sazonador para carne de res", exact=True)
    expect(dialog).to_be_visible()
    direct = page.url
    assert "sazonador=LMB-F-002" in direct
    page.go_back()
    expect(page).to_have_url(re.compile(r"#recetas$"))
    expect(dialog).to_have_count(0)
    expect(page.locator("#recetas")).to_be_focused()
    page.goto(direct)
    expect(dialog).to_be_visible()
    dialog.get_by_role("button", name="Cerrar ficha de producto").click()
    expect(dialog).to_have_count(0)
    assert "sazonador=" not in page.url
