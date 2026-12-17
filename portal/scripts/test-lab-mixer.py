"""Exercise the live sensory mixer with native mouse, touch and keyboard input."""
import os
from contextlib import contextmanager
from decimal import Decimal

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")
TASTES = ("Salado", "Dulce", "Ácido", "Amargo", "Umami")
AROMAS = ("Picante", "Ahumado", "Herbal", "Cítrico", "Terroso")


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def slider(panel, name):
    return panel.get_by_role("slider", name=name, exact=True)


def check_controls(panel, names):
    expect(panel.get_by_role("slider")).to_have_count(len(names))
    for name in names:
        control = slider(panel, name)
        expect(control).to_be_visible()
        expect(control).to_have_attribute("type", "range")


def check_width(page, panel):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    for area in (panel, panel.locator(".lab-dialog-content")):
        assert area.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), area


def grams(text):
    return Decimal(text.removesuffix("g").strip().replace(",", "."))


def bench(page):
    # Native modality hides the bench from accessibility queries during preview.
    fields = page.locator('.selected-ingredients input[id^="lab-bench-grams-"]')
    values = fields.evaluate_all("nodes => nodes.map(n => [n.id, n.value])")
    return {key.removeprefix("lab-bench-grams-"): grams(value) for key, value in values}


def proposal(panel, original):
    rows = panel.locator("tr[data-ingredient-id]")
    expect(rows.first).to_be_visible()
    data = rows.evaluate_all("""rows => rows.map(row =>
        [row.dataset.ingredientId, ...Array.from(row.cells, cell => cell.innerText.trim())])""")
    before, after = {}, {}
    for key, label, old, new in data:
        assert key and label and key not in before, data
        before[key], after[key] = grams(old), grams(new)
        assert before[key] >= 0 and after[key] >= 0, data
    assert {k: v for k, v in before.items() if v} == original, data
    assert before != after and sum(before.values()) == sum(after.values()), data
    return {k: v for k, v in after.items() if v}


@contextmanager
def drag(page, control, touch):
    """Keep the pointer down while the caller inspects the live preview."""
    control.evaluate("el => el.scrollIntoView({block: 'nearest', behavior: 'instant'})")
    bounds = control.bounding_box()
    assert bounds
    low, value, high = control.evaluate("el => [+el.min, el.valueAsNumber, +el.max]")
    assert low <= value < high
    y = bounds["y"] + bounds["height"] / 2
    track = bounds["width"] - 20
    start = bounds["x"] + 10 + track * (value - low) / (high - low)
    end = start + (bounds["x"] + bounds["width"] - 10 - start) * 0.6
    if touch:
        session = page.context.new_cdp_session(page)

        def send(event, x=None):
            session.send("Input.dispatchTouchEvent", {
                "type": event, "touchPoints": [] if x is None else [{"x": x, "y": y, "id": 1}],
            })

        send("touchStart", start)
        try:
            for i in range(1, 9):
                send("touchMove", start + (end - start) * i / 8)
            yield
        finally:
            send("touchEnd")
            session.detach()
    else:
        page.mouse.move(start, y)
        page.mouse.down()
        try:
            page.mouse.move(end, y, steps=8)
            yield
        finally:
            page.mouse.up()


