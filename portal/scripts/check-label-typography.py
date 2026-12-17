"""Screen typography regression: run against the local static preview."""
import os

from browser_test_options import browser_launch_options
from playwright.sync_api import expect, sync_playwright

AUDIT = """() => [...document.querySelectorAll('body *')].flatMap(e => {
  if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return [];
  const hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  if (!hasText && !e.matches('input,select,textarea')) return [];
  return [null, '::before', '::after', ...(e.matches('input,textarea') ? ['::placeholder'] : [])].flatMap(p => {
    const s = getComputedStyle(e,p);
    if (p && p !== '::placeholder' && ['none','normal','""'].includes(s.content)) return [];
    return s.fontFamily.includes('ui-monospace') && s.fontStyle === 'normal' ? [] :
      [{tag:e.tagName, text:e.textContent.slice(0,70), pseudo:p, font:s.fontFamily, style:s.fontStyle}];
  });
})"""

with sync_playwright() as p:
    browser = p.chromium.launch(**browser_launch_options())
    for width in (390, 1440):
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.goto(os.environ.get("BASE_URL", "http://127.0.0.1:3001"), wait_until="networkidle")
        tools = page.get_by_role(
            "navigation", name="Herramientas de Lumbre" if width <= 850 else "Navegación principal", exact=True
        )

        def audit(state, printable=False):
            issues = page.evaluate(AUDIT)
            assert not issues, (width, state, issues)
            if printable:
                page.emulate_media(media="print")
                issues = page.evaluate(AUDIT)
                assert not issues, (width, state, "print", issues)
                page.emulate_media(media="screen")
            print(f"PASS {width}: {state}", flush=True)

        audit("all page text and controls")
        tools.get_by_role("link", name="Calculador de combustible", exact=True).click()
        page.locator("#planificador-avanzado > summary").click()
        editor = page.get_by_test_id("fire-planner")
        audit("advanced planner text and controls")
        editor.get_by_role("button", name="Construir plan de fuego").click()
        audit("generated fire plan")
        for i in range(4):
            page.locator(".product-card-open").nth(i).click()
            expect(page.get_by_role("dialog")).to_be_visible()
            audit(f"product sheet {i + 1} and SVG taste labels", printable=True)
            page.get_by_role("button", name="Cerrar ficha de producto", exact=True).click()
        tools.get_by_role("link", name="Recetario", exact=True).click()
        recipe_count = 0
        while True:
            for button in page.locator(".recipe-card button").all():
                button.click()
                expect(page.get_by_role("dialog")).to_be_visible()
                recipe_count += 1
                audit(f"recipe sheet {recipe_count}", printable=True)
                page.keyboard.press("Escape")
            next_page = page.locator(".recipe-pagination").get_by_role("button", name="Siguiente →")
            if next_page.is_disabled():
                break
            next_page.click()
        tools.get_by_role("link", name="Laboratorio", exact=True).click()
        designer = page.get_by_role("region", name="Diseñador de sazonadores", exact=True)
        designer.locator(".design-search summary").click()
        cards = designer.locator(".design-option")
        expect(cards).to_have_count(60)
        ids = cards.evaluate_all("cards => cards.map(card => card.dataset.ingredientId)")
        assert len(set(ids)) == 60, ids
        audit("laboratory controls, search results and target charts")
        wrapped_labels = designer.locator(".goal-labels span:visible").evaluate_all("""labels =>
            labels.filter(label => label.clientHeight > parseFloat(getComputedStyle(label).lineHeight) + 1)
                .map(label => label.innerText)""")
        assert not wrapped_labels, (width, "split chart headings", wrapped_labels)
        selector = designer.get_by_role("group", name="Elige una gráfica", exact=True)
        if selector.is_visible():
            selector.get_by_role("button", name="Picor y aromas", exact=True).click()
            audit("Picor y aromas controls and chart")
            selector.get_by_role("button", name="Sabores", exact=True).click()
        for ingredient in ids:
            card = designer.locator(f'.design-option[data-ingredient-id="{ingredient}"]')
            card.locator(".design-art").click()
            expect(page.locator(".ingredient-sheet")).to_be_visible()
            audit(f"ingredient sheet {ingredient}")
            page.get_by_role("button", name="Cerrar ficha", exact=True).click()
        for ingredient in ("ajo_granulado", "pimienta_negra", "sal_mar_gruesa"):
            card = designer.locator(f'.design-option[data-ingredient-id="{ingredient}"]')
            card.locator('button[aria-label^="Agregar "]').click()
        expect(designer.locator(".design-recipe tbody tr")).to_have_count(3)
        audit("computed weights, suggestions and save controls")
        page.get_by_label("Nombre de tu mezcla", exact=True).fill("Auditoría tipográfica")
        page.get_by_role("button", name="Guardar mezcla", exact=True).click()
        audit("custom experiment sheet", printable=True)
        page.get_by_role("button", name="Cerrar ficha técnica", exact=True).click()
        editor.get_by_label("Nombre del plan", exact=True).fill("Auditoría de fuego")
        editor.get_by_role("button", name="Guardar plan", exact=True).click()
        editor.get_by_role("button", name="Imprimir plan Auditoría de fuego", exact=True).click()
        audit("saved fire plan sheet", printable=True)
        page.screenshot(path=f"/tmp/lumbre-fire-plan-fonts-{width}.png")
        if width == 1440:
            page.pdf(path="/tmp/lumbre-fire-plan-fonts.pdf", prefer_css_page_size=True, print_background=True)
        page.get_by_role("button", name="Cerrar plan imprimible", exact=True).click()
        page.locator(".almanac-trigger").click()
        audit("almanac cover and controls")
        page.get_by_label("Ir a una página del almanaque").select_option("1")
        audit("almanac page controls (image text excluded)")
        page.close()
    browser.close()
