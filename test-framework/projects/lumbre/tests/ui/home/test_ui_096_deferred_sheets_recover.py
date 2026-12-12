from urllib.parse import parse_qs, urlsplit

import pytest
from playwright.sync_api import expect

pytestmark = [
    pytest.mark.ui,
    pytest.mark.portal,
    pytest.mark.navigation,
    pytest.mark.regression,
    pytest.mark.cross_browser,
]


@pytest.mark.case(
    "UI-096", "Almanac, recipe and product chunk failures recover without losing storage"
)
@pytest.mark.parametrize("feature", ["fire-almanac", "recipe-sheet", "product-sheet"])
@pytest.mark.parametrize("failure", ["abort", "http503"])
def test_deferred_chunk_recovery(page, app_url, feature, failure):
    interrupted, recovered = [], []
    failing = True

    def respond(route):
        if not failing:
            recovered.append(route.request.url)
            route.continue_()
        else:
            interrupted.append(route.request.url)
            if failure == "abort":
                route.abort("failed")
            else:
                route.fulfill(status=503, body="Unavailable", headers={"Cache-Control": "no-store"})

    page.route(f"**/*{feature}*.js*", respond)
    page.goto(app_url)
    page.evaluate("""() => {
      localStorage.setItem('qa-deferred-local', 'saved-plan');
      sessionStorage.setItem('qa-deferred-session', 'saved-blend');
    }""")

    def open_feature():
        if feature == "fire-almanac":
            page.get_by_role("button", name="Almanaque", exact=False).click()
        elif feature == "recipe-sheet":
            page.get_by_test_id("recipe-card").first.get_by_role("button").click()
        else:
            page.get_by_role("button", name="Ver ficha de Sazonador multiuso", exact=True).click()

    open_feature()
    alert = page.get_by_role("alert").filter(has_text="No se pudo cargar esta sección")

    def retry_feature():
        with page.expect_navigation(wait_until="domcontentloaded"):
            alert.get_by_role("button", name="Recargar página", exact=True).click()
        if feature == "product-sheet":
            # The product URL restores the same dialog as soon as its chunk is ready.
            # A second click on the catalog button races that native modal.
            assert parse_qs(urlsplit(page.url).query).get("sazonador") == ["LMB-F-001"]
        else:
            open_feature()

    expect(alert).to_be_visible()
    assert interrupted, "The intended feature chunk must be interrupted"
    # A repeated outage must still offer recovery, never a blank page or loop.
    attempts = len(interrupted)
    retry_feature()
    expect(alert).to_be_visible()
    assert len(interrupted) > attempts, "The first retry must hit the simulated outage again"
    expect(alert.get_by_role("button", name="Recargar página", exact=True)).to_be_enabled()
    failing = False
    retry_feature()
    dialog = page.get_by_role("dialog", name="Sazonador multiuso", exact=True) if feature == "product-sheet" else page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    expect(page.get_by_role("alert")).to_have_count(0)
    assert recovered, "The chunk must actually reload after the outage"
    assert page.evaluate("localStorage.getItem('qa-deferred-local')") == "saved-plan"
    assert page.evaluate("sessionStorage.getItem('qa-deferred-session')") == "saved-blend"
