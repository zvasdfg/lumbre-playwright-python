import pytest
from playwright.sync_api import expect

from projects.lumbre.components.fire_planner import FirePlanner

pytestmark = [
    pytest.mark.ui,
    pytest.mark.regression,
    pytest.mark.planner,
    pytest.mark.cross_browser,
    pytest.mark.portal,
]


@pytest.mark.parametrize("hours", ["0", "-1", "48.1"])
@pytest.mark.case("UI-074", "Duration bounds reject invalid plans and recover")
def test_duration_bounds_and_recovery(page, app_url, hours):
    # The legacy direct URL remains usable without clicking the summary.
    page.goto(app_url.rstrip("/") + "/#planificador-avanzado")
    planner = FirePlanner(page)
    expect(planner.details).to_have_attribute("open", "")
    editor = planner.editor
    duration = editor.get_by_label("Horas de cocción", exact=True)
    duration.fill(hours)
    assert not duration.evaluate("e => e.checkValidity()")
    editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()
    expect(editor.get_by_role("status", name="Plan de fuego listo")).to_have_count(0)
    duration.fill("2")
    editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()
    expect(editor.get_by_role("status", name="Plan de fuego listo")).to_be_visible()
