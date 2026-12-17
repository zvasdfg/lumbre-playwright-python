import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


@pytest.mark.case("UI-017", "Twelfth ingredient blocks additions; removal restores capacity")
def test_selection_capacity(lab):
    ids = [
        "sal_mar_gruesa",
        "pimienta_negra",
        "ajo_granulado",
        "azucar_morena",
        "chile_pasilla",
        "comino",
        "sumac",
        "shiitake_seco",
        "romero",
        "cafe_molido",
        "cacao_puro",
        "pimienta_blanca",
    ]
    for ingredient in ids:
        lab.add(ingredient)
    expect(lab.rows).to_have_count(12)
    assert set(lab.weights()) == set(ids)
    assert sum(lab.weights().values()) == 100
    thirteenth = lab.lookup("pimienta_verde")
    add = thirteenth.get_by_role("button", name="Agregar pimienta verde", exact=True)
    expect(add).to_be_disabled()
    expect(lab.suggestions).to_have_count(0)
    lab.remove("pimienta_blanca")
    expect(lab.rows).to_have_count(11)
    lab.lookup("pimienta_verde")
    expect(add).to_be_enabled()
    add.click()
    expect(lab.rows).to_have_count(12)
    assert set(lab.weights()) == set(ids[:-1]) | {"pimienta_verde"}
    assert min(lab.weights().values()) > 0 and sum(lab.weights().values()) == 100
