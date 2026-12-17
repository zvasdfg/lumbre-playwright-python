import re
import sys

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.fire_planner import FirePlanner
from projects.lumbre.components.ingredient_lab import IngredientLab
from projects.lumbre.data.cases import BLEND_COMPONENT_IDS

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.accessibility]

RED = "rgb(123, 37, 27)"
WHITE = "rgb(255, 255, 255)"
INK = "rgb(17, 17, 17)"

# Background, text and (for outlined controls) the visible edge.
RED_FILL = (RED, WHITE, None)
RED_OUTLINE = (WHITE, RED, RED)
INK_FILL = (INK, WHITE, None)
INK_OUTLINE = (WHITE, INK, INK)
PAPER_FILL = (WHITE, INK, None)
PAPER_OUTLINE = ("rgba(0, 0, 0, 0)", WHITE, WHITE)


def assert_action(control, palette, *, hit_target=None):
    background, text, edge = palette
    target = control if hit_target is None else hit_target
    expect(target).to_be_enabled()
    expect(control).to_be_visible()
    control.page.mouse.move(0, 0)  # Check rest, not a transient hover color.
    expect(control).to_have_css("background-color", background)
    expect(control).to_have_css("color", text)
    if edge:
        expect(control).to_have_css("border-top-color", edge)
        expect(control).to_have_css("border-top-style", "solid")
        expect(control).not_to_have_css("border-top-width", "0px")
    box = target.bounding_box()
    # Firefox can report a 44px box as 43.999969px at fractional coordinates.
    assert box and round(min(box["width"], box["height"]), 3) >= 44, box


def assert_print_button(page, sheet):
    print_button = sheet.get_by_role("button", name="Imprimir ficha", exact=True)
    assert_action(print_button, INK_OUTLINE)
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


