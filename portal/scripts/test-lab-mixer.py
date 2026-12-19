"""Exercise the live sensory mixer with native mouse, touch and keyboard input."""
import os
import re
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
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(BASE_URL + "/#laboratorio")
    panel = page.get_by_role("region", name="Diseñador de sazonadores")
    expect(panel).to_be_visible()
    expect(page.locator(".lab-bench,.lab-guide,.lab-formula-start,.selected-ingredients")).to_have_count(0)
    rows = panel.locator(".design-recipe tbody tr")
    expect(rows).to_have_count(0)
    goals = panel.locator(".lab-goals")
    switch = panel.locator(".goal-switch")
    check_controls(goals, TASTES if switch.is_visible() else TASTES + AROMAS)
    if switch.is_visible():
        button(switch, "Picor y aromas").click()
        check_controls(goals, AROMAS)
    smoke = slider(goals, "Ahumado")
    earth = slider(goals, "Terroso")
    with drag(page, smoke, touch):
        assert 0 < float(smoke.input_value()) < 5
        expect(earth).to_have_value("0")
    smoke.press("End")
    expect(smoke).to_have_value("5")
    expect(earth).to_have_value("0")
    expect(earth).to_have_attribute("aria-valuetext", "Sin preferencia. Sin mezcla todavía.")
    radar = goals.locator('svg.lab-live-radar[data-group="Picor y aromas"] desc')
    expect(radar).to_contain_text("Terroso: sin preferencia")
    goals.locator('button[data-avoid="terroso"]').click()
    expect(earth).to_have_attribute("aria-valuetext", "Objetivo 0 de 5. Sin mezcla todavía.")
    expect(radar).to_contain_text("Terroso: objetivo 0")
    expect(rows).to_have_count(0)
    advice = panel.locator(".design-warning").filter(has_text="ahumar durante la cocción")
    expect(advice).to_be_visible()
    if touch:
        panel.locator(".design-go-suggestions").tap()
        expect(panel.locator(".design-suggestions")).to_be_focused()
        expect(panel.locator(".design-suggestion").first).to_be_in_viewport()
        button(panel, "Volver a las barras ↑").tap()
        expect(panel.locator(".design-plots")).to_be_focused()
    suggestions = panel.locator('.design-suggestion button[aria-label^="Añadir "]')
    suggestions.first.click()
    expect(rows).to_have_count(1)
    expect(panel.locator("[data-grams]")).to_have_count(0)
    suggestions.first.click()
    expect(rows).to_have_count(2)
    expect(earth).to_have_value("0")
    score = Decimal(earth.get_attribute("data-score"))
    assert score > 0
    expect(advice).to_contain_text(f"Terroso en la mezcla: {score}/5")
    expect(earth).to_have_attribute(
        "aria-valuetext", f"Objetivo 0 de 5. Mezcla por peso {score} de 5."
    )
    expect(radar).to_contain_text(f"Terroso: objetivo 0, mezcla por peso {score}")
    expect(smoke).to_have_value("5")
    ids = rows.evaluate_all("rs => rs.map(r => r.dataset.ingredientId)")
    weights = panel.locator("td[data-grams]")

    def grams():
        return [Decimal(g) for g in weights.evaluate_all("cells => cells.map(c => c.dataset.grams)")]

    assert sum(grams()) == 100
    for area in (panel, goals, panel.locator(".design-output")):
        assert area.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), area
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    if os.environ.get("LAB_SCREENSHOTS"):
        size = page.viewport_size
        page.set_viewport_size({"width": size["width"], "height": int(panel.bounding_box()["height"]) + 240})
        panel.evaluate("el => el.scrollIntoView({block:'center', behavior:'instant'})")
        panel.screenshot(path=f"{os.environ['LAB_SCREENSHOTS']}/ahumado-{size['width']}.png")
        page.set_viewport_size(size)
    smoke.press("Home")
    assert rows.evaluate_all("rs => rs.map(r => r.dataset.ingredientId)") == ids
    expect(earth).to_have_value("0")
    assert sum(grams()) == 100
    button(panel, "Deshacer").click()
    expect(smoke).to_have_value("5")
    if switch.is_visible():
        button(switch, "Sabores").click()
    slider(goals, "Salado").press("End")
    if switch.is_visible():
        button(switch, "Picor y aromas").click()
    slider(goals, "Picante").press("End")
    # Do not offer a large dose of lemon peel to balance salt and heat.
    salt_card = panel.locator('.design-suggestion[data-ingredient-id="sal_kosher"]')
    expect(salt_card).to_be_visible()
    expect(salt_card).to_contain_text("Para reforzar la nota salada")
    expect(salt_card.locator('.impact-projection[data-rasgo="salado"]')).to_be_visible()
    expect(panel.locator('.design-suggestion[data-ingredient-id="cascara_limon"]')).to_have_count(0)
    expect(rows).to_have_count(2)
    expect(smoke).to_have_value("5")
    expect(earth).to_have_value("0")
    panel.locator(".mix-preferences summary").click()
    panel.get_by_label("Mi báscula").select_option("0.1")
    panel.get_by_label("Buscar ingrediente para excluir").fill("levadura")
    panel.get_by_role("button", name="Excluir Levadura").click()
    panel.locator(".design-search summary").click()
    panel.get_by_label("Buscar ingrediente", exact=True).fill("levadura")
    expect(panel.get_by_role("button", name="Agregar Levadura")).to_be_disabled()
    assert sum(grams()) == 100
    page.reload()
    expect(panel).to_be_visible()
    expect(rows).to_have_count(2)
    expect(panel.get_by_label("Mi báscula")).to_have_value("0.1")
    saved_earth = panel.locator('[data-axis="terroso"] input[type=range]')
    expect(saved_earth).to_have_value("0")
    saved_score = saved_earth.get_attribute("data-score")
    assert Decimal(saved_score) > 0
    expect(saved_earth).to_have_attribute(
        "aria-valuetext", f"Objetivo 0 de 5. Mezcla por peso {saved_score} de 5."
    )
    expect(panel.locator('[data-axis="ahumado"] input')).to_have_value("5")
    expect(panel.locator('[data-axis="salado"] input')).to_have_value("5")
    expect(panel.locator('[data-axis="picante"] input')).to_have_value("5")
    expect(panel.locator(".mix-banned")).to_contain_text("levadura nutricional")
    assert not errors, errors


