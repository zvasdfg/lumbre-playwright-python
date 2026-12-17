"""Acceptance checks against the standalone static preview (no backend fixtures)."""
from browser_test_options import browser_launch_options
from decimal import Decimal
from pathlib import Path
import os
from playwright.sync_api import expect, sync_playwright

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")
ALMANAC_COUNT = 132

def check_print_action(page, sheet):
    page.evaluate("() => { window.__printCalls = 0; window.print = () => { window.__printCalls += 1; }; }")
    button = sheet.get_by_role("button", name="Imprimir ficha", exact=True)
    expect(button).to_be_in_viewport()
    button.click()
    assert page.evaluate("window.__printCalls") == 1, "Print button did not call window.print"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(**browser_launch_options())
    for width in (1440, 390):
        context = browser.new_context(viewport={"width": width, "height": 900})
        page = context.new_page()
        errors, api_requests, failed_assets = [], [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: api_requests.append(request.url)
                if "/api/" in request.url else None)
        page.on("response", lambda response: failed_assets.append(response.url)
                if response.status >= 400 else None)
        page.goto(BASE_URL)
        expect(page.locator('[data-app-ready="true"]')).to_be_visible()
        tools = page.get_by_role(
            "navigation", name="Herramientas de Lumbre" if width <= 850 else "Navegación principal", exact=True
        )
        expect(page.locator("main > section").first).to_have_attribute("id", "tienda")
        expect(page.get_by_role("heading", name="Sazonadores para cocinar al fuego.", exact=True)).to_be_visible()
        expect(page.locator("h1")).to_have_count(1)
        # Provisions is now first and must align without loading the deferred lab.
        if width <= 850:
            page.locator(".mobile-nav summary").click()
            page.locator('.mobile-nav a[href="#tienda"]').click()
        else:
            page.get_by_role("navigation", name="Navegación principal").get_by_role("link", name="Tienda", exact=True).click()
        page.wait_for_function("""() => {
            const target = document.getElementById('tienda');
            return Math.abs(target.getBoundingClientRect().top - parseFloat(getComputedStyle(target).scrollMarginTop)) < 4;
        }""")
        expect(page.get_by_test_id("product-card")).to_have_count(4)
        for index, name in enumerate(("Sazonador multiuso", "Sazonador para carne de res", "Sazonador para carne de cerdo", "Sazonador para carne de pollo")):
            store_link = page.get_by_role("link", name=f"Comprar {name} en la tienda", exact=True)
            expected_store_url = store_link.get_attribute("href")
            assert expected_store_url.startswith(f"https://lumbre16.mitiendanube.com/productos/lmb-f-{index + 1:03d}-")
            expect(store_link).to_be_visible()
            trigger = page.get_by_role("button", name=f"Ver ficha de {name}", exact=True)
            trigger.click()
            sheet = page.get_by_role("dialog", name=name, exact=True)
            expect(sheet).to_be_visible()
            buy_link = sheet.get_by_role("link", name="Comprar en la tienda ↗", exact=True)
            expect(buy_link).to_have_attribute("href", expected_store_url)
            # Ordinary sheet links must not override the primary button's white text.
            expect(buy_link).to_have_css("color", "rgb(255, 255, 255)")
            expect(buy_link).to_have_css("text-decoration-line", "none")
            buy_link.focus()
            expect(buy_link).to_have_css("color", "rgb(255, 255, 255)")
            expect(sheet.get_by_role("heading", name="¿Con qué combinarlo?", exact=True)).to_be_visible()
            expect(sheet.locator("svg.taste-radar")).to_have_count(2)
            for group, label, axes in (
                ("Sabores", "sabor", ["Salado", "Dulce", "Ácido", "Amargo", "Umami"]),
                ("Picor y aromas", "picor y aromas", ["Picante", "Ahumado", "Herbal", "Cítrico", "Terroso"]),
            ):
                radar = sheet.locator(f'svg.taste-radar[data-group="{group}"]')
                expect(radar).to_be_visible()
                expect(radar).to_have_attribute("aria-hidden", "true")
                expect(radar.locator(".radar-point")).to_have_count(5)
                expect(radar.locator("text[data-axis]")).to_have_text(axes)
                alternative = sheet.get_by_role("list", name=f"Aportes de {label} estimados", exact=True)
                expect(alternative.locator("li strong")).to_have_text(axes)
                expect(alternative).not_to_contain_text("Sin dato")
            expect(sheet).to_contain_text("no una medición del producto")
            expect(sheet.locator(".product-pairings li")).to_have_count(3)
            expect(sheet.get_by_role("button", name="Imprimir ficha", exact=True)).to_be_visible()
            check_print_action(page, sheet)
            content = sheet.inner_text()
            if width == 1440:
                page.pdf(path=f"/tmp/lumbre-print-product-{index + 1}.pdf", prefer_css_page_size=True, print_background=True)
            assert sheet.evaluate("e => e.scrollWidth <= e.clientWidth"), "Sheet overflow"
            if index == 0:
                sheet.locator(".product-balances").scroll_into_view_if_needed()
                page.screenshot(path=str(Path("/tmp") / f"lumbre-product-sheet-{width}.png"))
                page.keyboard.press("Escape")
            else:
                sheet.get_by_role("button", name="Cerrar ficha de producto", exact=True).click()
            expect(sheet).to_have_count(0)
            expect(trigger).to_be_focused()
            if index == 0:
                tools.get_by_role("link", name="Laboratorio", exact=True).click()
                expect(page.get_by_test_id("hypothesis-registry")).to_be_visible()
            registry_card = page.get_by_test_id("hypothesis-registry").locator(".hypothesis-card").nth(index)
            registry_card.get_by_role("button", name="Abrir ficha", exact=True).click()
            expect(sheet).to_be_visible()
            assert sheet.inner_text() == content, "Registry and provisions must show the same product sheet"
            sheet.get_by_role("button", name="Cerrar ficha de producto", exact=True).click()
        tools.get_by_role("link", name="Recetario", exact=True).click()
        expect(page.get_by_test_id("recipe-card")).to_have_count(6)
        for index in range(3):
            recipe_card = page.get_by_test_id("recipe-card").nth(index)
            title = recipe_card.locator("h3").inner_text()
            recipe_trigger = recipe_card.get_by_role("button")
            recipe_trigger.click()
            recipe_sheet = page.get_by_role("dialog", name=title, exact=True)
            expect(recipe_sheet).to_be_visible()
            expect(recipe_sheet).to_contain_text("Preparación paso a paso")
            expect(recipe_sheet.locator(".recipe-method li")).to_have_count(4)
            expect(recipe_sheet).to_contain_text("todavía no probada en cocina")
            check_print_action(page, recipe_sheet)
            assert recipe_sheet.evaluate("e => e.scrollWidth <= e.clientWidth")
            if width == 1440:
                page.pdf(path=f"/tmp/lumbre-print-recipe-{index + 1}.pdf", prefer_css_page_size=True, print_background=True)
            if index == 0:
                page.screenshot(path=f"/tmp/lumbre-recipe-{width}.png")
            page.keyboard.press("Escape")
            expect(recipe_sheet).to_have_count(0)
            expect(recipe_trigger).to_be_focused()
        page.get_by_role("button", name="Ir a página 2", exact=True).click()
        expect(page.get_by_test_id("recipe-page-status")).to_contain_text("7–12")
        expect(page.get_by_test_id("recipe-page-status")).to_contain_text("de 14 recetas")

        tools.get_by_role("link", name="Calculador de combustible", exact=True).click()
        quick_fire = page.get_by_test_id("quick-fire-planner")
        expect(quick_fire).to_be_visible()
        advanced = page.get_by_test_id("fire-planner")
        expect(advanced).not_to_be_visible()
        advanced_details = page.locator("#planificador-avanzado")
        advanced_summary = advanced_details.locator(":scope > summary")
        advanced_summary.click()
        advanced.locator('select[name="equipment"]').select_option("offset")
        advanced.locator('select[name="cookingStyle"]').select_option("indirecto")
        advanced.get_by_role("button", name="Construir plan de fuego", exact=True).click()
        expect(advanced.get_by_role("status", name="Plan de fuego listo")).to_be_visible()
        advanced.get_by_label("Nombre del plan", exact=True).fill("Prueba local")
        advanced.get_by_role("button", name="Guardar plan", exact=True).click()
        page.reload()
        if advanced_details.get_attribute("open") is None:
            advanced_summary.click()
        advanced.get_by_role("button", name="Editar plan Prueba local", exact=True).click()
        expect(advanced.locator('select[name="equipment"]')).to_have_value("offset")

        # The laboratory is downloaded when visited, not at initial page load.
        tools.get_by_role("link", name="Laboratorio", exact=True).click()
        expect(page.get_by_label("Fórmula de partida", exact=True)).to_have_count(0)
        designer = page.get_by_role("region", name="Diseñador de sazonadores", exact=True)
        expect(designer.locator(".mix-row input[type=range]")).to_have_count(10)
        expect(designer.locator(".mix-row input[data-score]")).to_have_count(0)
        designer.get_by_label("Mi báscula", exact=True).select_option("0.01")
        designer.locator(".design-search summary").click()
        search = designer.get_by_role("searchbox", name="Buscar ingrediente", exact=True)
        save = designer.get_by_role("button", name="Guardar mezcla", exact=True)
        recipe = designer.locator(".design-recipe")
        ingredients = ("sal kosher", "pimienta negra", "ajo granulado", "cebolla granulada")

        def weights(names):
            rows = recipe.locator("tbody tr")
            expect(rows).to_have_count(len(names))
            amounts = {}
            for name in names:
                row = rows.filter(has_text=name)
                grams = row.locator("td[data-grams]")
                expect(grams).to_be_visible()
                amounts[name] = Decimal(grams.get_attribute("data-grams"))
                expect(grams).to_have_text(f"{amounts[name]} g")
            assert min(amounts.values()) > 0 and sum(amounts.values()) == 100, amounts
            expect(recipe.locator("tfoot")).to_contain_text("100 g")
            return amounts

        for count, name in enumerate(ingredients, 1):
            search.fill(name)
            add = designer.get_by_role("button", name=f"Agregar {name}", exact=True)
            add.click()
            expect(add).to_be_disabled()
            if count == 1:
                expect(recipe.locator("tbody tr")).to_have_count(1)
                expect(recipe.locator("td[data-grams]")).to_have_count(0)
                expect(save).to_have_count(0)
                expect(designer).to_contain_text("Elige otro ingrediente")
            else:
                weights(ingredients[:count])
        expect(designer.locator(".mix-row input[data-score]")).to_have_count(10)
        expect(designer.locator('input[aria-label^="Gramos de "]')).to_have_count(0)
        recipe.get_by_role("button", name="Retirar cebolla granulada", exact=True).click()
        weights(ingredients[:-1])
        search.fill("cebolla granulada")
        designer.get_by_role("button", name="Agregar cebolla granulada", exact=True).click()
        final_weights = weights(ingredients)
        assert any(g % 1 for g in final_weights.values()), final_weights
        designer.get_by_label("Tipo de fuego", exact=True).select_option("indirecto")
        assert weights(ingredients) == final_weights
        alias = designer.get_by_label("Nombre de tu mezcla", exact=True)
        alias.fill("SP")
        expect(save).to_be_disabled()
        alias.fill("SPG local")
        expect(save).to_be_enabled()
        expect(page.get_by_role("button", name="Escalar mezcla", exact=True)).to_have_count(0)
        save.click()
        expect(page.get_by_test_id("hypothesis-print-preview")).to_be_visible()
        experiment = page.get_by_test_id("hypothesis-print-preview")
        expect(experiment.locator("#hypothesis-sheet-title")).to_have_text("SPG local")
        expect(experiment.locator(".hypothesis-print-header dl div").filter(has_text="Alias")).to_contain_text("SPG local")
        expect(experiment.locator(".hypothesis-print-header dl div").filter(has_text="Documento")).to_contain_text("SES-")
        expect(experiment).not_to_contain_text("Captura aportada")
        expect(experiment).not_to_contain_text("Sal reservada")
        expect(experiment).not_to_contain_text("codex-clipboard")
        expect(experiment.get_by_role("heading", name="Cantidades para preparar tu mezcla")).to_be_visible()
        expect(experiment.locator(".lab-sheet-quantities tbody tr")).to_have_count(4)
        expect(experiment.locator(".lab-sheet-quantities thead th")).to_have_count(2)
        expect(experiment.locator(".lab-sheet-quantities table")).not_to_contain_text("%")
        expect(experiment.locator(".lab-sheet-quantities small")).to_contain_text("1 g = 1 %")
        for name, grams in final_weights.items():
            row = experiment.locator(".lab-sheet-quantities tbody tr").filter(has_text=name)
            expect(row.locator("td")).to_have_text(f"{grams} g")
        expect(experiment.locator(".lab-sheet-quantities tfoot")).to_contain_text("100 g")
        check_print_action(page, experiment)
        reading_area = experiment.locator(".hypothesis-sheet-body")
        reading_area.evaluate("e => e.scrollTop = e.scrollHeight")
        assert reading_area.evaluate("e => e.scrollTop > 0"), "Preview did not scroll"
        expect(experiment.get_by_role("button", name="Cerrar ficha técnica", exact=True)).to_be_in_viewport(ratio=1)
        check_print_action(page, experiment)
        if width == 1440:
            page.pdf(path="/tmp/lumbre-print-experiment.pdf", prefer_css_page_size=True, print_background=True)
        page.get_by_role("button", name="Cerrar ficha técnica", exact=True).click()
        page.reload()
        expect(page.get_by_test_id("session-blends")).to_contain_text("SPG local")
        for name, grams in final_weights.items():
            expect(page.get_by_test_id("session-blends")).to_contain_text(f"{name} · {grams} g")
        expect(page.get_by_test_id("hypothesis-registry").locator(".hypothesis-card")).to_have_count(4)

        page.get_by_role("button", name="Almanaque", exact=False).click()
        page.get_by_role("button", name="Página siguiente", exact=True).click()
        almanac_status = page.get_by_test_id("almanac-page-status")
        expect(almanac_status).to_contain_text("DOC. 001")
        almanac_index = page.get_by_label("Ir a una página del almanaque")
        expect(almanac_index.locator("option")).to_have_count(ALMANAC_COUNT + 1)  # Cover
        for ordinal in range(1, ALMANAC_COUNT + 1):
            document = f"{ordinal:03d}"
            almanac_index.select_option(str(ordinal))
            expect(almanac_status).to_contain_text(f"DOC. {document} ·")
            image = page.get_by_test_id("almanac-page").locator("img")
            expect(image).to_have_attribute("src", f"/editorial/almanac/page-{document}.jpeg")
            width_expected, height_expected = (1254, 1254)
            expect(image).to_have_js_property("naturalWidth", width_expected)
            expect(image).to_have_js_property("naturalHeight", height_expected)
        expect(page.get_by_role("button", name="Página siguiente", exact=True)).to_be_disabled()
        page.get_by_role("button", name="Página anterior", exact=True).click()
        expect(almanac_status).to_contain_text(f"DOC. {ALMANAC_COUNT - 1:03d}")
        page.get_by_role("button", name="Cerrar almanaque", exact=True).click()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Horizontal overflow"
        assert not api_requests, api_requests
        assert not errors, errors
        assert not failed_assets, failed_assets
        page.screenshot(path=str(Path("/tmp") / f"lumbre-static-{width}.png"))
        context.close()
        print(f"PASS {width}px: tools, static catalog, loaded assets, printable sheets and no API traffic")
    browser.close()
