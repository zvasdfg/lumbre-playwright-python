import re

import pytest
from playwright.sync_api import expect


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-130", "The selected oven variant and the print scope survive the trip to a recipe")
def test_oven_sheet_and_print_context(portal):
    page = portal
    page.goto(page.url.split("#")[0] + "#planificador")
    fire = page.get_by_test_id("quick-fire-planner")
    fire.get_by_label("Preparación", exact=True).select_option("costilla-cerdo")
    fire.get_by_label("Equipo", exact=True).select_option("horno_electrico")
    fire.get_by_label("Cómo preparar el costillar", exact=True).select_option("hornear")
    expect(fire.locator(".quick-fire-facts")).to_contain_text("1 h 30 min–2 h")
    fire.get_by_role("button", name="Ver receta", exact=True).click()
    recipe = page.get_by_role("dialog", name="Costillar de cerdo", exact=True)
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("1 h 30 min–2 h en horno")
    expect(recipe.locator(".recipe-sheet-meta")).not_to_contain_text("4–5 h")
    recipe.get_by_role("link", name="Ingredientes", exact=True).click()
    expect(recipe.get_by_role("heading", name="Ingredientes", exact=True)).to_be_focused()
    recipe.get_by_role("button", name="Ver ficha del sazonador LMB-F-003").click()
    page.get_by_role("button", name="Volver a la receta", exact=True).click()
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("Hornear sin humo")
    recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
    meat = page.locator("#carne")
    meat.get_by_label("Personas", exact=True).fill("8")
    meat.get_by_role("button", name="Ver receta", exact=True).click()
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("1 h 30 min–2 h en horno")
    expect(recipe.get_by_role("button", name="Imprimir receta base", exact=True)).to_be_visible()
    expect(recipe.get_by_role("region", name="Herramientas para esta receta")).to_contain_text("8 personas")
    page.emulate_media(media="print")
    expect(recipe.get_by_role("region", name="Herramientas para esta receta")).to_be_hidden()
    expect(recipe.get_by_role("button", name="Imprimir receta base", exact=True)).to_be_hidden()
    page.emulate_media(media="screen")
