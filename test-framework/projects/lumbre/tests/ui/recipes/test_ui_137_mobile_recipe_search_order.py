import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.parametrize("width,height", [(320, 568), (390, 844)])
@pytest.mark.case("UI-137", "Mobile recipe search is immediately available before the filters")
def test_mobile_recipe_search_order(page, app_url, width, height):
    page.set_viewport_size({"width": width, "height": height})
    page.emulate_media(reduced_motion="reduce")
    page.goto(app_url.rstrip("/") + "/#recetas")
    recipes = page.locator("#recetas")
    expect(recipes).to_be_focused()
    page.evaluate("document.fonts.ready")
    search = recipes.get_by_role("textbox", name="Buscar recetas", exact=True)
    clear = recipes.get_by_role("button", name="Limpiar búsqueda", exact=True)
    filters = recipes.get_by_role("group", name="Filtrar recetas", exact=True)
    expect(search).to_be_in_viewport(ratio=1)
    expect(clear).to_be_in_viewport(ratio=1)
    bar = page.locator(".site-header").bounding_box()
    field = search.bounding_box()
    group = filters.bounding_box()
    assert bar and field and group
    assert bar["y"] + bar["height"] <= field["y"]
    assert field["y"] + field["height"] <= group["y"]

    # Keyboard and visual order should agree. Empty search has no enabled reset.
    page.keyboard.press("Tab")
    expect(search).to_be_focused()
    page.keyboard.press("Tab")
    expect(filters.get_by_role("button", name="Todas", exact=True)).to_be_focused()
    pork = filters.get_by_role("button", name="Cerdo", exact=True)
    pork.click()
    search.fill("cerdo deshebrado")
    cards = recipes.get_by_test_id("recipe-card")
    expect(cards.get_by_role("heading", level=3)).to_have_text(["Pulled pork"])
    clear.click()
    expect(search).to_be_focused()
    expect(search).to_have_value("")
    expect(pork).to_have_attribute("aria-pressed", "true")
    expect(cards).to_have_count(3)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
