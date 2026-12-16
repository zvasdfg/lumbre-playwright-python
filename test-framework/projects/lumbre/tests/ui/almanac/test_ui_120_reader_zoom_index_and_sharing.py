import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.almanac, pytest.mark.regression]


@pytest.mark.case("UI-120", "Almanac search and keyboard panning without changing page")
def test_find_title_and_read_with_keyboard(almanac):
    reader = almanac
    reader.dialog.get_by_role("button", name="Buscar lámina", exact=True).click()
    field = reader.dialog.get_by_role(
        "searchbox", name="Buscar por número, título o tema", exact=True
    )
    expect(field).to_be_focused()
    for phrase, number in (
        ("cómo acomodar las brasas", "004"), ("temperatura interna", "007"),
        ("¿Cómo limpiar la parrilla?", "009"), ("como controlar llamaradas", "010"),
        ("cómo comparar dos mezclas", "024"), ("grasa infiltrada", "039"),
        ("tabla de picar", "058"), ("qué hacer con las sobras", "074"),
        ("quemada por fuera", "079"), ("qué asar de verduras", "105"),
        ("106", "106"), ("132", "132"),
    ):
        field.fill(phrase)
        results = reader.dialog.locator("#almanac-search li")
        expect(results).to_have_count(1)
        expect(results.first).to_contain_text(f"{number} ·")
    field.fill("tema inexistente")
    expect(reader.dialog.locator("#almanac-search li")).to_have_count(0)
    expect(reader.dialog.locator("#almanac-search")).to_contain_text("Sin resultados")
    field.fill("DOC. 106")
    result = reader.dialog.locator("#almanac-search li button")
    expect(result).to_contain_text("106 ·")
    field.press("Tab")
    expect(result).to_be_focused()
    result.press("Escape")
    expect(reader.dialog).to_be_visible()
    expect(field).not_to_be_visible()
    toggle = reader.dialog.get_by_role("button", name="Buscar lámina", exact=True)
    expect(toggle).to_be_focused()
    toggle.press("Enter")
    expect(field).to_be_focused()
    field.fill("distribucion de carbon")
    match = reader.dialog.get_by_role("button", name="004 · Distribución de carbón", exact=True)
    expect(match).to_be_visible()
    field.press("Enter")
    expect(reader.status).to_contain_text("DOC. 004")

    area = reader.dialog.get_by_role("region", name="Área de lectura del Almanaque")
    expect(area).to_be_focused()
    reader.dialog.get_by_role("button", name="Ampliar para leer", exact=True).click()
    expect(area).to_be_focused()
    area.press("ArrowRight")
    assert area.evaluate("""e => new Promise(resolve => {
      if (e.scrollLeft > 0) return resolve(e.scrollLeft);
      e.addEventListener('scroll', () => resolve(e.scrollLeft), { once: true });
      setTimeout(() => resolve(e.scrollLeft), 1000);
    })""") > 0
    expect(reader.status).to_contain_text("DOC. 004")
    reader.dialog.get_by_role("button", name="Página siguiente", exact=True).click()
    expect(reader.status).to_contain_text("DOC. 005")
    zoom = reader.dialog.get_by_role("button", name="Ajustar página", exact=True)
    expect(zoom).to_have_attribute("aria-pressed", "true")
