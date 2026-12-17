import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case("UI-142", "Application estimates never resize the blend or double-count salt")
def test_application_and_repeat_are_separate_from_the_batch(lab):
    page = lab.page
    # A known 50%-salt batch fixes the dose independently of future recipe suggestions.
    page.evaluate("""() => localStorage.setItem(
        'lumbre.ingredient-lab.editor-draft.v1', JSON.stringify({
        title: "Prueba de aplicación", heat: "directo",
        selection: {ids: ["sal_kosher", "ajo_granulado"],
                    amounts: {sal_kosher: 50, ajo_granulado: 50}}
    }))""")
    page.reload()
    lab.open()
    before = lab.weights()
    assert before == {"sal_kosher": 50, "ajo_granulado": 50}
    open_guide = page.get_by_role("button", name="Calcular dosis", exact=True)
    open_guide.click()
    guide = page.get_by_role("dialog", name="¿Cuánta mezcla usar?", exact=True)
    first = guide.get_by_role("button", name="Primera vez", exact=True)
    repeat = guide.get_by_role("button", name="Repetir mi prueba", exact=True)
    food = guide.get_by_role("combobox", name="Alimento", exact=True)
    target = guide.locator("input[name=target]")
    result = guide.locator(".lab-kitchen-result")
    expect(first).to_have_attribute("aria-pressed", "true")
    food.select_option("pescado")
    target.fill("1000")
    expect(result).to_contain_text("de pescado")
    expect(result.locator("strong")).to_have_text("10 g de mezcla")
    expect(guide).to_contain_text("Sal incluida: 5 g aprox.")
    treated = guide.get_by_role("checkbox", name=re.compile("salmuera"))
    treated.check()
    expect(result).to_contain_text("producto crudo sin sazonar")
    expect(result).not_to_contain_text("g de mezcla")
    treated.uncheck()

    food.select_option("mariscos")
    shellfish = guide.get_by_role("combobox", name="Tipo de marisco", exact=True)
    expect(shellfish).to_have_value("")
    expect(guide).to_contain_text("Elige el tipo de marisco")
    expect(result).to_have_count(0)
    shellfish.select_option("camaron")
    expect(result).to_contain_text("de camarón pelado")
    expect(result.locator("strong")).to_have_text("5 g de mezcla")
    expect(guide).to_contain_text("Sal incluida: 2.5 g aprox.")
    target.fill("750")
    expect(result.locator("strong")).to_have_text("3 g de mezcla")
    treated.check()
    expect(result).to_contain_text("producto crudo sin sazonar")
    expect(result).not_to_contain_text("g de mezcla")
    treated.uncheck()
    shellfish.select_option("otro")
    expect(result).to_contain_text("No usamos la dosis del camarón")
    expect(result).not_to_contain_text("g de mezcla")

    food.select_option("res")
    expect(shellfish).not_to_be_visible()
    target.fill("1000")
    expect(result).to_contain_text("10 g de mezcla")
    guide.get_by_role("checkbox", name="Ya tiene sal o marinada", exact=True).check()
    expect(result).to_contain_text("La sal de la marinada")
    expect(result).not_to_contain_text("10 g de mezcla")

    repeat.click()
    guide.locator("input[name=blend]").fill("2,5")
    guide.locator("input[name=food]").fill("100")
    target.fill("18000")
    expect(guide).to_contain_text("4,000 g de alimento")
    expect(result).to_contain_text("450 g")
    expect(guide).to_contain_text("No alcanza un solo lote de 100 g")
    expect(guide.get_by_role("button", name=re.compile("^Escalar"))).to_have_count(0)
    guide.get_by_role("button", name="Cerrar", exact=True).click()
    open_guide.click()
    expect(repeat).to_have_attribute("aria-pressed", "true")
    expect(result).to_contain_text("450 g")
    guide.get_by_role("button", name="Cerrar", exact=True).click()
    assert lab.weights() == before
    expect(lab.editor.locator(".design-recipe tfoot")).to_contain_text("100 g")
    page.get_by_label("Tipo de fuego", exact=True).select_option("indirecto")
    open_guide.click()
    expect(first).to_have_attribute("aria-pressed", "true")
    expect(target).to_have_value("")