def check_conflicting_goals(context, touch):
    """Four 5s plus six explicit zeros: never present a compromise as success."""
    page = context.new_page()
    page.set_default_timeout(6500)
    page.goto(BASE_URL + "/#laboratorio")
    editor = page.locator(".lab-designer")
    editor.get_by_label("¿Qué vas a cocinar?").select_option(label="Res")
    editor.get_by_label("Tipo de fuego", exact=True).select_option("directo")
    for group, names in (("Sabores", TASTES), ("Picor y aromas", AROMAS)):
        switch = button(editor, group)
        if switch.is_visible():
            switch.click()
        for name in names[:2]:
            slider(editor, name).press("End")
        for name in names[2:]:
            button(editor, "Mínimo " + name).click()
    button(editor, "Usar esta propuesta").click()
    expect(editor.locator(".design-reached")).to_have_count(0)
    expect(editor.locator(".design-recipe [data-ingredient-id=azucar_morena]")).to_have_count(0)
    weights = editor.locator(".design-recipe td[data-grams]")
    assert sum(Decimal(g) for g in weights.evaluate_all("cells => cells.map(c => c.dataset.grams)")) == 100
    expect(editor.locator(".mix-row input")).to_have_count(10)
    for bank in editor.locator(".goal-bank").all():
        controls = bank.locator(".mix-row input")
        assert controls.evaluate_all("rows => rows.map(r => r.valueAsNumber)") == [5, 5, 0, 0, 0]
        assert controls.evaluate_all("rows => rows.every(r => +r.dataset.score >= 0 && +r.dataset.score <= 5)")
    earth = editor.locator('[data-axis="terroso"] input')
    assert Decimal(earth.get_attribute("data-score")) > 0
    # The culinary review may also warn about sweetness on direct heat.
    advice = editor.locator(".design-suggestions > .design-warning").filter(has_text="ahumar durante la cocción")
    expect(advice).to_be_visible()
    expect(advice).to_contain_text("Terroso en la mezcla: " + earth.get_attribute("data-score"))
    gaps = editor.locator(".design-next")
    expect(gaps).to_contain_text("lote actual")
    expect(gaps).not_to_contain_text("máximos individuales")
    gaps.locator("summary").click()
    expect(gaps).to_contain_text("Terroso " + earth.get_attribute("data-score") + " (meta 0)")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    button(editor, "Quitar objetivo Terroso").click()
    expect(earth).to_have_attribute("aria-valuetext", re.compile("^Sin preferencia"))
    expect(slider(editor, "Ahumado")).to_have_value("5")
    page.close()


