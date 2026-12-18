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


# Independent dry-blend references for this fixture only. The four peppers
# have different heat potencies, even when their catalog ratings coincide.
HEAT_GRAMS = {
    "pimienta_negra": 35,
    "pimienta_blanca": 32,
    "pimienta_rosa": 75,
    "pimienta_verde": 47,
}
BACKGROUND = tuple(map(Decimal, ("0", ".055", ".21", ".49", ".85", "1.3")))


def pepper_profile(catalog, amounts):
    loads = {axis: Decimal(0) for axis in AXES}
    for key, grams in amounts.items():
        for axis, value in catalog[key]["perfil_sensorial"].items():
            if axis == "picante" and key in HEAT_GRAMS:
                loads[axis] += grams / HEAT_GRAMS[key]
            elif axis == "salado" and key == "sal_mar_gruesa":
                loads[axis] += grams / 50
            else:
                loads[axis] += grams * BACKGROUND[value] / 100
    loads["amargo"] /= 1 + loads["salado"] / 10 + loads["dulce"] * Decimal(".08")
    return {
        axis: min(Decimal(5), 15 * load / (2 + load)).quantize(
            Decimal(".01"), rounding=ROUND_HALF_UP
        )
        for axis, load in loads.items()
    }


def check_weighted_profile(lab, catalog, amounts, *, requested=None):
    requested = requested or {}
    total = sum(amounts.values())
    assert total == 100
    assert min(amounts.values()) > 0
    expect(lab.editor.locator("svg.lab-live-radar")).to_have_count(2)
    lab.editor.get_by_role("button", name="Por peso", exact=True).click()
    expect(lab.editor.locator('svg[data-view="weight"] polygon[data-proposal]')).to_have_count(2)
    scores = pepper_profile(catalog, amounts)
    for axis, label in AXES.items():
        score = scores[axis]
        slider = lab.slider(label)
        assert Decimal(slider.get_attribute("data-score")) == score, axis
        goal = requested.get(axis)
        if goal is not None:
            expect(slider).to_have_value(str(goal))
        target = "Sin preferencia" if goal is None else f"Objetivo {goal} de 5"
        radar_target = "sin preferencia" if goal is None else f"objetivo {goal}"
        description = lab.editor.locator(f'svg.lab-live-radar:has(text[data-axis="{axis}"]) desc')
        expect(description).to_contain_text(
            f"{label}: {radar_target}, mezcla por peso {score.normalize():f}"
        )
        expect(slider).to_have_attribute(
            "aria-valuetext", f"{target}. Mezcla por peso {score.normalize():f} de 5."
        )
    for radar in lab.editor.locator("svg.lab-live-radar").all():
        expect(radar.locator("text[data-axis]")).to_have_count(5)
        expect(radar).to_have_attribute("data-limit", "5")
        expect(radar.locator("text.live-scale")).to_have_text("Escala 0–5")


@pytest.mark.case("UI-068", "Four peppers contribute to the radar by their recorded grams")
def test_multiple_peppers(lab):
    ids = ["sal_mar_gruesa", "pimienta_negra", "pimienta_blanca", "pimienta_rosa", "pimienta_verde"]
    catalog = {item["id"]: item for item in INGREDIENTS}
    for ingredient in ids:
        lab.add(ingredient)
    before = lab.weights()
    assert set(before) == set(ids)
    check_weighted_profile(lab, catalog, before)
    lab.show_group("Picor y aromas")
    lab.slider("Picante").press("End")
    after = lab.weights()
    assert before != after and before.keys() == after.keys()
    check_weighted_profile(lab, catalog, after, requested={"picante": 5})
    lab.remove("pimienta_blanca")
    expect(lab.row("pimienta_blanca")).to_have_count(0)
    assert set(lab.weights()) == set(ids) - {"pimienta_blanca"}
    check_weighted_profile(lab, catalog, lab.weights(), requested={"picante": 5})
