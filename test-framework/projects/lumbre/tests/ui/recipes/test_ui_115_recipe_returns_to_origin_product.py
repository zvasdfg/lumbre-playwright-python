import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case(
    "UI-115", "Recipe and product sheets restore their origin and keep only one dialog open"
)
def test_related_recipe_returns_to_product(portal, test_log):
    page = portal
    product_name = "Sazonador para carne de res"
    product_card = page.get_by_role("button", name=f"Ver ficha de {product_name}", exact=True)
    product = page.get_by_role("dialog", name=product_name, exact=True)
    related = product.get_by_role("region", name="Recetas con este sazonador").get_by_role(
        "button", name="Ribeye sin hueso", exact=True,
    )
    recipe = page.get_by_role("dialog", name="Ribeye sin hueso", exact=True)
    recipe_back = recipe.get_by_role("button", name=re.compile(r"Volver al sazonador"))
    active_dialogs = page.get_by_role("dialog")

    product_card.click()
    expect(product).to_be_visible()
    for action in ("back", "Escape", "close", "cross-link"):
        with test_log.step(f"Return to the same product and trigger via {action}"):
            related.scroll_into_view_if_needed()
            related.focus()
            previous = product.evaluate("sheet => sheet.scrollTop")
            related.click()
            expect(recipe).to_be_visible()
            expect(active_dialogs).to_have_count(1)
            expect(recipe_back).to_be_visible()
            if action == "back":
                recipe_back.click()
            elif action == "Escape":
                page.keyboard.press("Escape")
            elif action == "close":
                recipe.get_by_role("button", name="Cerrar ficha de receta", exact=True).click()
            else:
                recipe.get_by_role("button", name="Ver ficha del sazonador LMB-F-002", exact=True).click()
            expect(product).to_be_visible()
            expect(active_dialogs).to_have_count(1)
            expect(related).to_be_focused()
            expect(product).to_have_js_property("scrollTop", previous)

    with test_log.step("Closing the restored product returns to its original store card"):
        product.get_by_role("button", name="Cerrar ficha de producto", exact=True).click()
        expect(active_dialogs).to_have_count(0)
        expect(product_card).to_be_focused()

    with test_log.step("A fresh catalog recipe still returns from its own product, not the prior one"):
        recipe_card = page.get_by_test_id("recipe-card").filter(
            has=page.get_by_role("heading", name="Pulled pork", exact=True)
        )
        search = page.locator("#recetas").get_by_role("textbox", name="Buscar recetas", exact=True)
        search.fill("cerdo deshebrado")
        recipe_card.get_by_role("button", name="Ver receta Pulled pork", exact=True).click()
        pork_recipe = page.get_by_role("dialog", name="Pulled pork", exact=True)
        expect(pork_recipe.get_by_role("button", name=re.compile(r"Volver al sazonador"))).to_have_count(0)
        pork_blend = pork_recipe.get_by_role("button", name="Ver ficha del sazonador LMB-F-003", exact=True)
        pork_blend.click()
        pork_product = page.get_by_role("dialog", name="Sazonador para carne de cerdo", exact=True)
        pork_product.get_by_role("button", name=re.compile(r"Volver a la receta")).click()
        expect(pork_recipe).to_be_visible()
        expect(active_dialogs).to_have_count(1)
        expect(pork_blend).to_be_focused()
        page.keyboard.press("Escape")
        expect(active_dialogs).to_have_count(0)
