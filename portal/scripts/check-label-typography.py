"""Screen typography regression: run against the local static preview."""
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
    browser = p.chromium.launch()
    for width in (390, 1440):
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.goto("http://127.0.0.1:3001", wait_until="networkidle")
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
        tools.get_by_role("link", name="Blend Creator", exact=True).click()
        expect(page.locator(".family-group-heading").first).to_be_visible()
        ingredient_count = 0
        for group in page.locator("details.ingredient-family-group").all():
            heading = group.locator(".family-group-heading")
            if group.get_attribute("open") is None:
                heading.click()
            for button in group.get_by_role("button", name="Ficha", exact=True).all():
                button.click()
                expect(page.get_by_role("dialog")).to_be_visible()
                ingredient_count += 1
                audit(f"ingredient sheet {ingredient_count}")
                page.get_by_role("button", name="Cerrar ficha", exact=True).click()
        assert ingredient_count == 60, ingredient_count
        for ingredient in ("ajo_granulado", "pimienta_negra", "sal_mar_gruesa"):
            card = page.get_by_test_id("ingredient-card").filter(has=page.locator(f'[data-ingredient-id="{ingredient}"]'))
            family = page.locator("details.ingredient-family-group").filter(has=card)
            if family.get_attribute("open") is None:
                family.locator("summary").click()
            card.get_by_role("button", name="Agregar", exact=True).click()
            page.locator(f"#lab-grams-{ingredient}").fill("20")
        page.get_by_label("Nombre de tu blend", exact=True).fill("Auditoría tipográfica")
        page.get_by_role("button", name="Guardar en esta sesión", exact=True).click()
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