def check_small_changes(context, touch):
    """Near the goal, skip the extra spice but retain the exact batch."""
    page = context.new_page()
    page.goto(BASE_URL + "/#laboratorio")
    editor = page.locator(".lab-designer")
    editor.get_by_role("combobox", name="Receta de partida", exact=True).select_option("105")
    expect(page.locator("#design-start")).to_be_focused()
    bar = slider(editor, "Amargo")
    # Garlic, porcini and toasted onion are background notes here. The
    # salt/sweetness mask puts the dry base at 0.53.
    expect(bar).to_have_attribute("data-score", "0.53")
    bar.press("Home")
    for _ in range(5):
        bar.press("ArrowRight")
    expect(bar).to_have_value("0.5")
    assert abs(Decimal(bar.get_attribute("data-score")) - Decimal("0.5")) <= Decimal("0.1")
    expect(editor.locator(".design-reached")).to_contain_text("Tu mezcla ya está en la meta")
    expect(editor.locator(".design-suggestions")).not_to_contain_text("cambiar las restricciones")
    expect(editor.locator(".design-suggestion,.design-go-suggestions")).to_have_count(0)
    weights = editor.locator("td[data-grams]")
    assert sum(Decimal(g) for g in weights.evaluate_all("cells => cells.map(c => c.dataset.grams)")) == 100
    bar.press("End")
    expect(editor.locator(".design-suggestion").first).to_be_visible()
    for card in editor.locator(".design-suggestion").all():
        title = card.locator("strong").filter(has_text=re.compile(r" · \d+(?:\.\d+)? g$"))
        assert Decimal(title.inner_text().split(" · ")[-1].removesuffix(" g")) >= 3


def check_base_protection(context, touch):
    page = context.new_page()
    page.goto(BASE_URL + "/#laboratorio")
    editor = page.locator(".lab-designer")
    editor.get_by_role("combobox", name="Receta de partida", exact=True).select_option("116")
    expect(page.locator("#design-start")).to_be_focused()
    protect = editor.get_by_role("checkbox", name="Conservar la sazón base")
    expect(protect).to_be_checked()
    group = button(editor, "Picor y aromas")
    if group.is_visible():
        group.click()
    citrus = slider(editor, "Cítrico")
    # Lemon peel and coriander now make this base intensely citrusy. At 3/5
    # the protected recipe cannot dilute them enough, but the free base can.
    expect(citrus).to_have_attribute("data-score", "5")
    citrus.press("Home")
    for _ in range(30):
        citrus.press("ArrowRight")
    expect(citrus).to_have_value("3")
    rows = editor.locator(".design-recipe td[data-grams]")
    protected = rows.all_text_contents()
    assert float(citrus.get_attribute("data-score")) > 3.1
    protect.uncheck()
    expect(citrus).to_have_value("3")
    assert abs(float(citrus.get_attribute("data-score")) - 3) < .1
    expect(editor.locator(".design-reached")).to_be_visible()
    assert sum(Decimal(g.removesuffix(" g")) for g in rows.all_text_contents()) == 100
    button(editor, "Deshacer").click()
    expect(protect).to_be_checked()
    expect(rows).to_have_text(protected)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.close()


def check_simplification(context, touch):
    """An optional removal previews the new formula and is reversible."""
    page = context.new_page()
    page.goto(BASE_URL + "/#laboratorio")
    editor = page.locator(".lab-designer")
    editor.get_by_role("combobox", name="Receta de partida", exact=True).select_option("108")
    button(editor, "Mínimo Dulce").click()
    weights = editor.locator(".design-recipe td[data-grams]")
    before = weights.all_text_contents()
    sugar = editor.locator('.design-recipe [data-ingredient-id="azucar_morena"]')
    expect(sugar).to_contain_text("3 g")
    proposal = editor.locator(".design-simplify")
    proposal.locator(":scope > summary").click()
    expect(proposal).to_contain_text("3 → 0 g")
    expected = proposal.locator('[data-rasgo="dulce"]').get_attribute("data-after")
    assert weights.all_text_contents() == before
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    button(proposal, "Aplicar sin azúcar morena").click()
    expect(sugar).to_have_count(0)
    expect(slider(editor, "Dulce")).to_have_attribute("data-score", expected)
    expect(slider(editor, "Dulce")).to_have_value("0")
    assert sum(Decimal(g) for g in weights.evaluate_all("cells => cells.map(c => c.dataset.grams)")) == 100
    button(editor, "Deshacer").click()
    expect(weights).to_have_text(before)
    if touch:
        editor.get_by_role("combobox", name="Receta de partida", exact=True).select_option("109")
        button(page.get_by_role("dialog", name="¿Cambiar de mezcla?"), "Conservar y continuar").click()
        button(editor, "Picor y aromas").click()
        for axis, target in (("Cítrico", 3), ("Picante", 1)):
            bar = slider(editor, axis)
            bar.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            box = bar.bounding_box()
            page.touchscreen.tap(box["x"] + 10 + (box["width"] - 20) * target / 5, box["y"] + box["height"] / 2)
            expect(bar).to_have_attribute("aria-valuetext", re.compile(f"^Objetivo {target} de 5"))
    page.close()


