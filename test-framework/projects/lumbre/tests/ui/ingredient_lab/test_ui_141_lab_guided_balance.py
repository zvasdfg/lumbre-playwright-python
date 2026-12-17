from decimal import Decimal

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


def weights(fields):
    return {
        field.get_attribute("id").removeprefix("lab-bench-grams-"): Decimal(
            field.input_value().replace(",", ".")
        )
        for field in fields.all()
    }


def proposal(editor):
    rows = editor.get_by_role("table", name="Gramos por ingrediente").locator("tbody tr")
    amounts = {
        row.get_attribute("data-ingredient-id"): Decimal(
            row.locator("td:last-child").text_content().removesuffix(" g")
        )
        for row in rows.all()
    }
    assert None not in amounts and len(amounts) == rows.count()
    assert min(amounts.values()) >= 0 and sum(amounts.values()) == 100
    return {item: grams for item, grams in amounts.items() if grams > 0}


def intensities(editor):
    sliders = editor.locator('input[type="range"]')
    expect(sliders).to_have_count(10)
    values = {
        bar.get_attribute("aria-label"): Decimal(bar.get_attribute("data-score"))
        for bar in sliders.all()
    }
    assert len(values) == 10 and all(0 <= value <= 5 for value in values.values())
    return values


def show_balance(editor, name):
    tabs = editor.get_by_role("group", name="Rasgos a ajustar", exact=True)
    compact = tabs.is_visible()
    if compact:
        tab = tabs.get_by_role("button", name=name, exact=True)
        tab.click()
        expect(tab).to_have_attribute("aria-pressed", "true")
    expect(editor.locator("svg.lab-live-radar:visible")).to_have_count(1 if compact else 2)
    expect(editor.get_by_role("slider")).to_have_count(5 if compact else 10)
    radar = editor.locator(f'svg.lab-live-radar[data-group="{name}"]')
    expect(radar).to_be_visible()
    expect(radar.locator("text[data-axis]")).to_have_count(5)
    expect(radar).to_have_attribute("data-limit", "5")
    expect(radar.locator("text.live-scale")).to_have_text("Nivel 0–5")
    return radar


def exclude_yeast(editor):
    search = editor.get_by_role("searchbox", name="Buscar ingrediente para excluir", exact=True)
    if not search.is_visible():
        editor.locator(".mix-preferences summary").click()
    search.fill("levadura")
    editor.get_by_role("button", name="Excluir levadura nutricional", exact=True).click()
    expect(search).to_have_value("")
    excluded = editor.get_by_role("list", name="Ingredientes excluidos", exact=True)
    allow = excluded.get_by_role("button", name="Permitir levadura nutricional", exact=True)
    expect(allow).to_be_visible()
    return allow


