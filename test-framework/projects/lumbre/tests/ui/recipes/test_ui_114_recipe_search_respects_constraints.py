import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-114", "Incompatible recipes cannot appear as query matches or suggestions")
def test_recipe_search_respects_constraints(portal, test_log):
    recipes = portal.locator("#recetas")
    search = recipes.get_by_role("textbox", name="Buscar recetas", exact=True)
    cards = recipes.get_by_test_id("recipe-card")
    empty = recipes.get_by_test_id("recipe-search-empty")
    explore = empty.get_by_role("button", name="Explorar todas las recetas", exact=True)

    with test_log.step("Plural bone exclusion keeps only the boneless chicken recipe"):
        search.fill("pollo sin huesos")
        expect(recipes.get_by_role("button", name=re.compile(r"^Ver receta "))).to_have_count(1)
        breast = recipes.get_by_role("button", name="Ver receta Pechuga de pollo", exact=True)
        expect(breast).to_be_visible()

    for query in (
        "hamburguesas de lentejas",
        "huachinango entero al carbón",
        "pavo ahumado",
        "alitas de pollo ahumadas",
        "costillas de cerdo sin nada de azúcar",
        "pechuga de pollo sin usar ajo",
        "hamburguesas sin pimienta",
        "pulled pork sin chile",
        "pavo sin comino",
        "camarones sin nada de sal",
        "arrachera sin hongos",
        "brochetas sin camarones",
        "costillas de res sin huesos",
    ):
        with test_log.step(f"Do not swap ingredients, cuts, or cooking methods for {query}"):
            search.fill(query)
            expect(cards).to_have_count(0)
            expect(empty).to_contain_text("No tenemos una receta compatible con esa búsqueda.")
            expect(empty.get_by_role("button", name=re.compile(r"^Ver receta "))).to_have_count(0)
            expect(explore).to_be_enabled()

    with test_log.step("Exploring the full catalog is an explicit reset, including the category"):
        beef = recipes.get_by_role("button", name="Res", exact=True)
        beef.click()
        expect(beef).to_have_attribute("aria-pressed", "true")
        expect(cards).to_have_count(0)
        explore.click()
        expect(search).to_have_value("")
        all_categories = recipes.get_by_role("button", name="Todas", exact=True)
        expect(all_categories).to_have_attribute("aria-pressed", "true")
        expect(empty).to_have_count(0)
        expect(recipes.get_by_test_id("recipe-page-status")).to_contain_text("1–6 de 14 recetas")
