import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.navigation, pytest.mark.planner]


@pytest.mark.case("UI-110", "Quick fire uses equipment rules and keeps its advanced editor separate")
def test_quick_fire_equipment(portal):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    navigation = "Herramientas de Lumbre" if page.viewport_size["width"] <= 850 else "Navegación principal"
    page.get_by_role("navigation", name=navigation, exact=True).get_by_role(
        "link", name="Calculador de combustible", exact=True
    ).click()
    expect(page).to_have_url(re.compile(r"#planificador$"))
    quick = page.get_by_test_id("quick-fire-planner")
    expect(quick.get_by_role("heading", name="Calculador de combustible", exact=True)).to_be_visible()
    preparation = quick.get_by_label("Preparación", exact=True)
    equipment = quick.get_by_label("Equipo", exact=True)
    variant = quick.get_by_label("Cómo preparar el costillar", exact=True)
    quantity = quick.locator(".quick-fire-quantity")
    facts = quick.locator(".quick-fire-facts")
    advanced = page.locator("#planificador-avanzado")
    advanced_summary = advanced.locator(":scope > summary")
    advanced_hours = advanced.get_by_label("Horas de cocción", exact=True)

    expect(equipment).to_have_value("kettle")
    expect(equipment.locator("option:checked")).to_have_text("Kettle 57 cm · briquetas")
    expect(advanced_hours).not_to_be_visible()
    expect(quick.locator(".quick-fire-note")).to_have_count(1)
    expect(quick.locator(".quick-fire-note")).to_contain_text("(tanda de referencia)")
    expect(variant).to_have_count(0)
    preparation.select_option("costilla-cerdo")
    expect(variant).to_have_value("ahumar")
    expect(facts).to_contain_text("125 °C")
    expect(facts).to_contain_text("5 h")
    expect(quantity).to_contain_text("Briquetas")
    expect(quantity).to_contain_text("reserva incluida")

    equipment.select_option("kamado")
    expect(quantity).to_contain_text("Confirma el montaje")
    expect(quantity).not_to_contain_text("Prepara aprox.")
    confirm = quick.get_by_role("checkbox", name=re.compile(r"mi modelo", re.I))
    confirm.check()
    expect(quantity).to_contain_text("Carbón vegetal")
    expect(quantity).to_contain_text("Prepara aprox.")
    confirm.uncheck()
    expect(quantity).to_contain_text("Confirma el montaje")

    equipment.select_option("offset")
    expect(quantity).to_contain_text("Leña seca")
    expect(quantity).to_contain_text("ese arranque no está incluido")
    equipment.select_option("abierta")
    expect(quantity).to_contain_text("Sin estimación para este equipo")
    expect(quantity).not_to_contain_text("Prepara aprox.")

    equipment.select_option("horno_electrico")
    expect(quantity).to_contain_text("Sin estimación para este equipo")
    variant.select_option("hornear")
    expect(facts).to_contain_text("177 °C")
    expect(facts).to_contain_text("1 h 30 min–2 h")
    expect(quantity).to_contain_text("No necesitas combustible")
    expect(quantity).not_to_contain_text("kg")
    quick.get_by_text("Supuestos y fuentes", exact=True).click()
    expect(quick.get_by_role("link", name="FoodSafety.gov · costillas de cerdo al horno", exact=True)).to_be_visible()

    expect(quick.get_by_role("button", name=re.compile("planificador avanzado", re.I))).to_have_count(0)
    expect(advanced_summary).to_have_text("Planificador avanzado")
    advanced_summary.click()
    expect(advanced).to_have_attribute("open", "")
    expect(advanced_hours).to_be_visible()
    expect(advanced_hours).to_have_value("")
    expect(advanced.get_by_test_id("fire-presets")).to_be_visible()
    advance_availability = advanced.locator(".planner-fuel-availability")
    expect(advance_availability).to_be_visible()
    advanced_hours.fill("2")
    advanced.get_by_role("button", name="Construir plan de fuego", exact=True).click()
    expect(advanced.locator(".fire-fuel-estimate")).to_be_visible()
    expect(advance_availability).to_have_count(0)

    # With "Asar", the native picker appends a long verification note to
    # offset and vertical smokers. WebKit could overflow the page by 33 px.
    page.set_viewport_size({"width": 320, "height": 568})
    advanced.get_by_label("Objetivo de cocción", exact=True).select_option("asar")
    picker = advanced.get_by_label("Equipo", exact=True)
    for option in picker.locator("option:enabled").all():
        value = option.get_attribute("value")
        picker.select_option(value)
        expect(picker).to_have_value(value)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), value
        assert picker.evaluate("el => el.scrollHeight <= el.clientHeight + 1"), value
        # A native single-line select may clip its label even if its box fits.
        assert advanced.locator(".planner-choice").evaluate_all("""labels =>
            labels.length === 3 && labels.every(label => {
                const select = label.previousElementSibling;
                return label.textContent === select.selectedOptions[0].textContent
                    && label.scrollWidth <= label.clientWidth + 1
                    && label.scrollHeight <= select.clientHeight + 1;
            })"""), value
