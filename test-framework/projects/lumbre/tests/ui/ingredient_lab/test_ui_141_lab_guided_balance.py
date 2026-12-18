import re
from decimal import Decimal

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.laboratory, pytest.mark.portal]


def show_balance(lab, name):
    editor = lab.editor
    tabs = editor.get_by_role("group", name="Elige una gráfica", exact=True)
    compact = tabs.is_visible()
    radar = lab.show_group(name)
    if compact:
        expect(tabs.get_by_role("button", name=name, exact=True)).to_have_attribute(
            "aria-pressed", "true"
        )
    expect(editor.locator("svg.lab-live-radar:visible")).to_have_count(1 if compact else 2)
    expect(editor.get_by_role("slider")).to_have_count(5 if compact else 10)
    expect(radar).to_be_visible()
    expect(radar.locator("text[data-axis]")).to_have_count(5)
    mode = editor.get_by_role("button", name="Por ingrediente", exact=True)
    if mode.is_visible() and mode.get_attribute("aria-pressed") == "true":
        expect(radar).to_have_attribute("data-view", "contributions")
        expect(radar.locator(".live-ring")).to_have_count(2)
        expect(radar.locator(".live-scale, .live-goal")).to_have_count(0)
    else:
        expect(radar).to_have_attribute("data-limit", "5")
        expect(radar.locator("text.live-scale")).to_have_text("Escala 0–5")
        expect(radar.locator(".live-ring")).to_have_count(5)
        if mode.is_visible():
            expect(radar).to_have_attribute("data-view", "weight")
    return radar


def batch(lab, step=Decimal("1")):
    amounts = lab.weights()
    assert 2 <= len(amounts) == lab.rows.count() <= 12
    assert min(amounts.values()) > 0 and sum(amounts.values()) == 100
    assert all(value % step == 0 for value in amounts.values())
    expect(lab.editor.locator(".design-recipe tfoot")).to_contain_text("100 g")
    return amounts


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


def check_guided_balance(lab):
    editor = lab.editor
    expect(editor.locator("svg.lab-live-radar")).to_have_count(2)
    expect(editor.locator("input[type=range]")).to_have_count(10)
    expect(editor.get_by_role("radio")).to_have_count(0)
    expect(editor.get_by_role("combobox", name="Tipo de fuego")).to_be_visible()
    expect(lab.rows).to_have_count(0)
    expect(lab.suggestions).to_have_count(0)
    goals = lab.goals()
    assert len(goals) == 10 and all(v == 0 for v in goals.values())
    for group, labels in [
        ("Sabores", ["Salado", "Dulce", "Ácido", "Amargo", "Umami"]),
        ("Picor y aromas", ["Picante", "Ahumado", "Herbal", "Cítrico", "Terroso"]),
    ]:
        chart = show_balance(lab, group)
        for label in labels:
            bar = lab.slider(label)
            expect(bar).to_be_visible()
            for attribute, value in (("min", "0"), ("max", "5"), ("step", "0.1")):
                expect(bar).to_have_attribute(attribute, value)
            bar.press("End")
            goals[label] = 5
            assert lab.goals() == goals
            expect(chart.locator("desc")).to_contain_text(f"{label}: objetivo 5")
            expect(lab.rows).to_have_count(0)
            expect(lab.suggestions.first).to_be_visible()
    assert sum(lab.goals().values()) == 50
    expect(editor.get_by_role("button", name="Usar ejemplo", exact=True)).to_have_count(0)
    lab.undo()
    assert lab.goals() == {**goals, "Terroso": 0}


