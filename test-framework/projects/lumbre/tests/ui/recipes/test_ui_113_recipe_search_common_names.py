import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-113", "Common recipe names lead to canonical recipes already in the catalog")
def test_recipe_search_common_names(portal, test_log):
    recipes = portal.locator("#recetas")
    search = recipes.get_by_role("textbox", name="Buscar recetas", exact=True)
    cards = recipes.get_by_test_id("recipe-card")

    for query, title in (
        ("pecho de res en ahumador", "Brisket"),
        ("cerdo deshebrado", "Pulled pork"),
        ("hamburguesa", "Hamburguesas"),
    ):
        with test_log.step(f"Find {title} using {query}"):
            search.fill(query)
            expect(cards.get_by_role("heading", level=3)).to_have_text([title])
            expect(recipes.get_by_test_id("recipe-search-empty")).to_have_count(0)
