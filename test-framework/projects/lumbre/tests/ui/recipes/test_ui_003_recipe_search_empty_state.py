import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case(
    "UI-003", "An unmatched recipe query offers catalog suggestions and an accessible reset"
)
def test_recipe_search_empty_state(portal, test_log):
    if portal.viewport_size["width"] < 520:
        portal.set_viewport_size({"width": 320, "height": 568})
    recipes = portal.locator("#recetas")
    cards = recipes.get_by_test_id("recipe-card")
    search = recipes.get_by_role("textbox", name="Buscar recetas", exact=True)
    clear = recipes.get_by_role("button", name="Limpiar búsqueda", exact=True)
    empty = recipes.get_by_test_id("recipe-search-empty")

    with test_log.step("Search for a recipe that does not exist"):
        expect(clear).to_be_disabled()
        recipes.get_by_role("button", name="Ir a página 2", exact=True).click()
        expect(recipes.get_by_test_id("recipe-page-status")).to_contain_text("7–12 de 14 recetas")
        search.fill("zz-no-recipe-zz")
        expect(cards).to_have_count(0)
        expect(empty).to_contain_text("No tenemos una receta compatible con esa búsqueda.")
        expect(empty.get_by_role("button", name=re.compile(r"^Ver receta "))).to_have_count(0)
        expect(empty.get_by_role("button", name="Explorar todas las recetas", exact=True)).to_be_visible()

    with test_log.step("Reset by keyboard, restore the browsing page, and return focus to the search field"):
        clear.press("Enter")
        expect(search).to_have_value("")
        expect(search).to_be_focused()
        expect(clear).to_be_disabled()
        expect(empty).to_have_count(0)
        expect(cards).to_have_count(6)
        expect(recipes.get_by_test_id("recipe-page-status")).to_contain_text("7–12 de 14 recetas")

    with test_log.step("A nearby suggestion opens an actual chicken recipe"):
        search.fill("pollo a la naranja")
        expect(cards).to_have_count(0)
        suggestions = empty.get_by_role("button", name=re.compile(r"^Ver receta "))
        expect(suggestions.first).to_be_visible()
        assert 1 <= suggestions.count() <= 3
        chicken_title = r"(?:Pollo entero asado|Pollo en piezas|Pechuga de pollo)"
        chicken_options = empty.get_by_role("button", name=re.compile(fr"^Ver receta {chicken_title}$"))
        expect(chicken_options).to_have_count(suggestions.count())
        chicken = chicken_options.first
        chicken.click()
        sheet = portal.get_by_role("dialog", name=re.compile(fr"^{chicken_title}$"))
        expect(sheet).to_be_visible()
        sheet.get_by_role("button", name="Cerrar ficha de receta", exact=True).click()
        expect(chicken).to_be_focused()

    with test_log.step("Offer a matching recipe outside the family without silently changing the filter"):
        pork = recipes.get_by_role("button", name="Cerdo", exact=True)
        pork.click()
        search.fill("pecho de res en ahumador")
        expect(cards).to_have_count(0)
        brisket = empty.get_by_role("button", name="Ver receta Brisket", exact=True)
        brisket.click()
        sheet = portal.get_by_role("dialog", name="Brisket", exact=True)
        expect(sheet).to_be_visible()
        sheet.get_by_role("button", name="Cerrar ficha de receta", exact=True).click()
        expect(pork).to_have_attribute("aria-pressed", "true")
        clear.click()
        expect(search).to_be_focused()
        expect(pork).to_have_attribute("aria-pressed", "true")
        expect(cards.get_by_role("heading", level=3)).to_have_text(
            ["Costillar de cerdo", "Cerdo asado · lomo o bistec", "Pulled pork"]
        )