def check_optional_examples(lab):
    dishes = lab.editor.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True)
    expect(dishes.locator("option")).to_have_count(7)
    bases = set()
    for dish in ("res", "pollo", "cerdo", "vegetales", "pescado", "mariscos", "cordero"):
        dishes.select_option(dish)
        expect(dishes).to_have_value(dish)
        expect(lab.rows).to_have_count(0)
        lab.editor.get_by_role("button", name="Usar ejemplo", exact=True).click()
        amounts = batch(lab)
        bases.add(frozenset(amounts.items()))
        assert any(lab.goals().values())
        lab.undo()
        expect(lab.rows).to_have_count(0)
    assert len(bases) == 7
    dishes.select_option("res")
    lab.editor.get_by_role("button", name="Usar ejemplo", exact=True).click()
    before, goals = batch(lab), lab.goals()
    dishes.select_option("pollo")
    assert batch(lab) == before and lab.goals() == goals
    clear = lab.editor.get_by_role("button", name="Empezar de nuevo", exact=True)
    dialog = lab.page.get_by_role("dialog", name="¿Cambiar de mezcla?", exact=True)
    clear.click()
    dialog.get_by_role("button", name="Cancelar", exact=True).click()
    assert batch(lab) == before and lab.goals() == goals
    clear.click()
    dialog.get_by_role("button", name="Conservar y continuar", exact=True).click()
    expect(lab.rows).to_have_count(0)
    assert sum(lab.goals().values()) == 0
    lab.page.get_by_role("button", name="Recuperar borrador", exact=True).click()
    assert batch(lab) == before and lab.goals() == goals
    expect(dishes).to_have_value("pollo")


def check_smoke_and_earth(lab):
    editor = lab.editor
    chart = show_balance(lab, "Picor y aromas")
    smoke, earth = lab.slider("Ahumado"), lab.slider("Terroso")
    smoke.press("End")
    expect(earth).to_have_value("0")
    expect(earth).to_have_attribute("aria-valuetext", "Sin preferencia. Sin mezcla todavía.")
    expect(chart.locator("desc")).to_contain_text("Terroso: sin preferencia")
    editor.locator('button[data-avoid="terroso"]').click()
    expect(earth).to_have_attribute("aria-valuetext", "Objetivo 0 de 5. Sin mezcla todavía.")
    expect(chart.locator("desc")).to_contain_text("Terroso: objetivo 0")
    goals = lab.goals()
    assert sum(goals.values()) == goals["Ahumado"] == 5
    advice = editor.locator(".design-warning").filter(has_text="ahumar durante la cocción")
    expect(advice).to_be_visible()
    expect(lab.rows).to_have_count(0)
    smoky = lab.suggestions.filter(has_text="Para reforzar el ahumado").first
    ingredient = smoky.get_attribute("data-ingredient-id")
    smoky.get_by_role("button", name=re.compile("^Añadir ")).click()
    expect(lab.row(ingredient)).to_be_visible()
    expect(lab.rows).to_have_count(1)
    lab.add("sal_kosher")
    amounts = batch(lab)
    assert set(amounts) == {"sal_kosher", ingredient}
    assert lab.goals() == goals
    score = Decimal(earth.get_attribute("data-score"))
    # The smoke axis can now saturate without eliminating its earthy residual.
    anchor = {"paprika_ahumada": 26, "chile_morita": 15, "chipotle_seco": 15}[ingredient]
    grams = amounts[ingredient]
    expected_smoke = min(Decimal(5), 15 * grams / (2 * anchor + grams))
    observed_smoke = Decimal(smoke.get_attribute("data-score"))
    assert score > 0 and abs(observed_smoke - expected_smoke) <= Decimal(".005")
    expect(advice).to_contain_text(f"Terroso en la mezcla: {score}/5")
    expect(chart.locator("desc")).to_contain_text(f"Terroso: objetivo 0, mezcla por peso {score}")
    expect(earth).to_have_attribute(
        "aria-valuetext", f"Objetivo 0 de 5. Mezcla por peso {score} de 5."
    )
    lab.page.reload()
    lab.open()
    show_balance(lab, "Picor y aromas")
    assert lab.goals() == goals
    assert Decimal(earth.get_attribute("data-score")) == score
    expect(earth).to_have_attribute(
        "aria-valuetext", f"Objetivo 0 de 5. Mezcla por peso {score} de 5."
    )
    expect(advice).to_contain_text(f"Terroso en la mezcla: {score}/5")
    lab.save("Ahumado sin terroso")
    sheet = lab.page.get_by_test_id("hypothesis-print-preview")
    actual_smoke = sheet.locator('.lab-sheet-goals tr[data-axis="ahumado"] td')
    actual_earth = sheet.locator('.lab-sheet-goals tr[data-axis="terroso"] td')
    expect(actual_smoke).to_have_text(["5", str(observed_smoke)])
    expect(actual_earth).to_have_text(["0", str(score)])
    lab.page.emulate_media(media="print")
    expect(actual_earth.first).to_be_visible()
    expect(actual_earth.last).to_be_visible()
    expect(actual_smoke.first).to_be_visible()
    expect(sheet.locator("svg.lab-live-radar:visible")).to_have_count(2)


