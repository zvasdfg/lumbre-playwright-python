from decimal import ROUND_HALF_UP, Decimal

import pytest
from playwright.sync_api import expect

from projects.lumbre.data.cases import INGREDIENTS

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]

AXES = {
    "salado": "Salado",
    "dulce": "Dulce",
    "acido": "Ácido",
    "amargo": "Amargo",
    "umami": "Umami",
    "picante": "Picante",
    "ahumado": "Ahumado",
    "herbal": "Herbal",
    "citrico": "Cítrico",
    "terroso": "Terroso",
}


def check_weighted_profile(page, catalog, amounts):
    total = sum(amounts.values())
    assert total == 100
    bench = page.locator(".experiment-bench")
    bench.get_by_role("button", name="Ajustar sabor", exact=True).click()
    profile = page.get_by_role("dialog", name="Ajustar sabor", exact=True)
    expect(profile.locator("svg.lab-live-radar")).to_have_count(2)
    for axis, label in AXES.items():
        weighted = sum(
            catalog[key]["perfil_sensorial"][axis] * grams for key, grams in amounts.items()
        )
        score = (weighted / total).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        # Level 5 means the highest feasible adjustment, not a raw taste score of 5.
        slider = profile.locator(f'[data-axis="{axis}"] input[type="range"]')
        assert Decimal(slider.get_attribute("data-score")) == score, axis
        value = str(Decimal(slider.input_value()).normalize())
        description = profile.locator(f'svg.lab-live-radar:has(text[data-axis="{axis}"]) desc')
        expect(description).to_contain_text(f"{label}: original {value}, propuesta {value}")
    # Both taste and aroma charts keep the same range after edits.
    for radar in profile.locator("svg.lab-live-radar").all():
        axes = radar.locator("text[data-axis]")
        expect(axes).to_have_count(5)
        expect(radar).to_have_attribute("data-limit", "5")
        expect(radar.locator("text.live-scale")).to_have_text("Nivel 0–5")
    profile.get_by_role("button", name="Cerrar", exact=True).click()


@pytest.mark.case("UI-068", "Four peppers contribute to the radar by their recorded grams")
def test_multiple_peppers(lab):
    ids = ["sal_mar_gruesa", "pimienta_negra", "pimienta_blanca", "pimienta_rosa", "pimienta_verde"]
    catalog = {item["id"]: item for item in INGREDIENTS}
    amounts = {key: Decimal("50" if key == "sal_mar_gruesa" else "12.5") for key in ids}
    for ingredient in ids:
        lab.add(ingredient)
    page = lab.page
    group = lab.family(lab.card("pimienta_verde"))
    expect(group.locator("summary")).to_contain_text("4 seleccionados")
    for ingredient, grams in amounts.items():
        page.get_by_label("Gramos de " + catalog[ingredient]["nombre"], exact=True).fill(str(grams))
    check_weighted_profile(page, catalog, amounts)
    bench = page.locator(".experiment-bench")
    adjust = bench.get_by_role("button", name="Ajustar sabor", exact=True)
    page.get_by_label("Gramos de pimienta negra", exact=True).fill("1")
    amounts["pimienta_negra"] = Decimal("1")
    expect(adjust).to_have_count(0)
    amounts["sal_mar_gruesa"] = Decimal("61.5")
    lab.set_grams("sal_mar_gruesa", amounts["sal_mar_gruesa"])
    check_weighted_profile(page, catalog, amounts)
    page.get_by_role("button", name="Retirar pimienta blanca", exact=True).click()
    expect(group.locator("summary")).to_contain_text("3 seleccionados")
    expect(page.get_by_label("Gramos de pimienta blanca", exact=True)).to_have_count(0)
    del amounts["pimienta_blanca"]
    expect(adjust).to_have_count(0)
    amounts["sal_mar_gruesa"] = Decimal("74")
    lab.set_grams("sal_mar_gruesa", amounts["sal_mar_gruesa"])
    check_weighted_profile(page, catalog, amounts)
