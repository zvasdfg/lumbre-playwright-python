import re

import pytest
from playwright.sync_api import expect

pytestmark = [
    pytest.mark.ui,
    pytest.mark.regression,
    pytest.mark.recipes,
    pytest.mark.matrix,
    pytest.mark.recipes_matrix,
    pytest.mark.portal,
]


def expect_ink_image(image, recipe_id):
    expect(image).to_have_attribute(
        "src", f"/editorial/recipe-illustrations/ink-r001/recipe-{recipe_id}.jpg"
    )
    expect(image).to_have_attribute("alt", re.compile(r"^Ilustración a tinta de .+"))
    image.scroll_into_view_if_needed()
    expect(image).not_to_have_js_property("naturalWidth", 0)
    expect(image).to_have_css("object-fit", "contain")
    assert image.evaluate("e => Math.abs(e.naturalWidth / e.naturalHeight - 1.5) < 0.03")


@pytest.mark.case("UI-034", "Every recipe shows its own ink illustration and complete sheet")
def test_all_recipe_sheets(page, app_url):
    page.set_viewport_size({"width": 390, "height": 900})
    page.goto(app_url.rstrip("/") + "/#recetas")
    status = page.get_by_test_id("recipe-page-status")
    expect(status).to_be_visible()
    match = re.search(r"de\s*(\d+)\s*recetas", status.inner_text(), re.IGNORECASE)
    assert match, status.inner_text()
    total = int(match.group(1))
    assert total == 14, "Only the new 14 recipe sheets belong in the public catalog"
    visited = set()
    visited_ids = set()
    while True:
        cards = page.get_by_test_id("recipe-card")
        for card in cards.all():
            title = card.locator("h3").inner_text()
            assert title not in visited, f"Duplicate recipe across pages: {title}"
            label = card.locator(".quick-recipe-number").inner_text()
            assert label.isdigit(), label
            recipe_id = int(label)
            expect_ink_image(card.locator(".quick-recipe-illustration"), recipe_id)
            trigger = card.get_by_role("button")
            trigger.click()
            sheet = page.get_by_role("dialog", name=title, exact=True)
            expect(sheet).to_be_visible()
            expect(sheet).to_contain_text("Preparación paso a paso")
            expect(sheet).to_contain_text("Notas y fuentes")
            expect(sheet.locator(".recipe-method li")).to_have_count(4)
            expect(sheet.locator(".recipe-sheet-illustration figcaption")).to_have_text("Ilustración de referencia")
            expect_ink_image(sheet.locator(".recipe-sheet-illustration img"), recipe_id)
            expect(sheet.get_by_role("button", name="Imprimir ficha", exact=True)).to_be_visible()
            assert sheet.evaluate("e=>e.scrollWidth<=e.clientWidth"), title
            page.keyboard.press("Escape")
            expect(sheet).to_have_count(0)
            expect(trigger).to_be_focused()
            visited.add(title)
            visited_ids.add(recipe_id)
        next_page = page.get_by_role("button", name="Siguiente →", exact=True)
        if not next_page.is_enabled():
            break
        before = status.inner_text()
        next_page.click()
        expect(status).not_to_have_text(before)
    assert len(visited) == total
    assert visited_ids == set(range(103, 117))
    print(f"UI-034: {len(visited)} unique recipes inspected")