def check_optional_counterpoint(lab):
    lab.slider("Salado").press("End")
    show_balance(lab, "Picor y aromas")
    lab.slider("Picante").press("End")
    goals = lab.goals()
    assert goals["Picante"] == goals["Salado"] == 5 and sum(goals.values()) == 10
    lab.add("sal_kosher")
    lab.add("pimienta_negra")
    before = batch(lab)
    assert set(before) == {"sal_kosher", "pimienta_negra"}
    extra = lab.suggestions.filter(has_text="Para equilibrar").first
    key = extra.get_attribute("data-ingredient-id")
    amount = extra.locator("strong").filter(has_text=re.compile(r" · \d+(?:\.\d+)? g$"))
    expect(amount).to_be_visible()
    expect(extra.locator(".lab-impact")).to_contain_text("Antes → después · lote de 100 g")
    expect(extra.locator(".lab-impact > .impact-lines")).to_be_visible()
    offered = Decimal(amount.inner_text().split(" · ")[-1].removesuffix(" g"))
    assert key not in before and offered > 0
    extra.get_by_role("button", name=re.compile("^Aplicar cambio: ")).click()
    after = batch(lab)
    assert set(after) == set(before) | {key} and after[key] == offered
    assert lab.goals() == goals
    lab.undo()
    assert batch(lab) == before and lab.goals() == goals


def check_restrictions_and_scale(lab):
    editor = lab.editor
    scale = editor.get_by_role("combobox", name="Mi báscula", exact=True)
    expect(scale).to_have_value("1")
    editor.get_by_role("combobox", name="¿Qué vas a cocinar?").select_option("pollo")
    lab.slider("Umami").press("End")
    allow = exclude_yeast(editor)
    expect(lab.suggestions.filter(has_text="levadura nutricional")).to_have_count(0)
    expect(lab.suggestions.filter(has_text="Para reforzar el umami").first).to_be_visible()
    yeast = lab.lookup("levadura_nutricional")
    add = yeast.get_by_role("button", name="Agregar levadura nutricional", exact=True)
    expect(add).to_be_disabled()
    expect(add).to_have_text("Excluido")
    yeast.get_by_role("button", name="Ver ficha de levadura nutricional").click()
    dialog = lab.page.get_by_role("dialog", name="levadura nutricional", exact=True)
    expect(dialog.get_by_role("button", name="Agregar a la fórmula")).to_be_disabled()
    dialog.get_by_role("button", name="Cerrar ficha", exact=True).click()
    lab.add("sal_kosher")
    lab.add("ajo_granulado")
    lab.add("shiitake_seco")
    original, goals = batch(lab), lab.goals()
    assert set(original) == {"sal_kosher", "ajo_granulado", "shiitake_seco"}
    lab.page.reload()
    lab.open()
    assert lab.goals() == goals and batch(lab) == original
    editor.locator(".mix-preferences summary").click()
    expect(allow).to_be_visible()
    expect(
        lab.lookup("levadura_nutricional").get_by_role(
            "button", name="Agregar levadura nutricional"
        )
    ).to_be_disabled()
    allow.click()
    expect(allow).to_have_count(0)
    expect(add).to_be_enabled()
    assert batch(lab) == original
    scale.select_option("0.1")
    editor.get_by_role("checkbox", name="Solo mis ingredientes", exact=True).check()
    expect(lab.suggestions).to_have_count(0)
    # Salty is already at 5; ask for less to exercise redistribution and undo.
    lab.slider("Salado").press("ArrowRight")
    adjusted = batch(lab, Decimal("0.1"))
    assert adjusted.keys() == original.keys() and adjusted["sal_kosher"] < original["sal_kosher"]
    assert lab.goals() == {**goals, "Salado": Decimal("0.1")}
    lab.undo()
    assert batch(lab) == original and lab.goals() == goals
    no_salt = editor.get_by_role("checkbox", name="Sin sal", exact=True)
    no_salt.check()
    expect(lab.row("sal_kosher")).to_have_count(0)
    assert set(batch(lab, Decimal("0.1"))) == {"ajo_granulado", "shiitake_seco"}
    assert lab.goals() == goals
    lab.undo()
    expect(no_salt).not_to_be_checked()
    assert batch(lab) == original and lab.goals() == goals