def check_readings(context, touch):
    """Compare ingredient tiers to dry intensity and reach two independent 5s."""
    page = context.new_page()
    page.set_default_timeout(6500)
    page.goto(BASE_URL + "/#laboratorio")
    editor = page.locator(".lab-designer")
    editor.get_by_role("combobox", name="Receta de partida", exact=True).select_option("108")
    expect(page.locator("#design-start")).to_be_focused()
    panel = editor.locator(".lab-goals")
    expect(panel.locator(".goal-reach")).to_have_count(10)
    svg = panel.locator('svg[data-group="Sabores"]')
    expect(svg).to_have_attribute("data-view", "contributions")
    expect(svg.locator(".live-ring")).to_have_count(2)
    expect(svg.locator("desc")).to_contain_text("Aporte destacado")
    # Both ingredients reach the rim in this mode; by weight only sugar
    # saturates initially (32 g salt / 50 g anchor gives 3.64).
    expect(slider(editor, "Salado")).to_have_attribute("data-score", "3.64")
    expect(slider(editor, "Dulce")).to_have_attribute("data-score", "5")
    # Match the actual drawn points to the outer ring, not just metadata.
    page.wait_for_function("""() => {
        const s = document.querySelector('.lab-goals svg[data-group="Sabores"]');
        const rim = s.querySelectorAll('.live-ring')[1].points;
        const shape = s.querySelector('polygon[data-proposal]')?.points;
        return shape && [0, 1].every(i => Math.hypot(shape[i].x-rim[i].x, shape[i].y-rim[i].y) < .1);
    }""")
    button(editor, "Por peso").click()
    expect(svg).to_have_attribute("data-view", "weight")
    page.wait_for_function("""() => {
        const s = document.querySelector('.lab-goals svg[data-group="Sabores"]');
        const rim = s.querySelectorAll('.live-ring')[4].points;
        const shape = s.querySelector('polygon[data-proposal]').points;
        const center = s.querySelector('circle.live-handle').cy.baseVal.value;
        return Math.abs(shape[0].y - (center + (rim[0].y - center) * 3.64 / 5)) < .1 &&
          Math.hypot(shape[1].x-rim[1].x, shape[1].y-rim[1].y) < .1;
    }""")
    button(editor, "Por ingrediente").click()
    for name in ("Salado", "Dulce"):
        control = slider(editor, name)
        # A free thumb may already be at the end; the browser will not
        # dispatch a change for End in that case. Explicitly pin its value.
        if control.input_value() == "5":
            button(editor, "Fijar objetivo " + name).click()
        else:
            control.press("End")
    expect(svg).to_have_attribute("data-view", "weight")
    expect(svg.locator(".live-goal")).to_have_count(2)
    for name in ("Salado", "Dulce"):
        bar = slider(editor, name)
        expect(bar).to_have_value("5")
        expect(bar).to_have_attribute("data-score", "5")
    expect(editor.locator(".design-reached")).to_be_visible()
    amounts = editor.locator("td[data-grams]").all_inner_texts()
    assert sum(Decimal(x.removesuffix(" g")) for x in amounts) == 100
    for title, view in (("Por ingrediente", "contributions"), ("Por peso", "weight")):
        button(editor, title).click()
        expect(svg).to_have_attribute("data-view", view)
        expect(svg.locator(".live-ring")).to_have_count(2 if view == "contributions" else 5)
        expect(svg.locator(".live-goal")).to_have_count(0 if view == "contributions" else 2)
        expect(editor.locator("td[data-grams]")).to_have_text(amounts)
        assert panel.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        page.wait_for_function("""() => {
            const s = document.querySelector('.lab-goals svg[data-group="Sabores"]');
            const tip = s.querySelector('.live-goal[data-target="salado"]');
            const spoke = s.querySelector('[data-spoke="salado"]');
            const top = spoke.y2.baseVal.value, center = +s.querySelector('circle.live-handle').getAttribute('cy');
            const score = +document.querySelector('.mix-row[data-axis="salado"] input').dataset.score;
            const expected = s.dataset.view === 'weight' ? center + (top - center) * score / 5 : top;
            return (s.dataset.view === 'weight' ? Math.abs(tip.cy.baseVal.value - top) < .1 : tip === null) &&
              Math.abs(s.querySelector('polygon[data-proposal]').points[0].y - expected) < .1;
        }""")
        if os.environ.get("LAB_SCREENSHOTS"):
            width = page.viewport_size["width"]
            page.set_viewport_size({"width": width, "height": 1600})
            panel.evaluate("el => el.scrollIntoView({block: 'center', behavior: 'instant'})")
            panel.screenshot(path=f"{os.environ['LAB_SCREENSHOTS']}/{view}-{width}.png")
    page.close()


