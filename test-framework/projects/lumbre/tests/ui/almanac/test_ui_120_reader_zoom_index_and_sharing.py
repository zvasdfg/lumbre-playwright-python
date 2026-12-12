import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.almanac, pytest.mark.regression]


@pytest.mark.case("UI-120", "The Almanac finds a title and keyboard-pans enlarged pages without changing page")
def test_find_title_and_read_with_keyboard(almanac):
    reader = almanac
    reader.dialog.get_by_role("button", name="Buscar lámina", exact=True).click()
    field = reader.dialog.get_by_role("searchbox", name="Buscar por número, título o tema", exact=True)
    expect(field).to_be_focused()
    field.fill("distribucion de carbon")
    expect(reader.dialog.get_by_role("button", name="004 · Distribución de carbón", exact=True)).to_be_visible()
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
    expect(reader.dialog.get_by_role("button", name="Ajustar página", exact=True)).to_have_attribute("aria-pressed", "true")
