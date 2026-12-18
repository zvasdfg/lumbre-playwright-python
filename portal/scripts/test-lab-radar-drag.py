"""A first drag must stay under the pointer when the starter is unavailable."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options


BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")


def check(page, food, axis, target, touch):
    page.goto(BASE_URL + "/#laboratorio")
    lab = page.locator(".lab-designer")
    expect(lab.locator(".design-preset select")).to_have_value("")
    lab.get_by_label("¿Qué vas a cocinar?").select_option(label=food)
    settings = lab.locator(".mix-preferences summary")
    settings.click()
    lab.get_by_role("checkbox", name="Sin picante", exact=True).check()
    settings.click()
    aromas = lab.get_by_role("button", name="Picor y aromas", exact=True)
    if aromas.is_visible():
        aromas.click()
    radar = lab.locator('svg[data-group="Picor y aromas"]')
    slider = lab.locator(f'.mix-row[data-axis="{axis}"] input')
    expect(lab.get_by_role("slider", name="Picante", exact=True)).to_be_disabled()
    page.evaluate("document.fonts.ready")
    radar.evaluate("s => s.scrollIntoView({block: 'center', behavior: 'instant'})")
    start = radar.bounding_box()
    x, y, dx, dy = radar.locator(f'[data-spoke="{axis}"]').evaluate("""(line, goal) => {
        const hub = line.ownerSVGElement.querySelector("circle.live-handle");
        const m = line.getScreenCTM();
        const a = new DOMPoint(hub.cx.baseVal.value, hub.cy.baseVal.value).matrixTransform(m);
        const b = new DOMPoint(line.x2.baseVal.value, line.y2.baseVal.value).matrixTransform(m);
        return [a.x, a.y, (b.x - a.x) * goal / 5, (b.y - a.y) * goal / 5];
    }""", target)
    session = page.context.new_cdp_session(page) if touch else None
    try:
        if touch:
            session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        else:
            page.mouse.move(x, y)
            page.mouse.down()
        for step in range(1, 9):
            px, py = x + dx * step / 8, y + dy * step / 8
            if touch:
                session.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": px, "y": py}]})
            else:
                page.mouse.move(px, py)
            box = radar.bounding_box()
            assert all(abs(box[k] - start[k]) < 1 for k in start), (start, box)
    finally:
        if touch:
            session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            session.detach()
        else:
            page.mouse.up()
    expect(slider).to_have_value(str(target))
    slider.press("ArrowRight")
    expect(slider).to_have_value(f"{target + 0.1:g}")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine, width, height, food, axis, target, touch in (
            ("webkit", 390, 844, "Cerdo", "citrico", 2, False),
            ("webkit", 768, 1024, "Res", "terroso", 1, False),
            ("webkit", 768, 1024, "Mariscos", "herbal", 2, False),
            ("firefox", 320, 640, "Res", "terroso", 1, False),
            ("firefox", 320, 640, "Res", "terroso", 1.1, False),
            ("webkit", 393, 873, "Mariscos", "citrico", 2.3, False),
            ("chromium", 1280, 720, "Pollo", "ahumado", 3, False),
            ("chromium", 390, 844, "Cerdo", "citrico", 2, True),
        ):
            browser = getattr(playwright, engine).launch(**browser_launch_options())
            try:
                page = browser.new_page(viewport={"width": width, "height": height}, has_touch=touch,
                                        reduced_motion="reduce")
                check(page, food, axis, target, touch)
                print(f"PASS {engine} {width}px: {axis} {target}, touch={touch}, keyboard")
            finally:
                browser.close()
