import pytest
from playwright.sync_api import expect

from projects.lumbre.components.fire_planner import FirePlanner

pytestmark = [pytest.mark.ui, pytest.mark.regression, pytest.mark.planner, pytest.mark.portal]


@pytest.mark.case(
    "UI-033", "Delete/undo survives reload and duplicate cancellation preserves original"
)
@pytest.mark.parametrize("width", [390, 1440])
def test_library_transitions(page, app_url, width):
    page.set_viewport_size({"width": width, "height": 900})
    page.goto(app_url)
    planner = FirePlanner(page)
    planner.open()
    editor = planner.editor
    editor.get_by_label("Horas de cocción", exact=True).fill("2")
    editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()
    name = editor.get_by_label("Nombre del plan", exact=True)
    name.fill("Domingo")
    editor.get_by_role("button", name="Guardar plan", exact=True).click()
    cards = editor.get_by_test_id("fire-presets").locator("article")
    expect(cards).to_have_count(1)
    editor.get_by_role("button", name="Eliminar plan Domingo", exact=True).click()
    expect(cards).to_have_count(0)
    editor.get_by_role("button", name="Deshacer eliminación", exact=True).click()
    expect(cards).to_have_count(1)
    page.reload()
    planner.open()
    expect(cards).to_have_count(1)
    editor.get_by_role("button", name="Duplicar plan Domingo", exact=True).click()
    name.fill("Domingo")
    editor.get_by_role("button", name="Guardar plan", exact=True).click()
    confirmation = editor.get_by_role("group", name="Confirmar reemplazo", exact=True)
    expect(confirmation).to_be_visible()
    confirmation.get_by_role("button", name="Cancelar", exact=True).click()
    expect(cards).to_have_count(1)
    expect(confirmation).to_have_count(0)
