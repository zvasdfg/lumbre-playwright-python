import json
import re

import pytest
from playwright.sync_api import expect

from projects.lumbre.components.fire_planner import FirePlanner

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.planner, pytest.mark.portal]


def setup(page, app_url):
    page.goto(app_url.rstrip("/") + "/#planificador-avanzado")
    planner = FirePlanner(page)
    planner.open()
    return planner.editor


@pytest.mark.case("UI-118", "Changing units converts manual temperatures and paused drafts without changing saved plans")
def test_manual_units_and_paused_draft(page, app_url):
    editor = setup(page, app_url)
    customization = editor.locator(".planner-customize > summary")
    customization.click()
    temp = editor.get_by_label("Temperatura de trabajo", exact=True)
    temp.fill("180")
    add = editor.get_by_role("button", name="Añadir etapa", exact=True)
    for index, name in enumerate(("Cocinar", "Revisar"), 1):
        add.click()
        editor.get_by_label(f"Nombre de etapa {index}", exact=True).fill(name)
    editor.get_by_label("Temperatura de etapa 1 (°C)", exact=True).fill("120,5–140,5")
    editor.get_by_label("Temperatura de etapa 2 (°C)", exact=True).fill("225")
    editor.get_by_label("Tipo de etapa 2", exact=True).select_option("pausa")

    editor.get_by_label("Nombre del plan", exact=True).fill("Conversión de prueba")
    editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()
    editor.get_by_role("button", name="Imprimir / PDF", exact=True).click()
    printable = page.get_by_role("dialog")
    expect(printable.locator('[data-stage-kind="pausa"]')).to_contain_text("sin objetivo de temperatura")
    expect(printable).not_to_contain_text("225 °C")
    printable.get_by_role("button", name="Cerrar plan imprimible", exact=True).click()
    editor.get_by_role("button", name="Guardar plan", exact=True).click()
    expect(editor.get_by_text("Plan Conversión de prueba guardado en este navegador.")).to_be_visible()

    editor.locator(".planner-reference-settings > summary").click()
    rate = editor.get_by_label("Consumo por hora", exact=True)
    rate.fill("0.45")
    unit = editor.get_by_label("Unidad de temperatura", exact=True)
    unit.select_option("F")
    expect(temp).to_have_value("356")
    expect(rate).to_have_value("0.45")
    expect(editor.locator(".planner-fuel-notice")).to_have_count(0)
    expect(editor.get_by_label("Temperatura de etapa 1 (°F)", exact=True)).to_have_value("248.9–284.9")
    expect(editor.get_by_label("Temperatura de etapa 2 (°F)", exact=True)).to_have_value("")
    editor.get_by_role("button", name="Subir etapa 2", exact=True).click()
    editor.get_by_label("Tipo de etapa 1", exact=True).select_option("coccion")
    expect(editor.get_by_label("Temperatura de etapa 1 (°F)", exact=True)).to_have_value("437")
    editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()
    expect(editor.locator(".planner-result")).to_contain_text("356 °F")

    unit.select_option("C")
    expect(temp).to_have_value("180")
    expect(editor.get_by_label("Temperatura de etapa 1 (°C)", exact=True)).to_have_value("225")
    expect(editor.get_by_label("Temperatura de etapa 2 (°C)", exact=True)).to_have_value("120.5–140.5")
    saved = json.loads(page.evaluate("localStorage.getItem('lumbre.fire-planner.presets.v1')"))
    config = saved[0]["configuration"]
    assert config["unit"] == "C"
    assert [stage["temperature"] for stage in config["stages"]] == ["120,5–140,5", ""]
    assert "pauseTemperatureDraft" not in config
