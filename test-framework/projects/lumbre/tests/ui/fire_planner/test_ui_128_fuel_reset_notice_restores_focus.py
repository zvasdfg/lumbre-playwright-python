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


@pytest.mark.case("UI-128", "Discarded manual consumption is explained outside its collapsed options")
def test_fuel_reset_notice_brings_focus_to_its_adjustment(page, app_url):
    editor = setup(page, app_url)
    settings = editor.locator(".planner-reference-settings > summary")
    settings.click()
    rate = editor.get_by_label("Consumo por hora", exact=True)
    rate.fill("0.45")
    settings.click()
    editor.get_by_label("Temperatura de trabajo", exact=True).fill("215")
    notice = editor.locator(".planner-fuel-notice")
    expect(notice).to_contain_text("Se quitó el consumo por hora manual al cambiar la temperatura.")
    notice.get_by_role("link", name="Revisar el ajuste", exact=True).click()
    expect(rate).to_be_focused()
    expect(rate).to_have_value("")
    rate.fill("0.6")
    expect(notice).to_have_count(0)
