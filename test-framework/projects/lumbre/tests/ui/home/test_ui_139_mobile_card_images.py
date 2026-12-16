from urllib.parse import urlsplit

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.navigation]


@pytest.mark.case("UI-139", "Recipe entry skips jars; product thumbnails and sheets load on demand")
def test_mobile_card_images(page, app_url):
    page.set_viewport_size({"width": 390, "height": 844})
    photos = []
    page.on("request", lambda request: photos.append(urlsplit(request.url).path)
            if "/editorial/products/" in request.url else None)
    page.goto(app_url.rstrip("/") + "/#recetas")
    illustration = page.locator("#recetas .quick-recipe-illustration").first
    expect(illustration).to_be_in_viewport()
    expect(illustration).not_to_have_js_property("naturalWidth", 0)
    assert illustration.evaluate("img => img.currentSrc !== img.src")
    assert not photos, photos

    menu = page.locator(".mobile-nav")
    menu.locator("summary").click()
    menu.get_by_role("link", name="Tienda", exact=True).click()
    first = page.get_by_test_id("product-card").first
    thumbnail = first.locator("img")
    expect(thumbnail).to_be_in_viewport()
    expect(thumbnail).not_to_have_js_property("naturalWidth", 0)
    original = thumbnail.get_attribute("src")
    assert original and photos and urlsplit(original).path not in photos
    assert thumbnail.evaluate("img => img.currentSrc !== img.src")
    first.get_by_role("button").click()
    detail = page.get_by_role("dialog").locator("img").first
    expect(detail).to_have_attribute("src", original)
    expect(detail).not_to_have_js_property("naturalWidth", 0)
    assert urlsplit(original).path in photos
