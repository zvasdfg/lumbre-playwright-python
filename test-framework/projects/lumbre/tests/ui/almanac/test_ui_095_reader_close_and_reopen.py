import pytest
from playwright.sync_api import expect

pytestmark = [
    pytest.mark.ui,
    pytest.mark.portal,
    pytest.mark.almanac,
    pytest.mark.regression,
    pytest.mark.cross_browser,
]


@pytest.mark.case("UI-095", "Close/reopen resumes the plate and mode without moving background scroll")
def test_reader_close_reopen(almanac, app_url):
    reader = almanac
    background_y = reader.page.evaluate("scrollY")
    reader.select(11)
    reader.dialog.locator(".almanac-zoom").click()
    assert reader.page.evaluate("document.body.style.overflow === 'hidden'")
    reader.dialog.locator("#almanac-title").click()
    expect(reader.dialog).to_be_visible()
    reader.close()
    assert abs(reader.page.evaluate("scrollY") - background_y) <= 2
    reader.open()
    expect(reader.status).to_contain_text("DOC. 011")
    expect(reader.dialog.locator(".almanac-zoom")).to_have_attribute("aria-pressed", "true")
    reader.dialog.get_by_role("button", name="Volver a portada", exact=True).click()
    expect(reader.status).to_have_text("PORTADA")
    expect(reader.dialog.locator(".almanac-zoom")).to_have_count(0)
    expect(reader.page.get_by_role("button", name="Página anterior", exact=True)).to_be_disabled()
    # On small screens the reader fills the backdrop, so no backdrop target exists.
    if reader.page.viewport_size["width"] > 850:
        reader.page.mouse.click(1, 1)
        expect(reader.dialog).to_have_count(0)
        expect(reader.page.get_by_role("button", name="Almanaque", exact=False)).to_be_focused()
    else:
        reader.close()

    # The reader is an overlay, not a new history entry for every plate.
    footer = reader.page.get_by_role("navigation", name="Secciones en el pie")
    footer.get_by_role("link", name="Recetario", exact=True).click()
    expect(reader.page.locator("#recetas")).to_be_focused()
    previous = reader.page.url
    footer.get_by_role("link", name="Método", exact=True).click()
    expect(reader.page.locator("#metodo")).to_be_focused()
    reader.open()
    reader.select(105)
    reader.dialog.get_by_role("button", name="Página siguiente", exact=True).click()
    expect(reader.status).to_contain_text("DOC. 106")
    reader.page.go_back()
    expect(reader.page).to_have_url(previous)
    expect(reader.dialog).to_have_count(0)
    expect(reader.page.locator("#recetas")).to_be_focused()
    assert reader.page.evaluate("document.body.style.overflow !== 'hidden'")
    reader.page.go_forward()
    expect(reader.page.locator("#metodo")).to_be_focused()
    expect(reader.dialog).to_have_count(0)

    if reader.page.viewport_size["width"] > 850:
        # At the desktop breakpoint, the lazy trigger and font can resize
        # the header in the same frame. The portal fixture records page errors.
        page = reader.page
        page.set_viewport_size({"width": 851, "height": 690})
        page.goto(app_url.rstrip("/") + "/?qa=reader-width", wait_until="domcontentloaded")
        reader.open()
        reader.select(4)
        reader.dialog.get_by_role("button", name="Leer como texto", exact=True).click()
        for width in (850, 851):
            page.set_viewport_size({"width": width, "height": 690})
            page.wait_for_function("""w => {
                const header = document.querySelector(".site-header");
                const offset = getComputedStyle(document.documentElement).getPropertyValue("--portal-header-offset");
                return innerWidth === w && Math.abs(header.getBoundingClientRect().height - parseFloat(offset)) < 1;
            }""", arg=width)
        expect(reader.dialog.get_by_role("heading", name="Distribución de carbón", exact=True)).to_be_visible()
        reader.close()
