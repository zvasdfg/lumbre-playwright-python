import re

import pytest
from playwright.sync_api import expect


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-123", "Oven search shows the time before and after opening the pork-rib recipe")
def test_oven_recipe_agrees_with_search_intent(portal):
    recipes = portal.locator("#recetas")
    search = recipes.get_by_role("textbox", name="Buscar recetas", exact=True)
    cards = recipes.get_by_test_id("recipe-card")
    oven_time = "1 h 30 min–2 h en horno"
    recipe = portal.get_by_role("dialog", name="Costillar de cerdo", exact=True)
    close = recipe.get_by_role("button", name="Cerrar ficha de receta", exact=True)
    meta = recipe.locator(".recipe-sheet-meta")

    search.fill("costillas de cerdo al horno")
    expect(cards).to_have_count(1)
    expect(cards.locator(".recipe-meta")).to_contain_text(oven_time)
    cards.get_by_role("button", name="Ver receta Costillar de cerdo", exact=True).click()
    expect(meta).to_contain_text(oven_time)
    expect(meta).not_to_contain_text("4–5 h")
    expect(recipe.locator(".recipe-content-note")).to_contain_text("Horno doméstico a 177 °C")
    close.click()

    search.fill("costillar de cerdo")
    expect(cards).to_have_count(1)
    expect(cards.locator(".recipe-meta")).to_contain_text("4–5 h")
    cards.get_by_role("button", name="Ver receta Costillar de cerdo", exact=True).click()
    expect(meta).to_contain_text("4–5 h en asador")
    expect(meta).not_to_contain_text(oven_time)
    close.click()

    recipes.get_by_role("button", name="Res", exact=True).click()
    search.fill("costillar de cerdo sin humo")
    expect(cards).to_have_count(0)
    empty = recipes.get_by_test_id("recipe-search-empty")
    expect(empty).to_contain_text("Coincidencias en otras categorías")
    suggestion = empty.get_by_role("button", name="Ver receta Costillar de cerdo", exact=True)
    expect(suggestion).to_contain_text(oven_time)
    expect(suggestion).to_have_accessible_description(oven_time)
    suggestion.click()
    expect(meta).to_contain_text(oven_time)
    close.click()

    recipes.get_by_role("button", name="Todas", exact=True).click()
    search.fill("costillas de cerdo ahumadas al horno")
    expect(cards).to_have_count(0)
    expect(empty).to_contain_text("No tenemos una receta compatible con esa búsqueda.")
    expect(empty.get_by_role("button", name=re.compile(r"^Ver receta "))).to_have_count(0)
