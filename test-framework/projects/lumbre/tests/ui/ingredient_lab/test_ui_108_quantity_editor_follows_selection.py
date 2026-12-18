import re
from decimal import Decimal

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab
from projects.lumbre.data.cases import INGREDIENTS

NAMES = {item["id"]: item["nombre"] for item in INGREDIENTS}

pytestmark = [
    pytest.mark.ui,
    pytest.mark.portal,
    pytest.mark.regression,
    pytest.mark.laboratory,
    pytest.mark.accessibility,
]


@pytest.mark.case(
    "UI-108", "Keyboard and pointer changes keep one formula across searches, reload and print"
)
def test_profile_editor_follows_selection(portal):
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
    expect(area.locator(".lab-lead")).to_contain_text("100 g")
    expect(
        area.locator(".experiment-bench, .lab-profile-panel, .lab-guide, .lab-starter")
    ).to_have_count(0)
    expect(area.locator(".lab-designer")).to_have_count(1)
    expect(area.get_by_role("spinbutton", name=re.compile("^Gramos de"))).to_have_count(0)

    # The optional finder must not become a second editor, even on a 320 px screen.
    scale = lab.editor.get_by_role("combobox", name="Mi báscula", exact=True)
    scale.select_option("0.01")
    card = lab.lookup("sal_kosher")
    add = card.get_by_role("button", name="Agregar sal kosher", exact=True)
    add.focus()
    expect(add).to_be_focused()
    add.press("Enter")
    expect(lab.row("sal_kosher")).to_be_visible()
    expect(add).to_be_disabled()
    lab.search.fill("pimienta")
    expect(card).to_have_count(0)
    expect(lab.row("sal_kosher")).to_have_count(1)
    expect(lab.editor.get_by_role("button", name="Usar ejemplo", exact=True)).to_have_count(0)
    lab.card("pimienta_negra").get_by_role(
        "button", name="Agregar pimienta negra", exact=True
    ).press("Enter")
    lab.search.fill("inexistente")
    expect(lab.editor.locator(".design-option")).to_have_count(0)
    expect(lab.rows).to_have_count(2)
    before, goals = lab.weights(), lab.goals()
    assert set(before) == {"sal_kosher", "pimienta_negra"} and sum(before.values()) == 100
    expect(lab.editor.locator(".design-search")).to_contain_text("Sin coincidencias")
    lab.editor.locator(".design-search summary").press("Enter")
    expect(lab.search).not_to_be_visible()

    # Salt is already saturated. Heat has room to move without adding ingredients.
    lab.show_group("Picor y aromas")
    heat = lab.slider("Picante")
    assert Decimal(heat.get_attribute("data-score")) < 5
    heat.scroll_into_view_if_needed()
    expect(heat).to_be_in_viewport(ratio=0.99)
    assert heat.evaluate("""el => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
    }""")
    box = heat.bounding_box()
    y = box["y"] + box["height"] / 2
    page.mouse.move(box["x"] + 4, y)
    page.mouse.down()
    page.mouse.move(box["x"] + box["width"] - 3, y, steps=10)
    page.mouse.up()
    expect(heat).to_have_value("5")
    expect(heat).to_have_attribute("data-score", "5")
    expect(lab.slider("Salado")).to_have_attribute("data-score", "5")
    assert lab.goals() == {**goals, "Picante": 5}
    assert lab.weights()["pimienta_negra"] > before["pimienta_negra"]
    assert sum(lab.weights().values()) == 100
    lab.undo()
    assert lab.weights() == before and lab.goals() == goals

    # A keyboard edit also preserves the other nine axes. The dose is not an editable row.
    lab.show_group("Sabores")
    salt = lab.slider("Salado")
    salt.press("ArrowRight")
    expect(salt).to_be_focused()
    expect(salt).to_have_value("0.1")
    expect(salt).to_have_attribute(
        "aria-valuetext", re.compile(r"Objetivo 0\.1 de 5\. Mezcla por peso")
    )
    assert lab.goals() == {**goals, "Salado": Decimal("0.1")}
    lab.add("ajo_granulado")
    salt.press("End")
    salt.press("ArrowLeft")
    amounts, targets = lab.weights(), lab.goals()
    assert targets["Salado"] == Decimal("4.9")
    assert len(amounts) == 3 and min(amounts.values()) > 0 and sum(amounts.values()) == 100
    assert all(value % Decimal("0.01") == 0 for value in amounts.values())
    expect(lab.editor.locator(".design-recipe input")).to_have_count(0)
    page.reload()
    lab.open()
    expect(scale).to_have_value("0.01")
    assert lab.weights() == amounts and lab.goals() == targets
    save = lab.editor.get_by_role("button", name="Guardar mezcla", exact=True)
    page.get_by_label("Nombre de tu mezcla", exact=True).fill("Prueba decimal")
    expect(save).to_be_enabled()
    save.scroll_into_view_if_needed()
    expect(save).to_be_in_viewport(ratio=0.99)
    save.click(trial=True)
    save.press("Enter")
    sheet = page.get_by_test_id("hypothesis-print-preview")
    rows = sheet.locator(".lab-sheet-quantities tbody tr")
    for attempt in range(2):
        if attempt:
            page.reload()
            lab.open()
            lab.editor.get_by_role("button", name="Abrir ficha guardada", exact=True).click()
        expect(rows).to_have_count(3)
        for key, grams in amounts.items():
            expect(rows.filter(has_text=NAMES[key]).locator("td")).to_have_text(f"{grams} g")
        expect(sheet.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
        lab.close_sheet()
