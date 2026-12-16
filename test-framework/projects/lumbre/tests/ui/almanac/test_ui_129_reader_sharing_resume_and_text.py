import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.almanac, pytest.mark.regression]


@pytest.mark.case("UI-129", "The Almanac shares one plate, resumes it and offers checked reading text")
def test_share_resume_and_access_text(almanac, app_url):
    reader = almanac
    reader.select(74)
    reader.dialog.get_by_role("button", name="Leer como texto", exact=True).click()
    expect(reader.dialog.get_by_role("heading", name="Enfría y guarda", exact=True)).to_be_visible()
    expect(reader.dialog.get_by_role("complementary", name="Nota editorial", exact=True)).to_be_visible()
    expect(reader.image).to_have_count(0)

    reader.page.evaluate("""Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('Clipboard blocked for test')) },
    })""")
    reader.dialog.get_by_role("button", name="Copiar enlace de esta lámina", exact=True).click()
    fallback = reader.dialog.get_by_role("textbox", name="No se pudo copiar automáticamente. Copia este enlace:", exact=True)
    expect(fallback).to_be_focused()
    link = fallback.input_value()
    assert link == f"{app_url.rstrip('/')}/?lamina=074#metodo"
    assert "lamina=" not in reader.page.url

    reader.close()
    reader.page.reload()
    reader.open()
    expect(reader.status).to_contain_text("DOC. 074")
    reader.dialog.get_by_role("button", name="Volver a portada", exact=True).click()
    expect(reader.status).to_have_text("PORTADA")
    reader.close()
    reader.page.goto(link.replace("?lamina=", "?from=boletin&lamina="))
    expect(reader.dialog).to_be_visible()
    expect(reader.status).to_contain_text("DOC. 074")
    history_length = reader.page.evaluate("history.length")
    reader.dialog.get_by_role("button", name="Página siguiente", exact=True).click()
    expect(reader.page).to_have_url(f"{app_url.rstrip('/')}/?from=boletin&lamina=075#metodo")
    assert reader.page.evaluate("history.length") == history_length
    reader.page.reload()
    expect(reader.status).to_contain_text("DOC. 075")
    reader.dialog.get_by_role("button", name="Volver a portada", exact=True).click()
    reader.page.reload()
    expect(reader.status).to_have_text("PORTADA")
    reader.close()
    expect(reader.page).to_have_url(f"{app_url.rstrip('/')}/?from=boletin#metodo")
    reader.page.reload()
    expect(reader.page.locator('[data-app-ready="true"]')).to_be_visible()
    expect(reader.dialog).to_have_count(0)