def check_radar(context, touch):
    page = context.new_page()
    page.goto(BASE_URL + "/#laboratorio")
    panel = page.get_by_role("region", name="Diseñador de sazonadores")
    expect(panel).to_be_visible()
    spoke = panel.locator('[data-spoke="salado"]')
    spoke.evaluate("el => el.scrollIntoView({block:'center',behavior:'instant'})")
    # SVG line bounding boxes include the enlarged transparent hit area.
    # Transform the real hub and endpoint to viewport coordinates.
    x, start, y = spoke.evaluate("""spoke => {
        const hub = spoke.ownerSVGElement.querySelector("circle.live-handle");
        const m = spoke.getScreenCTM();
        const c = new DOMPoint(hub.cx.baseVal.value, hub.cy.baseVal.value).matrixTransform(m);
        const top = new DOMPoint(spoke.x2.baseVal.value, spoke.y2.baseVal.value).matrixTransform(m);
        return [c.x, c.y, top.y];
    }""")
    if touch:
        session = page.context.new_cdp_session(page)
        for action, point in (("touchStart", start), ("touchMove", (start + y) / 2), ("touchMove", y + 2), ("touchEnd", None)):
            session.send("Input.dispatchTouchEvent", {
                "type": action, "touchPoints": [] if point is None else [{"x": x, "y": point, "id": 1}],
            })
        session.detach()
    else:
        page.mouse.move(x, start)
        page.mouse.down()
        page.mouse.move(x, y + 2, steps=6)
        page.mouse.up()
    salt = slider(panel, "Salado")
    assert float(salt.input_value()) >= 4.5
    expect(panel.locator(".design-recipe")).to_have_count(0)
    preview = panel.locator(".design-starter")
    expect(preview).to_be_visible()
    proposed = preview.locator("strong").all_text_contents()
    button(preview, "Usar esta propuesta").click()
    expect(panel.locator(".design-recipe td[data-grams]")).to_have_text(proposed)
    assert sum(Decimal(x.removesuffix(" g")) for x in proposed) == 100
    button(panel, "Quitar objetivo Salado").click()
    expect(salt).to_have_attribute("aria-valuetext", re.compile(r"^Sin preferencia"))
    button(panel, "Mínimo Salado").click()
    expect(salt).to_have_attribute("aria-valuetext", re.compile(r"^Objetivo 0 de 5"))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**browser_launch_options())
        for width, height, touch in ((1280, 800, False), (320, 640, True)):
            for scenario in (check_radar, check_readings, check_small_changes, check_base_protection,
                             check_simplification, check_conflicting_goals, run):
                context = browser.new_context(
                    viewport={"width": width, "height": height}, is_mobile=touch, has_touch=touch,
                    reduced_motion="reduce" if touch else "no-preference",
                )
                try:
                    scenario(context, touch)
                finally:
                    context.close()
            mode = "touch + reduced motion" if touch else "mouse"
            print(f"PASS {width}: {mode}, radar gestures, whole proposal, meaningful changes, independent goals, smoke, weight, opt-in, veto, undo and recovery", flush=True)
        browser.close()