def run(context, touch):
    errors = []
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE_URL + "/#laboratorio")
    expect(page.locator('[data-app-ready="true"]')).to_be_visible()
    guide = page.get_by_role("region", name="Guía para crear un sazonador", exact=True)
    guide.get_by_role("combobox", name="¿Qué vas a cocinar?", exact=True).select_option("pollo")
    expect(guide.get_by_role("radio")).to_have_count(0)
    expect(guide.locator("svg.lab-live-radar")).to_have_count(2)
    expect(guide.locator('tr[data-ingredient-id="paprika_ahumada"] td:last-child')).to_have_text("28 g")
    button(guide, "Usar esta mezcla").click()
    expect(page.locator(".selected-ingredients li").first).to_be_visible()
    original = bench(page)
    assert sum(original.values()) == 100 and all(v > 0 for v in original.values())

    trigger = button(page, "Ajustar sabor")
    trigger.click()
    panel = page.get_by_role("dialog", name="Ajustar sabor", exact=True)
    expect(panel).to_be_visible()
    if page.viewport_size["width"] < 700:
        check_controls(panel, AROMAS)
        button(panel, "Sabores").click()
        check_controls(panel, TASTES)
        check_width(page, panel)
        button(panel, "Picor y aromas").click()
        check_controls(panel, AROMAS)
    else:
        check_controls(panel, TASTES + AROMAS)

    citrus = slider(panel, "Cítrico")
    apply = button(panel, "Aplicar ajuste")
    plot = panel.locator('svg[data-group="Picor y aromas"]')
    radar = plot.locator("[data-proposal]")
    expect(radar).to_be_visible()
    expect(panel.locator(".mix-result")).to_contain_text("Ingredientes del lote")
    if touch:
        expect(panel.locator(".mix-glance")).to_contain_text("Lote de 100 g")
        expect(slider(panel, "Terroso")).to_be_in_viewport()
    initial_shape = radar.get_attribute("points")
    assert initial_shape and len(initial_shape.split()) == 5
    initial_value = citrus.input_value()
    expect(apply).to_be_disabled()
    with drag(page, citrus, touch):
        expect(plot).to_be_in_viewport(ratio=0.95)
        expect(citrus).not_to_have_value(initial_value)
        expect(apply).to_be_enabled()
        expect(radar).not_to_have_attribute("points", initial_shape)
        preview = proposal(panel, original)
        assert preview["cascara_limon"] > 0
        expect(panel.locator(".mix-advice")).to_contain_text("cáscara de limón")
        assert bench(page) == original
    assert proposal(panel, original) == preview
    check_width(page, panel)
    button(panel, "Cerrar").click()
    expect(panel).to_have_count(0)
    assert bench(page) == original

    trigger.click()
    expect(citrus).to_have_value(initial_value)
    expect(radar).to_have_attribute("points", initial_shape)
    expect(apply).to_be_disabled()
    citrus.press("ArrowRight")
    expect(citrus).to_be_focused()
    expect(citrus).not_to_have_value(initial_value)
    expect(apply).to_be_enabled()
    expect(radar).not_to_have_attribute("points", initial_shape)
    if touch:
        # Reduced motion must paint the target directly, without interpolating.
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        assert radar.evaluate("""async el => {
            const points = el.getAttribute('points');
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
            return el.getAttribute('points') === points;
        }""")
    assert bench(page) == original
    button(panel, "Restablecer").click()
    expect(citrus).to_have_value(initial_value)
    expect(radar).to_have_attribute("points", initial_shape)
    expect(apply).to_be_disabled()
    assert bench(page) == original

    citrus.press("ArrowRight")
    expect(apply).to_be_enabled()
    expected = proposal(panel, original)
    apply.click()
    expect(panel).to_have_count(0)
    assert bench(page) == expected
    button(page, "Deshacer cambio").click()
    assert bench(page) == original

    # A single dialog owns both charts; a cancelled multi-axis change never
    # leaks into the bench or blocks saving.
    expect(page.locator(".experiment-bench .lab-radar")).to_have_count(0)
    trigger.click()
    slider(panel, "Cítrico").press("End")
    expect(slider(panel, "Cítrico")).to_have_value("5")
    citrus_only = proposal(panel, original)
    smoke = slider(panel, "Ahumado")
    smoke.press("ArrowRight")
    combined = proposal(panel, original)
    assert combined != citrus_only and combined["cascara_limon"] > 0
    assert bench(page) == original
    page.keyboard.press("Escape")
    expect(panel).to_have_count(0)
    expect(button(page, "Revisar ajuste pendiente")).to_have_count(0)
    assert bench(page) == original

    # First visits: the zero end of a slider can be beyond the achievable
    # balance. The exclusion shortcut must actually remove the contributors.
    trigger.click()
    slider(panel, "Picante").press("Home")
    button(panel, "Probar sin picante").click()
    expect(slider(panel, "Picante")).to_have_value("0")
    expect(slider(panel, "Picante")).to_be_disabled()
    check_width(page, panel)
    button(panel, "Cerrar").click()
    assert bench(page) == original
    button(page, "Restricciones").click()
    for name in ("Sin sal", "Sin picante"):
        field = panel.get_by_role("checkbox", name=name, exact=True)
        expect(field).to_be_visible()
        field.check()
    clean = proposal(panel, original)
    assert sum(clean.values()) == 100 and not set(clean).intersection(original)
    check_width(page, panel)
    button(panel, "Aplicar ajuste").click()
    assert bench(page) == clean
    button(page, "Cómo usarla").click()
    guide = page.get_by_role("dialog", name="¿Cuánta mezcla usar?", exact=True)
    guide.locator("input[name=target]").fill("1800")
    guide.get_by_role("checkbox", name="Ya tiene sal o marinada").check()
    expect(guide).to_contain_text("Tu mezcla ya es sin sal añadida")
    button(guide, "Cerrar").click()
    button(page, "Deshacer cambio").click()
    assert bench(page) == original

    # Applying only a scale preference should be reversible too.
    trigger.click()
    scale = panel.get_by_role("combobox", name="Mi báscula")
    scale.select_option("0.01")
    apply.click()
    trigger.click()
    expect(scale).to_have_value("0.01")
    button(panel, "Cerrar").click()
    button(page, "Deshacer cambio").click()
    trigger.click()
    expect(scale).to_have_value("1")
    button(panel, "Cerrar").click()
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**browser_launch_options())
        for width, height, touch in ((1280, 800, False), (320, 640, True)):
            context = browser.new_context(
                viewport={"width": width, "height": height}, is_mobile=touch, has_touch=touch,
                reduced_motion="reduce" if touch else "no-preference",
            )
            try:
                run(context, touch)
                mode = "touch + reduced motion" if touch else "mouse"
                print(f"PASS {width}: {mode}, live radar/grams, cancel, keyboard, reset, apply and undo", flush=True)
            finally:
                context.close()
        browser.close()
