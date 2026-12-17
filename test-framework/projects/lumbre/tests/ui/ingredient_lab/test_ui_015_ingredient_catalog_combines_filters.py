import re

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case("UI-015", "Lab search, quantities, radar, alias and deletion")
def test_lab_search_recalculation_and_alias(portal):
    page = portal
    lab = IngredientLab(page)
    lab.open()
    search = page.get_by_role("searchbox", name="Buscar componente", exact=True)
    search.fill("zz-no-ingredient-zz")
    expect(page.get_by_test_id("ingredient-card")).to_have_count(0)
    search.fill("")
    for ingredient in ("sal_kosher", "pimienta_negra", "ajo_granulado"):
        card = page.get_by_test_id("ingredient-card").filter(
            has=page.locator(f'[data-ingredient-id="{ingredient}"]')
        )
        group = page.locator("details.ingredient-family-group").filter(has=card)
        if group.get_attribute("open") is None:
            group.locator("summary").click()
        card.get_by_role("button", name="Agregar", exact=True).click()
        expect(group.locator("summary")).to_contain_text("1 seleccionado")
        name = card.locator("h3").text_content()
        grams = page.get_by_label(f"Gramos de {name}", exact=True)
        expect(grams).to_have_value("")
        grams.fill("20" if ingredient == "ajo_granulado" else "40")
    expect(page.get_by_label("Gramos de sal kosher", exact=True)).to_have_value("40")
    expect(page.get_by_label("Gramos de pimienta negra", exact=True)).to_have_value("40")
    expect(page.get_by_label("Gramos de ajo granulado", exact=True)).to_have_value("20")
    bench = page.locator(".experiment-bench")
    expect(bench.locator(".lab-profile-panel, svg.lab-live-radar")).to_have_count(0)
    expect(bench.get_by_role("button", name="Ver perfil", exact=True)).to_have_count(0)
    expect(bench.get_by_role("button", name="Ajustar mi mezcla", exact=True)).to_have_count(0)
    adjust = bench.get_by_role("button", name="Ajustar sabor", exact=True)
    adjust.click()
    profile = page.get_by_role("dialog", name="Ajustar sabor", exact=True)
    expect(profile.locator("svg.lab-live-radar")).to_have_count(2)
    for name, labels in (
        ("Sabores", ["Salado", "Dulce", "Ácido", "Amargo", "Umami"]),
        ("Picor y aromas", ["Picante", "Ahumado", "Herbal", "Cítrico", "Terroso"]),
    ):
        group = profile.locator(f'svg.lab-live-radar[data-group="{name}"]')
        expect(group).to_have_attribute(
            "aria-label", re.compile(rf"^{name} · Nivel de ajuste de 0 a 5(?: · .+ seleccionado)?$")
        )
        expect(group.locator("title")).to_have_count(0)
        expect(group.locator("text[data-axis]")).to_have_text(labels)
    salt = profile.locator('[data-axis="salado"] input[type="range"]')
    expect(salt).to_have_attribute("data-score", "2")
    profile.get_by_role("button", name="Cerrar", exact=True).click()
    page.get_by_label("Gramos de sal kosher", exact=True).fill("1")
    expect(adjust).to_have_count(0)
    expect(bench.locator("svg.lab-live-radar")).to_have_count(0)
    page.get_by_label("Gramos de ajo granulado", exact=True).fill("59")
    adjust.click()
    expect(salt).to_have_attribute("data-score", "0.05")
    profile.get_by_role("button", name="Cerrar", exact=True).click()
    page.get_by_role("button", name="Retirar ajo granulado", exact=True).click()
    expect(page.get_by_label("Gramos de sal kosher", exact=True)).to_have_value("1")
    expect(page.get_by_label("Gramos de pimienta negra", exact=True)).to_have_value("40")
    page.get_by_label("Nombre de tu mezcla", exact=True).fill("Prueba pimientas")
    expect(page.get_by_role("button", name="Guardar mezcla", exact=True)).to_be_disabled()
    page.get_by_role("button", name="Ajustar a 100 g", exact=True).click()
    expect(page.get_by_label("Gramos de sal kosher", exact=True)).to_have_value("2.44")
    expect(page.get_by_label("Gramos de pimienta negra", exact=True)).to_have_value("97.56")
    page.get_by_role("button", name="Guardar mezcla", exact=True).click()
    sheet = page.get_by_test_id("hypothesis-print-preview")
    expect(sheet.locator("#hypothesis-sheet-title")).to_have_text("Prueba pimientas")
    expect(sheet.locator(".lab-sheet-quantities tbody tr")).to_have_count(2)
    expect(sheet.locator(".lab-sheet-quantities table")).not_to_contain_text("%")
    expect(sheet.locator(".lab-sheet-quantities small")).to_contain_text("1 g = 1 %")
    expect(sheet).not_to_contain_text("codex-clipboard")
    page.get_by_role("button", name="Cerrar ficha técnica", exact=True).click()
    page.reload()
    lab.open()
    expect(page.get_by_test_id("session-blends")).to_contain_text("Prueba pimientas")
    page.get_by_role("button", name="Eliminar mezcla Prueba pimientas", exact=True).click()
    expect(page.get_by_test_id("session-blends")).to_have_count(0)
