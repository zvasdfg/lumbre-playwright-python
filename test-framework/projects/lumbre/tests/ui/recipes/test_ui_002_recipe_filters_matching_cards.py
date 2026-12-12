import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.recipes, pytest.mark.portal]


@pytest.mark.parametrize(("filter_name", "expected_titles"), [
    ("Res", ["Carne asada · arrachera o bistec", "Ribeye sin hueso", "Hamburguesas", "Costillar de res", "Brisket"]),
    ("Cerdo", ["Costillar de cerdo", "Cerdo asado · lomo o bistec", "Pulled pork"]),
    ("Pollo y pavo", ["Pollo entero asado", "Pollo en piezas", "Pechuga de pollo", "Pavo entero asado"]),
    ("Pescados y mariscos", ["Filete de pescado", "Camarones a la parrilla"]),
])
@pytest.mark.case("UI-002", "Recipe filters and search recover from empty results")
def test_recipe_search_and_filters(portal, filter_name, expected_titles):
    page = portal
    button = page.get_by_role("button", name=filter_name, exact=True)
    button.click()
    expect(button).to_have_attribute("aria-pressed", "true")
    titles = page.get_by_test_id("recipe-card").get_by_role("heading", level=3)
    expect(titles).to_have_text(expected_titles)
    title = expected_titles[-1]
    search = page.get_by_placeholder("Buscar receta...", exact=True)
    search.fill("zz-no-recipe-zz")
    expect(page.get_by_test_id("recipe-card")).to_have_count(0)
    search.fill(title)
    expect(page.get_by_test_id("recipe-card").first.locator("h3")).to_have_text(title)
    search.fill("")
    page.get_by_role("button", name="Todas", exact=True).click()
    expect(page.get_by_test_id("recipe-card")).to_have_count(6)
