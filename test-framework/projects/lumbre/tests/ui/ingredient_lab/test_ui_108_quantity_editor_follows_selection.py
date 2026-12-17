import re

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.laboratory, pytest.mark.accessibility]


@pytest.mark.case("UI-108", "Catalog and bench share grams even when the card is filtered out")
def test_quantity_editor_follows_selection(portal):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    else:
        page.set_viewport_size({"width": 1280, "height": 800})
    lab = IngredientLab(page)
    lab.open()
    area = page.get_by_role("region", name="Laboratorio", exact=True)
    expect(area).to_have_attribute("id", "laboratorio")
    expect(area.get_by_text(re.compile(r"^03 — Laboratorio$", re.I))).to_be_visible()
    title = area.get_by_role("heading", level=2, name="Diseña tu sazonador.", exact=True)
    expect(title).to_be_visible()
    expect(area.get_by_text(
        "Explora ingredientes, ajusta proporciones y experimenta con el sabor.", exact=True
    )).to_be_visible()
    search = area.get_by_role("searchbox", name="Buscar componente", exact=True)
    search.fill("sal kosher")
    card = lab.card("sal_kosher")
    card.get_by_role("button", name="Agregar", exact=True).press("Enter")
    selected = area.get_by_role("list", name="Componentes seleccionados", exact=True)
    grams = selected.get_by_role("spinbutton", name="Gramos de sal kosher", exact=True)
    salt_in_card = card.get_by_role(
        "spinbutton", name="Gramos de sal kosher en el catálogo", exact=True
    )
    expect(grams).to_have_count(1)
    expect(grams).to_have_attribute("id", "lab-bench-grams-sal_kosher")
    expect(salt_in_card).to_have_attribute("id", "lab-grams-sal_kosher")
    expect(salt_in_card).to_be_focused()
    expect(salt_in_card).to_be_in_viewport(ratio=1)
    assert salt_in_card.evaluate("""el => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
    }""")
    expect(salt_in_card).to_have_value("")
    expect(grams).to_have_value("")
    salt_in_card.fill("10")
    expect(grams).to_have_value("10")

    search.fill("pimienta")
    expect(card).to_have_count(0)
    area.get_by_role("button", name="Ver mi mezcla (1)", exact=True).click()
    expect(area.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    expect(grams).to_have_value("10")
    # Check before fill() can implicitly scroll an off-screen review into view.
    expect(grams).to_be_in_viewport(ratio=1)
    expect(grams).to_have_count(1)
    grams.fill("12.5")

    area.get_by_role("button", name="Volver a ingredientes", exact=True).click()
    expect(search).to_be_focused()
    search.fill("sal kosher")
    expect(salt_in_card).to_have_value("12.5")
    expect(grams).to_have_count(1)
    page.mouse.move(0, 0)
    bench = area.locator(".experiment-bench")
    expect(bench).to_have_css("background-color", "rgb(255, 255, 255)")
    expect(bench.locator(".section-index")).to_have_css("color", "rgb(123, 37, 27)")
    expect(grams).to_have_value("12.5")
    expect(grams).to_have_css("background-color", "rgb(255, 255, 255)")
    expect(grams).to_have_css("color", "rgb(17, 17, 17)")
    expect(grams).to_have_css("border-top-color", "rgb(130, 126, 117)")
    expect(grams).to_have_css("border-top-style", "solid")
    expect(grams).not_to_have_css("border-top-width", "0px")
    grams.click()
    expect(grams).to_be_focused()
    grams.fill("12,75")
    expect(salt_in_card).to_have_value("12,75")
    salt_in_card.fill("12.5")
    expect(grams).to_have_value("12.5")

    # Completing a batch is opt-in, even with the other card filtered out.
    apply = area.get_by_role("button", name="Completar a igual peso", exact=True)
    expect(apply).to_have_count(0)
    search.fill("pimienta negra")
    lab.add("pimienta_negra")
    pepper = selected.get_by_role("spinbutton", name="Gramos de pimienta negra", exact=True)
    expect(pepper).to_have_value("")
    area.get_by_role("button", name="Ver mi mezcla (2)", exact=True).click()
    expect(selected.locator("li").first).to_be_in_viewport(ratio=1)
    if page.viewport_size["width"] > 850:
        expect(area.get_by_label("Nombre de tu mezcla", exact=True)).to_be_in_viewport(ratio=1)
        save = area.get_by_role("button", name="Guardar mezcla", exact=True)
        expect(save).to_be_in_viewport(ratio=1)
    starter = area.locator(".lab-starter")
    expect(area.get_by_role("spinbutton", name="Gramos por campo vacío")).to_have_count(0)
    expect(starter).to_contain_text("1 campo vacío · Total previsto: 100 g.")
    expect(starter).to_contain_text("sal kosher (salado)")
    expect(grams).to_have_value("12.5")
    expect(pepper).to_have_value("")
    grams.fill("")
    expect(starter).to_contain_text("2 campos vacíos · Total previsto: 100 g.")
    expect(apply).to_be_enabled()
    grams.fill("0")
    expect(apply).to_be_disabled()
    expect(grams).to_have_value("0")
    grams.fill("100")
    expect(apply).to_be_disabled()
    expect(starter).to_contain_text("Reduce los gramos")
    grams.fill("99,995")
    expect(apply).to_be_disabled()
    grams.fill("99.99")
    expect(pepper).to_have_value("")
    apply.press("Enter")
    expect(area.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    expect(grams).to_have_value("99.99")
    expect(pepper).to_have_value("0.01")
    expect(apply).to_have_count(0)
    expect(area.get_by_role("button", name="Guardar mezcla", exact=True)).to_be_enabled()

    # The public example can never replace a draft, even one with blank fields.
    example = area.locator(".lab-example")
    expect(example).to_have_count(0)
    for name in ("pimienta negra", "sal kosher"):
        area.get_by_role("button", name=f"Retirar {name}", exact=True).click()
    example.locator("summary").click()
    expect(example).to_contain_text("lámina 017")
    expect(selected.locator("li")).to_have_count(0)
    example.get_by_role("button", name="Probar ejemplo de 100 g").click()
    expect(area.get_by_role("heading", name="Tu mezcla", exact=True)).to_be_focused()
    expect(selected.locator("li")).to_have_count(5)
    status = area.locator(".lab-bench-save")
    expect(status).to_contain_text("Lote: 100 / 100 g.")
    if page.viewport_size["width"] > 850:
        expect(save).to_be_in_viewport(ratio=1)
        expect(save).to_be_enabled()
        assert save.evaluate("""el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }""")
    expect(example).to_have_count(0)
    expect(pepper).to_have_value("20")
    pepper.fill("21")
    expect(status).to_contain_text("Lote: 101 / 100 g.")
    expect(area.get_by_role("button", name="Guardar mezcla", exact=True)).to_be_disabled()

    # Typing into a native number input used to drop the comma before React saw it.
    pepper.fill("")
    pepper.press_sequentially("0,25")
    pepper.press("Tab")
    expect(status).to_contain_text("Lote: 80.25 / 100 g.")
    pepper.press("ArrowUp")
    expect(pepper).to_have_value("0.26")
    pepper.press("ArrowDown")
    expect(pepper).to_have_value("0.25")
    pepper.fill("1,235")
    expect(pepper).to_have_attribute("aria-invalid", "true")
    expect(area.get_by_role("button", name="Guardar mezcla", exact=True)).to_be_disabled()
    page.reload()
    lab.open()
    expect(pepper).to_have_value("1,235")
    expect(area.get_by_role("button", name="Guardar mezcla", exact=True)).to_be_disabled()
    pepper.fill("0,25")
    expect(area.get_by_role("button", name="Guardar mezcla", exact=True)).to_be_disabled()
    area.get_by_label("Gramos de sal mar gruesa", exact=True).fill("59,75")
    lab.save("Prueba decimal")
    sheet = page.get_by_test_id("hypothesis-print-preview")
    rows = sheet.locator(".lab-sheet-quantities tbody tr")
    expect(rows.filter(has_text="pimienta negra").locator("td")).to_have_text("0.25 g")
    expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
    lab.close_sheet()
    page.reload()
    lab.open()
    area.get_by_role("button", name="Abrir ficha guardada", exact=True).click()
    expect(rows.filter(has_text="pimienta negra").locator("td")).to_have_text("0.25 g")
    expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