def check_saved_profile_update(lab):
    page, editor = lab.page, lab.editor
    lab.add("sal_kosher")
    lab.add("pimienta_negra")
    lab.slider("Salado").press("End")
    before = batch(lab)
    lab.save("Prueba con bitácora")
    sheet = page.get_by_test_id("hypothesis-print-preview")
    document = sheet.locator(".hypothesis-print-header dd").first.inner_text()
    lab.close_sheet()

    records = page.get_by_test_id("session-blends").locator("article")
    records.get_by_role("button", name="Bitácora (0)", exact=True).click()
    journal = page.get_by_role("dialog", name="Bitácora de pruebas", exact=True)
    journal.get_by_label("¿Qué cocinaste?", exact=True).fill("Bistec")
    journal.get_by_label("¿Cómo quedó y qué cambiarías?", exact=True).fill("Le faltó acidez.")
    journal.get_by_role("combobox", name="¿La repetirías?").select_option(label="Con ajustes")
    journal.get_by_role("button", name="Guardar prueba", exact=True).click()
    expect(journal.locator(".lab-tasting")).to_contain_text("Le faltó acidez.")
    journal.get_by_role("button", name="Cerrar", exact=True).click()

    # Neither ingredient contributes acidity. Changing that target alone cannot
    # justify a second copy of the same gram formula or a silently stale sheet.
    update = editor.get_by_role("button", name="Actualizar perfil guardado", exact=True)
    expect(update).to_have_count(0)
    lab.slider("Ácido").press("End")
    expect(lab.slider("Ácido")).to_have_attribute("data-score", "0")
    assert batch(lab) == before
    expect(editor).to_contain_text("Los mismos gramos están guardados como «Prueba con bitácora».")
    expect(update).to_be_enabled()
    editor.get_by_role("button", name="Abrir ficha guardada", exact=True).click()
    acid = sheet.locator('.lab-sheet-goals tr[data-axis="acido"] td')
    expect(acid).to_have_text(["—", "0"])
    lab.close_sheet()
    food = editor.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True)
    scale = editor.get_by_role("combobox", name="Mi báscula", exact=True)
    food.select_option("pollo")
    scale.select_option("0.1")
    allow = exclude_yeast(editor)
    expected = lab.goals()
    assert batch(lab) == before
    update.click()
    expect(sheet.locator(".hypothesis-print-header dd").first).to_have_text(document)
    expect(sheet.locator("#hypothesis-sheet-title")).to_have_text("Prueba con bitácora")
    expect(acid).to_have_text(["5", "0"])
    expect(sheet.locator(".lab-sheet-goals tbody tr")).to_have_count(10)
    lab.close_sheet()
    page.reload()
    lab.open()
    expect(records).to_have_count(1)
    expect(update).to_have_count(0)
    expect(editor).not_to_contain_text("Borrador sin guardar.")
    records.get_by_role("button", name="Bitácora (1)", exact=True).click()
    expect(journal.locator(".lab-tasting")).to_contain_text("Le faltó acidez.")
    journal.get_by_role("button", name="Cerrar", exact=True).click()
    records.get_by_role("button", name="Crear variante", exact=True).click()
    expect(page.locator("#design-start")).to_be_focused()
    assert batch(lab) == before and lab.goals() == expected
    expect(food).to_have_value("pollo")
    expect(scale).to_have_value("0.1")
    editor.locator(".mix-preferences summary").click()
    expect(allow).to_be_visible()


@pytest.mark.case(
    "UI-141", "Independent goals, optional examples, restrictions, suggestions and undo"
)
@pytest.mark.parametrize(
    "scenario",
    [
        check_guided_balance,
        check_optional_examples,
        check_smoke_and_earth,
        check_optional_counterpoint,
        check_restrictions_and_scale,
        check_saved_profile_update,
    ],
    ids=lambda scenario: scenario.__name__.removeprefix("check_"),
)
def test_guided_balance(lab, scenario):
    scenario(lab)