@pytest.mark.case("UI-117", "Store, recipe and utility actions have distinct visual priorities")
def test_portal_action_color_contract(portal, app_url, test_log, browser_name):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    base = app_url.rstrip("/")

    with test_log.step("Recognize store actions and the product print button"):
        card = page.get_by_test_id("product-card").first
        product_name = card.get_by_role("heading", level=2).inner_text()
        open_product = card.get_by_role("button", name=f"Ver ficha de {product_name}", exact=True)
        label = open_product.locator(".product-visual-label")
        assert_action(label, RED_OUTLINE, hit_target=open_product)
        assert_action(page.locator("header .almanac-trigger"), RED_OUTLINE)
        buy = card.get_by_role("link", name=re.compile(r"^Comprar .* en la tienda$", re.I))
        assert_action(buy, RED_FILL)
        open_product.focus()
        # With macOS default keyboard access, WebKit traverses links with Option+Tab.
        include_links = sys.platform == "darwin" and browser_name == "webkit"
        page.keyboard.press("Alt+Tab" if include_links else "Tab")
        expect(buy).to_be_focused()
        # White text with a currentColor outline is not a visible ring on the white card.
        expect(buy).not_to_have_css("outline-color", WHITE)
        expect(buy).to_have_css("outline-style", "solid")
        open_product.click()
        product = page.get_by_role("dialog", name=product_name, exact=True)
        purchase = product.get_by_role("link", name=re.compile(r"^Comprar en la tienda", re.I))
        assert_action(purchase, RED_FILL)
        assert_action(product.locator(".product-share-button"), INK_OUTLINE)
        assert_action(product.locator("[data-product-recipe]").first, INK_OUTLINE)
        assert_print_button(page, product)
        product.get_by_role("button", name="Cerrar ficha de producto", exact=True).click()
        expect(product).to_be_hidden()
        expect(open_product).to_be_focused()

    with test_log.step("Distinguish recipe and planning actions from filters and citations"):
        recipes = page.locator("#recetas")
        active_filter = recipes.locator('.filter-group button[aria-pressed="true"]')
        expect(active_filter).to_have_css("background-color", INK)
        expect(active_filter).to_have_css("color", WHITE)
        check = active_filter.evaluate("el => getComputedStyle(el, '::before').borderBottomWidth")
        assert check == "2px"
        recipe_card = recipes.get_by_test_id("recipe-card").first
        recipe_name = recipe_card.get_by_role("heading", level=3).inner_text()
        open_recipe = recipe_card.get_by_role("button", name=re.compile(r"^Ver receta ", re.I))
        assert_action(open_recipe, INK_FILL)
        assert_action(recipes.locator('.recipe-pagination [aria-current="page"]'), INK_FILL)
        previous = recipes.get_by_role("button", name=re.compile(r"Anterior", re.I))
        expect(previous).to_be_disabled()
        expect(previous).not_to_have_css("background-color", RED)
        open_recipe.click()
        recipe = page.get_by_role("dialog", name=recipe_name, exact=True)
        portions = recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True)
        fuel = recipe.get_by_role("button", name="Calcular combustible", exact=True)
        assert_action(portions, INK_FILL)
        assert_action(fuel, INK_OUTLINE)
        expect(recipe.locator(".connected-context h3")).to_have_css("color", INK)
        expect(recipe.locator("#recipe-ingredients-heading")).to_have_css("color", RED)
        jump = recipe.locator(".recipe-jump-links a").first
        expect(jump).to_have_css("color", INK)
        expect(jump).to_have_css("text-decoration-line", "underline")
        seasoning = recipe.get_by_role("button", name=re.compile(r"^Ver ficha del sazonador"))
        assert_action(seasoning, RED_OUTLINE)
        reference = recipe.locator(".recipe-sources a").first
        expect(reference).to_have_css("text-decoration-line", "underline")
        assert_print_button(page, recipe)
        recipe.get_by_role("button", name="Cerrar ficha de receta", exact=True).click()

    with test_log.step("Keep calls to action recognizable in the calculators and fire plan"):
        page.goto(base + "/#carne")
        meat = page.locator("#carne")
        for label in ("Copiar lista", "Imprimir lista", "Ver receta"):
            assert_action(meat.get_by_role("button", name=label, exact=True), INK_OUTLINE)
        assert_action(meat.get_by_role("button", name=re.compile("^Ver sazonador")), RED_OUTLINE)
        calculate_fuel = meat.get_by_role("button", name="Calcular combustible", exact=True)
        assert_action(calculate_fuel, INK_FILL)
        people = meat.get_by_label("Personas", exact=True)
        people.fill("0")
        expect(calculate_fuel).to_be_disabled()
        expect(calculate_fuel).not_to_have_css("background-color", INK)
        people.fill("4")
        assert_action(calculate_fuel, INK_FILL)
        calculate_fuel.click()
        quick = page.get_by_test_id("quick-fire-planner")
        assert_action(quick.get_by_role("button", name="Calcular carne", exact=True), PAPER_FILL)
        assert_action(quick.get_by_role("button", name="Ver receta", exact=True), PAPER_OUTLINE)
        planner = FirePlanner(page)
        planner.configure("asar", "kettle", "briquetas")
        build = planner.editor.get_by_role("button", name="Construir plan de fuego", exact=True)
        assert_action(build, PAPER_FILL)
        planner.build()
        print_plan = planner.editor.get_by_role("button", name="Imprimir / PDF", exact=True)
        assert_action(print_plan, INK_OUTLINE)

    with test_log.step("Use inverse controls on the dark header and ink to design and save a blend"):
        page.goto(base + "/#laboratorio")
        lab = IngredientLab(page)
        ids = BLEND_COMPONENT_IDS[:2]
        example = page.get_by_role("button", name="Usar ejemplo", exact=True)
        assert_action(example, PAPER_OUTLINE)
        first = lab.lookup(ids[0])
        assert_action(first.get_by_role("button", name="Agregar sal kosher", exact=True), INK_OUTLINE)
        specimen = first.get_by_role("button", name="Ver ficha de sal kosher", exact=True)
        assert_action(specimen, ("rgba(0, 0, 0, 0)", INK, None))
        expect(specimen).to_have_css("cursor", "pointer")
        specimen.click()
        panel = page.get_by_role("dialog", name="sal kosher", exact=True)
        assert_action(panel.get_by_role("button", name="Agregar a la fórmula", exact=True), INK_FILL)
        panel.get_by_role("button", name="Cerrar ficha", exact=True).click()
        for ingredient in ids:
            lab.add(ingredient)
        assert_action(page.get_by_role("button", name="Calcular dosis", exact=True), INK_OUTLINE)
        page.get_by_label("Nombre de tu mezcla", exact=True).fill("QA acciones de mezcla")
        save = page.get_by_role("button", name="Guardar mezcla", exact=True)
        assert_action(save, INK_FILL)
        lab.save("QA acciones de mezcla")
        sheet = page.get_by_role("dialog", name="QA acciones de mezcla", exact=True)
        assert_print_button(page, sheet)
        lab.close_sheet()

    with test_log.step("Keep the Almanac entrance distinct from its page controls"):
        entrance = page.locator("header").get_by_role(
            "button", name=re.compile(r"^Almanaque", re.I)
        )
        assert_action(entrance, RED_OUTLINE)
        entrance.click()
        almanac = page.get_by_role("dialog", name="Almanaque de fuego", exact=True)
        open_almanac = almanac.get_by_role("button", name="Abrir el almanaque", exact=True)
        assert_action(open_almanac, INK_FILL)
        expect(open_almanac).to_be_in_viewport(ratio=0.999)
        caption = almanac.locator(".almanac-cover-description")
        artwork = almanac.locator(".almanac-cover-art")
        assert caption.evaluate("e => parseFloat(getComputedStyle(e).fontSize)") >= 13
        art, text = artwork.bounding_box(), caption.bounding_box()
        assert text["y"] >= art["y"] + art["height"] or text["x"] >= art["x"] + art["width"]
        expect(almanac.get_by_role("button", name="Página anterior", exact=True)).to_be_disabled()
        open_almanac.click()
        expect(almanac.get_by_test_id("almanac-page-status")).to_contain_text("DOC. 001")
        assert_action(almanac.get_by_role("button", name="Copiar enlace de esta lámina"), PAPER_OUTLINE)
