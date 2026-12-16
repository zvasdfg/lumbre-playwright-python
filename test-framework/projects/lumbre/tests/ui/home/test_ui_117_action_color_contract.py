import re

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.fire_planner import FirePlanner
from projects.lumbre.components.ingredient_lab import IngredientLab
from projects.lumbre.data.cases import BLEND_COMPONENT_IDS, lab_sample_amounts


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.accessibility]

RED = "rgb(123, 37, 27)"
WHITE = "rgb(255, 255, 255)"


def assert_red_action(page, control, *, hit_target=None):
    target = control if hit_target is None else hit_target
    expect(target).to_be_enabled()
    expect(control).to_be_visible()
    page.mouse.move(0, 0)  # Check the unhovered action, not a transient hover color.
    expect(control).to_have_css("background-color", RED)
    expect(control).to_have_css("color", WHITE)
    box = target.bounding_box()
    assert box and box["width"] >= 44 and box["height"] >= 44, box


def assert_print_button(page, sheet):
    print_button = sheet.get_by_role("button", name="Imprimir ficha", exact=True)
    assert_red_action(page, print_button)
    page.evaluate("window.print = () => { window.ui117PrintRequested = true; }")
    print_button.click()
    assert page.evaluate("window.ui117PrintRequested === true")
    page.evaluate("delete window.ui117PrintRequested")
    try:
        page.emulate_media(media="print")
        expect(sheet).to_be_visible()
        expect(print_button).to_be_hidden()
    finally:
        page.emulate_media(media="screen")
    expect(print_button).to_be_visible()


@pytest.mark.case("UI-117", "Primary actions keep a recognizable red treatment across the portal")
def test_portal_action_color_contract(portal, app_url, test_log):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    base = app_url.rstrip("/")

    with test_log.step("Recognize store actions and the product print button"):
        card = page.get_by_test_id("product-card").first
        product_name = card.get_by_role("heading", level=2).inner_text()
        open_product = card.get_by_role("button", name=f"Ver ficha de {product_name}", exact=True)
        assert_red_action(page, open_product.locator(".product-visual-label"), hit_target=open_product)
        buy = card.get_by_role("link", name=re.compile(r"^Comprar .* en la tienda$", re.I))
        assert_red_action(page, buy)
        open_product.focus()
        page.keyboard.press("Tab")
        expect(buy).to_be_focused()
        # White text with a currentColor outline is not a visible ring on the white card.
        expect(buy).not_to_have_css("outline-color", WHITE)
        expect(buy).to_have_css("outline-style", "solid")
        open_product.click()
        product = page.get_by_role("dialog", name=product_name, exact=True)
        assert_red_action(page, product.get_by_role("link", name=re.compile(r"^Comprar en la tienda", re.I)))
        assert_print_button(page, product)
        product.get_by_role("button", name="Cerrar ficha de producto", exact=True).click()
        expect(product).to_be_hidden()
        expect(open_product).to_be_focused()

    with test_log.step("Distinguish recipe and planning actions from filters and citations"):
        recipes = page.locator("#recetas")
        recipe_card = recipes.get_by_test_id("recipe-card").first
        recipe_name = recipe_card.get_by_role("heading", level=3).inner_text()
        open_recipe = recipe_card.get_by_role("button", name=re.compile(r"^Ver receta ", re.I))
        assert_red_action(page, open_recipe)
        previous = recipes.get_by_role("button", name=re.compile(r"Anterior", re.I))
        expect(previous).to_be_disabled()
        expect(previous).not_to_have_css("background-color", RED)
        open_recipe.click()
        recipe = page.get_by_role("dialog", name=recipe_name, exact=True)
        assert_red_action(page, recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True))
        assert_red_action(page, recipe.get_by_role("button", name="Calcular combustible", exact=True))
        assert_red_action(page, recipe.get_by_role("button", name=re.compile(r"^Ver ficha del sazonador")))
        reference = recipe.locator(".recipe-sources a").first
        expect(reference).to_have_css("text-decoration-line", "underline")
        assert_print_button(page, recipe)
        recipe.get_by_role("button", name="Cerrar ficha de receta", exact=True).click()

    with test_log.step("Keep calls to action recognizable in the calculators and fire plan"):
        page.goto(base + "/#carne")
        meat = page.locator("#carne")
        assert_red_action(page, meat.get_by_role("button", name="Copiar lista", exact=True))
        assert_red_action(page, meat.get_by_role("button", name="Imprimir lista", exact=True))
        calculate_fuel = meat.get_by_role("button", name="Calcular combustible", exact=True)
        assert_red_action(page, calculate_fuel)
        people = meat.get_by_label("Personas", exact=True)
        people.fill("0")
        expect(calculate_fuel).to_be_disabled()
        expect(calculate_fuel).not_to_have_css("background-color", RED)
        people.fill("4")
        expect(calculate_fuel).to_be_enabled()
        calculate_fuel.click()
        quick = page.get_by_test_id("quick-fire-planner")
        assert_red_action(page, quick.get_by_role("button", name="Calcular carne", exact=True))
        assert_red_action(page, quick.get_by_role("button", name="Ver receta", exact=True))
        planner = FirePlanner(page)
        planner.configure("asar", "kettle", "briquetas")
        assert_red_action(page, planner.editor.get_by_role("button", name="Construir plan de fuego", exact=True))
        planner.build()
        assert_red_action(page, planner.editor.get_by_role("button", name="Imprimir / PDF", exact=True))

    with test_log.step("Open and print a blend with the same red actions"):
        page.goto(base + "/#laboratorio")
        lab = IngredientLab(page)
        ids = BLEND_COMPONENT_IDS[:2]
        first = lab.card(ids[0])
        lab.expand(lab.family(first))
        assert_red_action(page, first.get_by_role("button", name="Agregar", exact=True))
        for ingredient in ids:
            lab.add(ingredient)
        for ingredient, grams in lab_sample_amounts(ids).items():
            lab.set_grams(ingredient, grams)
        save = page.get_by_role("button", name="Guardar en esta sesión", exact=True)
        assert_red_action(page, save)
        lab.save("QA acciones rojas")
        sheet = page.get_by_role("dialog", name="QA acciones rojas", exact=True)
        assert_print_button(page, sheet)
        lab.close_sheet()

    with test_log.step("Keep the Almanac entrance distinct from its page controls"):
        page.locator("header").get_by_role("button", name=re.compile(r"^Almanaque", re.I)).click()
        almanac = page.get_by_role("dialog", name="Almanaque de fuego", exact=True)
        open_almanac = almanac.get_by_role("button", name="Abrir el almanaque", exact=True)
        assert_red_action(page, open_almanac)
        expect(almanac.get_by_role("button", name="Página anterior", exact=True)).to_be_disabled()
        open_almanac.click()
        expect(almanac.get_by_test_id("almanac-page-status")).to_contain_text("DOC. 001")
