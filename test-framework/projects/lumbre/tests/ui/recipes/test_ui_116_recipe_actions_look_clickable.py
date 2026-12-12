import re

import pytest
from playwright.sync_api import expect


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-116", "Connected recipe actions are distinguishable, touch-sized, and keyboard-operable")
def test_recipe_actions_look_clickable(portal, test_log):
    page = portal
    mobile = page.viewport_size["width"] < 520
    if mobile:
        page.set_viewport_size({"width": 320, "height": 640})

    recipe = page.get_by_role("dialog", name="Costillar de cerdo", exact=True)
    actions = recipe.locator(".connected-actions")
    meat_action = actions.get_by_role("button", name="Calcular carne para esta receta", exact=True)
    fuel_action = actions.get_by_role("button", name="Calcular combustible", exact=True)

    with test_log.step("Open a recipe and inspect the two plan actions at rest"):
        page.get_by_role("textbox", name="Buscar recetas", exact=True).fill("costillar de cerdo")
        page.get_by_role("button", name="Ver receta Costillar de cerdo", exact=True).click()
        expect(recipe).to_be_visible()

        for button in (meat_action, fuel_action):
            expect(button).to_be_visible()
            metrics = button.evaluate("""el => {
                const {width, height} = el.getBoundingClientRect();
                const style = getComputedStyle(el);
                const hasBorder = ["Top", "Right", "Bottom", "Left"].every(edge =>
                    style[`border${edge}Style`] === "solid" && parseFloat(style[`border${edge}Width`]) >= 1
                );
                const canvas = document.createElement("canvas");
                canvas.width = canvas.height = 1;
                const ctx = canvas.getContext("2d", {willReadFrequently: true});
                const draw = color => { ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); };
                const luminance = () => [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
                    .map(v => v / 255)
                    .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
                    .reduce((result, value, index) => result + value * [.2126, .7152, .0722][index], 0);
                const surfaces = [];
                for (let node = el; node; node = node.parentElement) {
                    surfaces.unshift(getComputedStyle(node).backgroundColor);
                }
                draw("white");
                surfaces.forEach(draw);
                const background = luminance();
                draw(style.color);
                const foreground = luminance();
                const contrast = (Math.max(background, foreground) + .05) / (Math.min(background, foreground) + .05);
                return {width, height, hasBorder, contrast};
            }""")
            assert metrics["width"] >= 44 and metrics["height"] >= 44 and metrics["hasBorder"], metrics
            assert metrics["contrast"] >= 4.5, metrics
            expect(button.locator("[aria-hidden='true']")).to_be_visible()

        first = meat_action.bounding_box()
        second = fuel_action.bounding_box()
        group = actions.bounding_box()
        assert first is not None and second is not None and group is not None
        if mobile:
            assert abs(first["x"] - group["x"]) <= 1 and abs(second["x"] - group["x"]) <= 1
            assert abs(first["width"] - group["width"]) <= 1 and abs(second["width"] - group["width"]) <= 1
            assert second["y"] - first["y"] - first["height"] >= 7
        else:
            assert abs(first["y"] - second["y"]) <= 1
            assert second["x"] - first["x"] - first["width"] >= 7

    with test_log.step("Tab through the controls and open fuel planning with Enter"):
        recipe.get_by_role("button", name="Cerrar ficha de receta", exact=True).focus()
        for button in (meat_action, fuel_action):
            page.keyboard.press("Tab")
            expect(button).to_be_focused()
            assert button.evaluate("""el => {
                const style = getComputedStyle(el);
                return el.matches(":focus-visible") && style.outlineStyle !== "none"
                    && parseFloat(style.outlineWidth) >= 2;
            }"""), "Keyboard focus should show an explicit outline"
        page.keyboard.press("Enter")
        expect(recipe).to_have_count(0)
        expect(page).to_have_url(re.compile(r"#planificador$"))
        fuel = page.get_by_test_id("quick-fire-planner")
        expect(fuel.get_by_label("Preparación", exact=True)).to_have_value("costilla-cerdo")

    with test_log.step("Return to the recipe and open the meat calculator with the keyboard"):
        fuel.get_by_role("button", name="Ver receta", exact=True).click()
        expect(recipe).to_be_visible()
        recipe.get_by_role("button", name="Cerrar ficha de receta", exact=True).focus()
        page.keyboard.press("Tab")
        expect(meat_action).to_be_focused()
        page.keyboard.press("Space")
        expect(recipe).to_have_count(0)
        expect(page).to_have_url(re.compile(r"#carne$"))
        expect(page.locator("#carne").get_by_label("Preparación", exact=True)).to_have_value("costilla-cerdo")
