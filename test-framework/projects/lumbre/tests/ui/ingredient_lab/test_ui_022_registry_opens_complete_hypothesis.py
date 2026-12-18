from decimal import ROUND_HALF_UP, Decimal

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case(
    "UI-022",
    "The local library opens a complete sheet with document ID, alias and gram quantities",
)
def test_registry_opens_complete_hypothesis(lab, test_log):
    with test_log.step("Create a named blend without using the retired server registry"):
        for ingredient in ("sal_kosher", "pimienta_negra", "ajo_granulado"):
            lab.add(ingredient)
        amounts = lab.weights()
        assert sum(amounts.values()) == 100
        # Only kosher salt contributes salinity here. The dry-blend scale
        # saturates at 50 g per 100 g, not at 100% salt.
        load = amounts["sal_kosher"] / 50
        salt = min(Decimal(5), 15 * load / (2 + load)).quantize(
            Decimal(".01"), rounding=ROUND_HALF_UP
        )
        expect(lab.slider("Salado")).to_have_attribute("data-score", f"{salt.normalize():f}")
        heat = lab.slider("Picante").get_attribute("data-score")
        assert heat is not None and 0 < Decimal(heat) < 5
        lab.save("BIRRIA de prueba")
        lab.close_sheet()
    with test_log.step("Reopen the locally saved sheet"):
        library = lab.page.get_by_test_id("session-blends")
        library.get_by_role("button", name="Abrir ficha", exact=True).click()
        sheet = lab.page.get_by_test_id("hypothesis-print-preview")
        expect(sheet.locator("#hypothesis-sheet-title")).to_have_text("BIRRIA de prueba")
        expect(sheet).to_contain_text("Documento")
        expect(sheet).to_contain_text("SES-001")
        expect(sheet).to_contain_text("Alias")
        expect(sheet.locator(".lab-sheet-quantities tbody tr")).to_have_count(3)
        expect(sheet.locator(".lab-sheet-quantities table")).not_to_contain_text("%")
        expect(sheet.locator(".lab-sheet-quantities small")).to_contain_text("1 g = 1 %")
        radar = sheet.locator(".lab-radar svg.lab-live-radar")
        expect(radar).to_have_count(2)
        for group in radar.all():
            expect(group).to_be_visible()
            expect(group).to_have_attribute("data-limit", "5")
            expect(group.locator("text.live-scale")).to_have_text("Perfil 0–5")
            expect(group.locator("text[data-axis]")).to_have_count(5)
            expect(group.locator("polygon[data-proposal]")).to_have_count(1)
        tastes = sheet.locator('svg.lab-live-radar[data-group="Sabores"]')
        expect(tastes.locator("desc")).to_contain_text(f"Salado: {salt.normalize():f}.")
        aromas = sheet.locator('svg.lab-live-radar[data-group="Picor y aromas"]')
        expect(aromas.locator("desc")).to_contain_text(f"Picante: {heat}.")
        expect(tastes.locator("desc")).not_to_contain_text("propuesta")
