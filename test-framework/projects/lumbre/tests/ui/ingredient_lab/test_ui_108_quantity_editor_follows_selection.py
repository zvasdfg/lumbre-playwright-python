import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.laboratory, pytest.mark.accessibility]


@pytest.mark.case("UI-108", "Grams appear in the selected card and remain editable when filtered")
def test_quantity_editor_follows_selection(portal):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    lab = IngredientLab(page)
    lab.open()
    area = page.locator("#laboratorio")
    expect(area.get_by_role("heading", name="Blend Creator", exact=True)).to_be_visible()
    search = area.get_by_role("searchbox", name="Buscar componente", exact=True)
    search.fill("sal kosher")
    card = lab.card("sal_kosher")
    card.get_by_role("button", name="Agregar", exact=True).press("Enter")
    grams = area.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)
    expect(grams).to_have_count(1)
    expect(card.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)).to_be_focused()
    expect(grams).to_be_in_viewport(ratio=1)
    assert grams.evaluate("""el => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
    }""")
    expect(grams).to_have_value("")
    grams.fill("10")

    search.fill("pimienta")
    expect(card).to_have_count(0)
    area.get_by_role("button", name="Ver mi mezcla (1)", exact=True).click()
    expect(area.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    selected = area.get_by_role("list", name="Componentes seleccionados", exact=True)
    salt_in_list = selected.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)
    expect(salt_in_list).to_have_value("10")
    expect(grams).to_have_count(1)
    grams.fill("12.5")

    area.get_by_role("button", name="Volver a ingredientes", exact=True).click()
    expect(search).to_be_focused()
    search.fill("sal kosher")
    salt_in_card = card.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)
    expect(salt_in_card).to_have_value("12.5")
    expect(grams).to_have_count(1)
    page.mouse.move(0, 0)
    bench = area.locator(".experiment-bench")
    expect(bench).to_have_css("background-color", "rgb(255, 255, 255)")
    expect(bench.locator(".section-index")).to_have_css("color", "rgb(123, 37, 27)")
    edit = selected.locator(".lab-edit-quantity")
    expect(edit).to_contain_text("12.5 g")
    expect(edit).to_have_css("background-color", "rgb(255, 255, 255)")
    expect(edit).to_have_css("color", "rgb(17, 17, 17)")
    expect(edit).to_have_css("border-top-color", "rgb(17, 17, 17)")
    expect(edit).to_have_css("border-top-style", "solid")
    expect(edit).not_to_have_css("border-top-width", "0px")
    edit.click()
    expect(salt_in_card).to_be_focused()

    # A comparison baseline is opt-in, even with the other card filtered out.
    apply = area.get_by_role("button", name="Usar cantidades base", exact=True)
    expect(apply).to_have_count(0)
    search.fill("pimienta negra")
    lab.add("pimienta_negra")
    pepper = area.get_by_role("spinbutton", name="Gramos de pimienta negra", exact=True)
    expect(pepper).to_have_value("")
    area.get_by_role("button", name="Ver mi mezcla (2)", exact=True).click()
    starter = area.get_by_role("spinbutton", name="Gramos por campo vacío", exact=True)
    expect(starter).to_have_value("1")
    expect(starter).to_have_accessible_description(
        "1 campo vacío · Total previsto: 13.5 g. Se conserva lo que anotaste."
    )
    expect(area.locator(".lab-starter")).to_contain_text("No es una fórmula comercial")
    expect(area.locator(".lab-starter")).to_contain_text("sal kosher (salado)")
    expect(grams).to_have_value("12.5")
    expect(pepper).to_have_value("")
    grams.fill("")
    expect(starter).to_have_accessible_description(
        "2 campos vacíos · Total previsto: 2 g. Se conserva lo que anotaste."
    )
    expect(apply).to_be_enabled()
    grams.fill("0")
    expect(apply).to_be_disabled()
    expect(grams).to_have_value("0")
    grams.fill("149.99")
    expect(apply).to_be_disabled()
    expect(area.locator(".lab-starter")).to_contain_text("El lote superaría 150 g")
    starter.fill("0.01")
    expect(pepper).to_have_value("")
    apply.press("Enter")
    expect(area.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    expect(grams).to_have_value("149.99")
    expect(pepper).to_have_value("0.01")
    expect(apply).to_have_count(0)
    expect(area.get_by_role("button", name="Guardar en esta sesión", exact=True)).to_be_enabled()

    # The public example can never replace a draft, even one with blank fields.
    example = area.locator(".lab-example")
    expect(example).to_have_count(0)
    for name in ("pimienta negra", "sal kosher"):
        area.get_by_role("button", name=f"Retirar {name}", exact=True).click()
    example.locator("summary").click()
    expect(example).to_contain_text("lámina 017")
    expect(selected.locator("li")).to_have_count(0)
    example.get_by_role("button", name="Probar ejemplo de 20 g").click()
    expect(area.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    expect(selected.locator("li")).to_have_count(5)
    expect(area.get_by_text("Lote: 20 / 150 g.", exact=False)).to_be_visible()
    expect(example).to_have_count(0)
    expect(pepper).to_have_value("4")
    pepper.fill("5")
    expect(area.get_by_text("Lote: 21 / 150 g.", exact=False)).to_be_visible()
