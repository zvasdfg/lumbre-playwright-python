"""P068: clicking the edge of a range thumb must select the requested tenth."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")


def point(bar, value):
    bar.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})")
    box = bar.bounding_box()
    return box["x"] + 10 + (box["width"] - 20) * value / 5, box["y"] + box["height"] / 2


def check(page, touch):
    page.goto(BASE_URL + "/#laboratorio")
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="Receta de partida", exact=True).select_option("106")
    expect(page.locator("#design-start")).to_be_focused()
    page.evaluate("document.fonts.ready")
    activate = page.touchscreen.tap if touch else page.mouse.click
    for group, label in (("Sabores", "Salado"), ("Picor y aromas", "Terroso")):
        switch = lab.get_by_role("button", name=group, exact=True)
        if switch.is_visible():
            switch.click()
        bar = lab.get_by_role("slider", name=label, exact=True)
        expect(bar).to_have_attribute("aria-valuetext", re.compile("^Sin preferencia"))
        activate(*point(bar, 2))
        expect(bar).to_have_attribute("aria-valuetext", re.compile("^Objetivo 2 de 5"))
        # Now click within an already active thumb, then use the keyboard.
        activate(*point(bar, 2.1))
        expect(bar).to_have_value("2.1")
        bar.press("ArrowLeft")
        expect(bar).to_have_value("2")
    if touch and page.context.browser.browser_type.name == "chromium":
        session = page.context.new_cdp_session(page)
        x, y = point(bar, 2)
        end, _ = point(bar, 4)
        try:
            session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
            for step in range(1, 11):
                session.send("Input.dispatchTouchEvent", {"type": "touchMove",
                             "touchPoints": [{"x": x + step * (end - x) / 10, "y": y}]})
        finally:
            session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            session.detach()
        expect(bar).to_have_value("4")
    elif not touch:
        page.mouse.move(*point(bar, 2))
        page.mouse.down()
        page.mouse.move(*point(bar, 4), steps=10)
        page.mouse.up()
        expect(bar).to_have_value("4")
    for target in (0, 5):
        activate(*point(bar, target))
        expect(bar).to_have_value(str(target))
    # R054: the last clickable position on Firefox landed one tenth short.
    bar.press("ArrowLeft")
    expect(bar).to_have_value("4.9")
    activate(*point(bar, 5))
    expect(bar).to_have_value("5")
    bar.press("Home")
    expect(bar).to_have_value("0")
    bar.press("End")
    expect(bar).to_have_value("5")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine, width, height, touch in (
            ("webkit", 1280, 720, False),
            ("chromium", 1280, 720, False),
            ("firefox", 1280, 720, False),
            ("webkit", 390, 844, True),
            ("chromium", 320, 640, True),
        ):
            browser = getattr(playwright, engine).launch(**browser_launch_options())
            try:
                page = browser.new_page(viewport={"width": width, "height": height},
                                        has_touch=touch, reduced_motion="reduce")
                check(page, touch)
                print(f"PASS {engine} {width}px: range precision, touch={touch}", flush=True)
            finally:
                browser.close()
