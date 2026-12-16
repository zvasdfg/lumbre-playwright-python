import re

import pytest
from playwright.sync_api import expect


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.recipes, pytest.mark.regression]


@pytest.mark.cross_browser
@pytest.mark.case("UI-124", "El calculador sigue la última variante del costillar sin sustituir el equipo")
def test_oven_recipe_fuel_roundtrip(portal):
    page = portal
    origin = page.url.split("#", 1)[0]
    page.goto(origin + "#planificador")
    fuel = page.get_by_test_id("quick-fire-planner")
    equipment = fuel.get_by_label("Equipo", exact=True)
    equipment.select_option("offset")

    page.goto(origin + "#recetas")
    recipes = page.locator("#recetas")
    recipes.get_by_role("textbox", name="Buscar recetas", exact=True).fill("costillas de cerdo al horno")
    recipes.get_by_role("button", name="Ver receta Costillar de cerdo", exact=True).click()
    recipe = page.get_by_role("dialog", name="Costillar de cerdo", exact=True)
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("1 h 30 min–2 h en horno")
    recipe.get_by_role("button", name="Calcular combustible", exact=True).click()

    expect(page).to_have_url(re.compile(r"#planificador$"))
    expect(fuel.get_by_label("Preparación", exact=True)).to_have_value("costilla-cerdo")
    expect(fuel.get_by_label("Cómo preparar el costillar", exact=True)).to_have_value("hornear")
    expect(equipment).to_have_value("offset")
    expect(fuel.locator(".quick-fire-facts")).to_contain_text("1 h 30 min–2 h")
    equipment.select_option("horno_electrico")
    expect(fuel.locator(".quick-fire-quantity")).to_contain_text("No necesitas combustible")
    fuel.get_by_role("button", name="Ver receta", exact=True).click()
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("1 h 30 min–2 h en horno")
    recipe.get_by_role("button", name="Cerrar ficha de receta", exact=True).click()

    # Same cut, same session: the smoker recipe must supersede the oven variant.
    page.goto(origin + "#recetas")
    search = recipes.get_by_role("textbox", name="Buscar recetas", exact=True)
    search.fill("costillar de cerdo ahumado")
    recipes.get_by_role("button", name="Ver receta Costillar de cerdo", exact=True).click()
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("4–5 h en asador")
    recipe.get_by_role("button", name="Calcular combustible", exact=True).click()
    method = fuel.get_by_label("Cómo preparar el costillar", exact=True)
    facts = fuel.locator(".quick-fire-facts")
    expect(method).to_have_value("ahumar")
    expect(facts).to_contain_text("4–5 h")
    expect(facts).to_contain_text("125 °C")
    expect(equipment).to_have_value("horno_electrico")
    expect(fuel.locator(".quick-fire-quantity")).to_contain_text("Sin estimación para este equipo")

    # The reverse journey through the meat calculator must carry the variant too.
    equipment.select_option("kettle")
    page.goto(origin + "#recetas")
    search.fill("costillas de cerdo al horno")
    recipes.get_by_role("button", name="Ver receta Costillar de cerdo", exact=True).click()
    recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
    page.locator("#carne").get_by_role("button", name="Calcular combustible", exact=True).click()
    expect(method).to_have_value("hornear")
    expect(facts).to_contain_text("1 h 30 min–2 h")
    expect(facts).to_contain_text("177 °C")
    expect(equipment).to_have_value("kettle")
