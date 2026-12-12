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


@pytest.mark.case("UI-127", "Invalid draft blocks conversion and its link opens the exact field")
def test_incomplete_range_keeps_existing_unit(page, app_url):
    editor = setup(page, app_url)
    customization = editor.locator(".planner-customize > summary")
    customization.click()
    editor.get_by_role("button", name="Añadir etapa", exact=True).click()
    editor.get_by_label("Nombre de etapa 1", exact=True).fill("Tanda")
    stage_temp = editor.get_by_label("Temperatura de etapa 1 (°C)", exact=True)
    stage_temp.fill("120–")
    unit = editor.get_by_label("Unidad de temperatura", exact=True)
    unit.select_option("F")
    expect(unit).to_have_value("C")
    expect(stage_temp).to_have_value("120–")
    expect(stage_temp).to_have_attribute("aria-invalid", "true")
    expect(stage_temp).to_have_attribute("aria-describedby", re.compile("issue-0"))

    customization.click()
    editor.get_by_role("alert").get_by_role("link", name=re.compile(r"No se cambió la unidad.*etapa 1")).click()
    expect(stage_temp).to_be_focused()
    stage_temp.fill("120–140")
    unit.select_option("F")
    expect(editor.get_by_label("Temperatura de etapa 1 (°F)", exact=True)).to_have_value("248–284")
