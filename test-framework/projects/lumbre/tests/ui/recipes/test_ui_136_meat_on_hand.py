import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.navigation, pytest.mark.recipes]


@pytest.mark.case("UI-136", "Raw weight on hand drives portions, sides, fuel and recipe context")
def test_meat_on_hand(portal):
    page = portal
    page.goto(page.url.split("#")[0] + "#carne")
    meat = page.locator("#carne")
    preparation = meat.locator("#meat-cut")
    guests = meat.get_by_label("Personas", exact=True)
    available = meat.get_by_role("radio", name="Ya tengo la carne", exact=True)
    purchase = meat.get_by_role("radio", name="Voy a comprar", exact=True)
    weight = meat.locator("#meat-weight")
    unit = meat.locator("#meat-unit")
    amount = meat.locator(".meat-amount")
    facts = meat.locator(".meat-weight-facts")
    fuel = meat.get_by_role("button", name="Calcular combustible", exact=True)

    preparation.select_option("costilla-res")
    guests.fill("9")
    available.check()
    expect(weight).to_be_visible()
    assert weight.evaluate("el => getComputedStyle(el, '::placeholder').color") == "rgb(98, 98, 98)"
    expect(unit).to_have_value("kg")
    weight.fill("2,5")
    expect(amount).to_contain_text("6 porciones")
    expect(facts).to_contain_text("950 g")
    beans = meat.locator(".meat-sides li").filter(has_text="Frijoles")
    expect(beans).to_contain_text("540 g")

    fuel.click()
    fire = page.get_by_test_id("quick-fire-planner")
    expect(fire).to_contain_text("2.5 kg")
    expect(fire).to_contain_text("6 porciones")
    fire.get_by_role("button", name="Ver receta", exact=True).click()
    recipe = page.get_by_role("dialog", name="Costillar de res", exact=True)
    plan = recipe.get_by_role("region", name="Herramientas para esta receta")
    expect(plan).to_contain_text("2.5 kg")
    expect(plan).to_contain_text("6 porciones")
    expect(plan).not_to_contain_text("Compra sugerida")
    recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
    expect(available).to_be_checked()

    purchase.check()
    expect(guests).to_have_value("9")
    available.check()
    preparation.select_option("ribeye")
    weight.fill("1")
    preparation.select_option("costilla-res")
    expect(weight).to_have_value("2,5")
    expect(amount).to_contain_text("6 porciones")
    for invalid in ("0", "2,5,1"):
        weight.fill(invalid)
        expect(weight).to_have_attribute("aria-invalid", "true")
        expect(fuel).to_be_disabled()
        expect(amount).not_to_contain_text("6 porciones")
        expect(beans.locator("strong")).to_have_count(0)

    unit.select_option("g")
    weight.fill("100")
    expect(amount).to_contain_text("No alcanza")
    weight.fill("2500")
    expect(amount).to_contain_text("6 porciones")
    expect(facts).to_contain_text("950 g")
    expect(fuel).to_be_enabled()