@pytest.mark.case("UI-141", "Guide, locks, preview and undo keep one exact 100 g batch")
def test_guided_balance(lab):
    page = lab.page
    guide = page.get_by_role("region", name="Guía para crear un sazonador", exact=True)
    expect(guide).to_contain_text("1 g = 1 % del lote")
    dishes = guide.get_by_role("combobox", name="¿Qué vas a cocinar?")
    expect(guide.get_by_role("radio")).to_have_count(0)
    expect(guide.get_by_role("combobox", name="Tipo de fuego")).to_be_visible()
    expect(guide.get_by_role("button", name="Crear desde cero")).to_be_visible()
    expect(guide.locator("svg.lab-live-radar")).to_have_count(2)
    expect(dishes.locator("option")).to_have_count(7)
    bases = set()
    for dish in ("res", "pollo", "cerdo", "vegetales", "pescado", "mariscos", "cordero"):
        dishes.select_option(dish)
        expect(dishes).to_have_value(dish)
        amounts = proposal(guide)
        assert len(amounts) >= 2 and all(value % 1 == 0 for value in amounts.values())
        bases.add(frozenset(amounts.items()))
    assert len(bases) == 7
    dishes.select_option("pollo")
    show_balance(guide, "Sabores")
    allow = exclude_yeast(guide)
    umami = guide.get_by_role("slider", name="Umami", exact=True)
    umami.press("End")
    expect(umami).to_have_value("5")
    assert Decimal(umami.get_attribute("data-score")) < 5
    alternative = proposal(guide)
    assert "levadura_nutricional" not in alternative and "shiitake_seco" in alternative
    allow.click()
    expect(allow).to_have_count(0)
    dishes.select_option("res")
    original = proposal(guide)
    tastes = show_balance(guide, "Sabores")
    initial_tastes = tastes.locator("desc").text_content()
    salt_bar = guide.get_by_role("slider", name="Salado", exact=True)
    initial_salt = Decimal(salt_bar.input_value())
    salt_bar.press("ArrowLeft")
    assert Decimal(salt_bar.input_value()) < initial_salt
    expect(tastes.locator("desc")).not_to_have_text(initial_tastes)
    less_salt = proposal(guide)
    assert less_salt["sal_kosher"] < original["sal_kosher"]
    aromas = show_balance(guide, "Picor y aromas")
    citrus = guide.get_by_role("slider", name="Cítrico", exact=True)
    initial_citrus = Decimal(citrus.input_value())
    initial_plot = aromas.locator("desc").text_content()
    citrus.press("ArrowRight")
    assert Decimal(citrus.input_value()) > initial_citrus
    expect(aromas.locator("desc")).not_to_have_text(initial_plot)
    adjusted = proposal(guide)
    assert adjusted != less_salt
    assert adjusted["sal_kosher"] <= less_salt["sal_kosher"]
    profile = intensities(guide)
    guide.get_by_role("button", name="Usar esta mezcla", exact=True).click()
    expect(dishes).not_to_be_visible()
    bench = page.locator(".experiment-bench")
    expect(bench.get_by_label("Nombre de tu mezcla", exact=True)).to_have_value("Mezcla para res")
    # Keep reading the original values even while the modal makes the bench inert.
    fields = bench.locator('.selected-ingredients input[role="spinbutton"]')
    expect(fields).to_have_count(len(adjusted))
    before = weights(fields)
    assert before == adjusted
    expect(bench.locator(".lab-profile-panel, svg.lab-live-radar")).to_have_count(0)
    for field, grams in zip(fields.all(), before.values(), strict=True):
        expect(field.locator("..")).to_contain_text(f"{grams} %")

    bench.get_by_role("button", name="Ajustar sabor", exact=True).click()
    dialog = page.get_by_role("dialog", name="Ajustar sabor", exact=True)
    assert intensities(dialog) == profile
    scale = dialog.get_by_role("combobox", name="Mi báscula", exact=True)
    expect(scale).to_have_value("1")
    scale.select_option("0.1")
    dialog.locator(".mix-preferences summary").click()
    dialog.get_by_role("checkbox", name="Solo mis ingredientes", exact=True).check()
    show_balance(dialog, "Sabores")
    salt = dialog.get_by_role("slider", name="Salado", exact=True)
    original_salt = salt.get_attribute("data-score")
    bars = dialog.locator('input[type="range"]')
    before_lock = bars.evaluate_all("sliders => sliders.map(s => s.value)")
    dialog.get_by_role("button", name="Fijar Salado", exact=True).click()
    assert bars.evaluate_all("sliders => sliders.map(s => s.value)") == before_lock
    expect(salt).to_be_disabled()
    no_salt = dialog.get_by_role("checkbox", name="Sin sal", exact=True)
    no_salt.click()
    expect(no_salt).not_to_be_checked()
    expect(dialog).to_contain_text("rasgo fijo")
    show_balance(dialog, "Picor y aromas")
    smoke = dialog.get_by_role("slider", name="Ahumado", exact=True)
    expect(smoke).to_have_attribute("min", "0")
    expect(smoke).to_have_attribute("max", "5")
    original_smoke = Decimal(smoke.input_value())
    smoke.press("ArrowRight")
    assert Decimal(smoke.input_value()) > original_smoke
    expect(dialog.locator('input[aria-label="Salado"]')).to_have_attribute(
        "data-score", original_salt
    )
    after = proposal(dialog)
    assert after != before and after.keys() == before.keys()
    assert all(value % Decimal("0.1") == 0 for value in after.values())
    assert weights(fields) == before
    dialog.get_by_role("button", name="Aplicar ajuste", exact=True).click()
    expect(dialog).not_to_be_visible()
    assert weights(fields) == after
    bench.get_by_role("button", name="Deshacer cambio", exact=True).click()
    assert weights(fields) == before
    expect(bench.get_by_role("button", name="Guardar mezcla", exact=True)).to_be_enabled()

    # A veto for a future suggestion must also work without changing the current grams.
    restrictions = bench.get_by_role("button", name="Restricciones", exact=True)
    restrictions.click()
    expect(dialog.get_by_role("searchbox", name="Buscar ingrediente para excluir")).to_be_visible()
    allow = exclude_yeast(dialog)
    apply = dialog.get_by_role("button", name="Aplicar ajuste", exact=True)
    apply.click()
    expect(dialog).not_to_be_visible()
    assert weights(fields) == before
    yeast = lab.card("levadura_nutricional")
    lab.expand(lab.family(yeast))
    expect(yeast.get_by_role("button", name="Excluido", exact=True)).to_be_disabled()
    restrictions.click()
    allow.click()
    apply.click()
    expect(dialog).not_to_be_visible()
    expect(yeast.get_by_role("button", name="Agregar", exact=True)).to_be_enabled()
    assert weights(fields) == before
