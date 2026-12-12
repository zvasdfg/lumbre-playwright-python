"""Recipe -> blend -> same recipe; isolated from store product navigation."""
from browser_test_options import browser_launch_options
from playwright.sync_api import sync_playwright, expect

BLEND_CASES = (
    ("Camarones a la parrilla", "LMB-F-001"),
    ("Carne asada · arrachera o bistec", "LMB-F-002"),
    ("Costillar de cerdo", "LMB-F-003"),
    ("Pechuga de pollo", "LMB-F-004"),
)

with sync_playwright() as p:
    browser = p.chromium.launch(**browser_launch_options())
    for width in (1440, 390):
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.goto("http://127.0.0.1:3001/#recetas")
        for title, code in BLEND_CASES:
            page.get_by_placeholder("Buscar receta...", exact=True).fill(title)
            card = page.get_by_test_id("recipe-card").filter(
                has=page.get_by_role("heading", name=title, exact=True)
            )
            expect(card).to_have_count(1)
            card.get_by_role("button").click()
            for _ in range(2):
                recipe = page.get_by_role("dialog", name=title, exact=True)
                # Manual restoration must not be adjusted by Chromium anchoring
                # after layout changes; this also guards the headed-only regression.
                expect(recipe).to_have_css("overflow-anchor", "none")
                link = recipe.locator(".recipe-blend-link")
                link.scroll_into_view_if_needed()
                scroll = recipe.evaluate("e => e.scrollTop")
                link.click()
                expect(page.get_by_role("dialog")).to_have_count(1)
                expect(page.get_by_role("dialog")).to_contain_text(code)
                back = page.get_by_role("button", name="Volver a la receta", exact=False)
                expect(back).to_be_visible()
                assert page.get_by_role("dialog").evaluate("e => e.scrollWidth <= e.clientWidth")
                page.emulate_media(media="print")
                expect(back).to_be_hidden()
                page.emulate_media(media="screen")
                back.click()
                expect(recipe).to_be_visible()
                expect(page.get_by_role("dialog")).to_have_count(1)
                expect(link).to_be_focused()
                assert abs(recipe.evaluate("e => e.scrollTop") - scroll) < 3
                expect(recipe.get_by_role("button", name="Volver a la receta", exact=False)).to_have_count(0)
            page.keyboard.press("Escape")
            expect(page.get_by_role("dialog")).to_have_count(0)
        if width == 1440:
            # On tall screens the streamlined ingredient link needs no dialog scroll.
            # A zero position must still restore focus after the round trip.
            page.set_viewport_size({"width": width, "height": 1400})
            title = "Camarones a la parrilla"
            page.get_by_placeholder("Buscar receta...", exact=True).fill(title)
            page.get_by_role("button", name=f"Ver receta {title}", exact=True).click()
            recipe = page.get_by_role("dialog", name=title, exact=True)
            link = recipe.locator(".recipe-blend-link")
            expect(link).to_be_in_viewport()
            assert recipe.evaluate("e => e.scrollTop") == 0
            link.click()
            page.get_by_role("button", name="Volver a la receta", exact=False).click()
            expect(link).to_be_focused()
            assert recipe.evaluate("e => e.scrollTop") == 0
            page.keyboard.press("Escape")
            expect(recipe).to_have_count(0)
        page.get_by_role("button", name="Ver ficha de Sazonador multiuso", exact=True).click()
        expect(page.get_by_role("button", name="Volver a la receta", exact=False)).to_have_count(0)
        page.keyboard.press("Escape")
        expect(page.get_by_role("dialog")).to_have_count(0)
        print(f"PASS {width}px: all four blends, repeated back, same recipe/scroll/focus, print and store isolation", flush=True)
        page.close()
    browser.close()
