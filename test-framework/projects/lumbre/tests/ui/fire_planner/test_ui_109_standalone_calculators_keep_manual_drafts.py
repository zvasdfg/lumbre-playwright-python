import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.navigation, pytest.mark.planner]


@pytest.mark.case("UI-109", "Meat, fire and recipes share the catalog and the selected preparation")
def test_preparation_shared_between_modules(portal):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    shortcuts = page.get_by_role("navigation", name="Herramientas de Lumbre" if page.viewport_size["width"] <= 850 else "Navegación principal", exact=True)
    shortcuts.get_by_role("link", name="Recetario", exact=True).click()
    titles = []
    for index in range(1, 4):
        page.get_by_role("button", name=f"Ir a página {index}", exact=True).click()
        expect(page.get_by_test_id("recipe-page-status")).to_contain_text(f"{(index - 1) * 6 + 1}–")
        titles.extend(page.get_by_test_id("recipe-card").get_by_role("heading", level=3).all_text_contents())
    shortcuts.get_by_role("link", name="Calculador de carne", exact=True).click()
    expect(page).to_have_url(re.compile(r"#carne$"))
    meat = page.locator("#carne")
    quick = page.get_by_test_id("quick-fire-planner")
    meat_prep = meat.get_by_label("Preparación", exact=True)
    fire_prep = quick.get_by_label("Preparación", exact=True)
    options = "(select) => [...select.options].filter(o => o.value).map(o => [o.value,o.text])"
    expect(meat_prep).to_be_visible()
    assert len(meat_prep.evaluate(options)) == 14
    assert meat_prep.evaluate(options) == fire_prep.evaluate(options)
    assert [title for _, title in meat_prep.evaluate(options)] == titles
    meat_prep.select_option("ribeye")
    people = meat.get_by_label("Personas", exact=True)
    people.fill("8")
    amount = meat.locator(".meat-amount")
    facts = meat.locator(".meat-weight-facts")
    sides = meat.locator(".meat-sides")
    expect(amount).to_contain_text("1.6 kg")
    expect(facts).to_contain_text("1.28 kg cocidos")
    expect(sides).to_contain_text("Nopales asados")
    expect(sides).to_contain_text("24 pzas.")
    with_sides = meat.get_by_role("checkbox", name="Incluir acompañamientos", exact=True)
    with_sides.uncheck()
    expect(amount).to_contain_text("2.2 kg")
    expect(facts).to_contain_text("1.8 kg cocidos")
    expect(sides).to_contain_text("No incluidos en la lista de compra.")
    with_sides.check()
    expect(amount).to_contain_text("1.6 kg")
    meat.get_by_text("Ajustar porción", exact=True).click()
    override = meat.get_by_label("Gramos cocidos por persona", exact=True)
    override.fill("225")
    expect(amount).to_contain_text("2.2 kg")

    meat.get_by_role("button", name="Calcular combustible", exact=True).click()
    expect(fire_prep).to_have_value("ribeye")
    expect(quick).to_contain_text("Compra para 8 personas: 2.2 kg en crudo")
    quick.get_by_role("button", name="Ver receta", exact=True).click()
    recipe = page.get_by_role("dialog", name="Ribeye sin hueso", exact=True)
    expect(recipe).to_contain_text("8 personas · 1.8 kg de carne cocida para servir")
    expect(recipe).to_contain_text("Compra sugerida: 2.2 kg en crudo")
    expect(recipe).to_contain_text("Nopales asados")
    recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
    expect(meat_prep).to_have_value("ribeye")
    expect(override).to_have_value("225")

    meat_prep.select_option("res-sin-hueso")
    expect(override).to_have_value("")
    expect(amount).to_contain_text("1.8 kg")
    chorizo = meat.get_by_role("checkbox", name="Chorizo fresco", exact=True)
    expect(chorizo).not_to_be_checked()
    chorizo.check()
    expect(sides.get_by_role("listitem").filter(has_text="Chorizo fresco")).to_contain_text("400 g")
    expect(amount).to_contain_text("1.8 kg")
    meat.get_by_role("button", name="Calcular combustible", exact=True).click()
    expect(fire_prep).to_have_value("res-sin-hueso")

    fire_prep.select_option("res-molida")
    quick.get_by_role("button", name="Calcular carne", exact=True).click()
    expect(meat_prep).to_have_value("res-molida")
    expect(amount).to_contain_text("1.2 kg")
    expect(facts).to_contain_text("800 g cocidos")
    expect(chorizo).to_have_count(0)
    expect(people).to_have_value("8")
