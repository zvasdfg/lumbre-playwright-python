import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.recipes]


@pytest.mark.case("UI-112", "Recipe batches and guest needs stay distinct for whole cuts")
def test_cooked_servings_and_whole_cuts(portal):
    page = portal
    search = page.locator("#recetas").get_by_role("textbox", name="Buscar recetas", exact=True)
    dish = page.get_by_test_id("recipe-card")
    dialog = page.get_by_role("dialog")
    meat = page.locator("#carne")
    people = meat.get_by_label("Personas", exact=True)

    for query, servings, raw, duration in [
        ("costillar de res", 6, "2.5 kg", "7–9 h"),
        ("costillar de cerdo", 2, "1.35 kg", "4–5 h"),
        ("pulled pork", 8, "2.4 kg", "7–9 h"),
    ]:
        search.fill(query)
        expect(dish).to_have_count(1)
        dish.get_by_role("button").click()
        meta = dialog.locator(".recipe-sheet-meta")
        expect(meta).to_contain_text(f"{servings} porciones aprox.")
        expect(meta).not_to_contain_text(raw)
        expect(dialog.locator(".recipe-ingredients")).to_contain_text(raw)
        expect(meta).to_contain_text(duration)
        expect(dialog.get_by_role("heading", name="Tu cálculo de compra")).to_have_count(0)
        dialog.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
        expect(people).to_have_value(str(servings))
        expect(meat.locator(".meat-amount")).to_contain_text(raw)

    search.fill("brisket")
    expect(dish).to_have_count(1)
    dish.get_by_role("button").click()
    expect(dialog.locator(".recipe-sheet-meta")).to_contain_text("16 porciones aprox.")
    expect(dialog.locator(".recipe-ingredients")).to_contain_text(
        "5 kg de brisket entero crudo antes de recortar"
    )
    expect(dialog.locator(".recipe-method")).to_contain_text("grasa dura")
    coleslaw = dialog.locator(".recipe-addon").filter(has_text="Ensalada de col")
    expect(coleslaw).to_contain_text("Para 16 personas")
    expect(coleslaw).to_contain_text("240 g de zanahoria rallada")
    dialog.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
    expect(people).to_have_value("16")
    preparation = meat.get_by_label("Preparación", exact=True)
    # Focus alone leaves the batch suggestion in place; replacing it pins even the same number.
    people.focus()
    people.blur()
    preparation.select_option("espaldilla-cerdo")
    expect(people).to_have_value("8")
    preparation.select_option("brisket")
    expect(people).to_have_value("16")
    people.fill("16")
    preparation.select_option("espaldilla-cerdo")
    expect(people).to_have_value("16")
    expect(page.get_by_test_id("quick-fire-planner")).to_contain_text("Compra para 16 personas")
    preparation.select_option("brisket")
    people.fill("4")
    expect(meat.locator(".meat-weight-facts")).to_contain_text("600 g cocidos")
    expect(meat.locator(".meat-amount")).to_contain_text("5 kg")
    expect(meat.locator(".meat-purchase-cut")).to_contain_text("1 brisket entero")
    meat.get_by_role("button", name="Ver receta", exact=True).click()
    expect(dialog.locator(".recipe-sheet-meta")).to_contain_text("4 personas")
    expect(coleslaw).to_contain_text("Para 4 personas")
    expect(coleslaw).to_contain_text("60 g de zanahoria rallada")
    expect(dialog.locator(".recipe-ingredients li").first).to_contain_text("5 kg")
    expect(dialog.locator(".recipe-sheet-meta")).to_contain_text("8–12 h")
    expect(dialog).to_contain_text("4 personas · 600 g de carne cocida para servir")
    expect(dialog).to_contain_text("unas 16 porciones del tamaño elegido")
    page.keyboard.press("Escape")

    search.fill("arrachera")
    expect(dish).to_have_count(1)
    dish.get_by_role("button").click()
    marinade = dialog.locator(".recipe-addon").filter(has_text="Marinado de naranja y ajo")
    expect(marinade).to_contain_text("LMB-F-002")
    expect(marinade).to_contain_text("desecha el líquido")
