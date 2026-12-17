"""Regression V083: a long applied mix must start below both rows of sticky actions."""
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options


BASE = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")


def button(scope, text):
    return scope.get_by_role("button", name=text, exact=True)


def check_position(sheet):
    mix = sheet.locator(".recipe-lab-mix")
    expect(mix).to_be_focused()
    confirmation = mix.get_by_role("status")
    expect(confirmation).to_contain_text("Mezcla aplicada · Pollo entero")
    # Wait for layout without auto-scrolling the element under test.
    bounds = confirmation.evaluate("""async e => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const dialog = e.closest("dialog");
        const box = e.getBoundingClientRect();
        return {top: box.top, bottom: box.bottom,
            bar: dialog.querySelector(".product-sheet-toolbar").getBoundingClientRect().bottom,
            limit: Math.min(dialog.getBoundingClientRect().bottom, innerHeight),
            overflow: dialog.scrollWidth - dialog.clientWidth};
    }""")
    assert bounds["top"] >= bounds["bar"] and bounds["bottom"] <= bounds["limit"], bounds
    assert bounds["overflow"] <= 1, bounds
    return round(bounds["top"] - bounds["bar"], 1)


def check(page, engine, width):
    page.set_default_timeout(8000)
    page.goto(BASE + "/#laboratorio")
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="Receta de partida", exact=True).select_option("111")
    expect(page.locator("#design-start")).to_be_focused()
    page.get_by_label("Nombre de tu mezcla", exact=True).fill("Prueba Celeste Amaya")
    summary = lab.locator(".mix-preferences summary")
    summary.click()
    lab.get_by_label("Buscar ingrediente para excluir").fill("levadura")
    lab.get_by_role("button", name=re.compile("^Excluir levadura", re.I)).click()
    summary.click()
    button(lab, "Calcular dosis").click()
    kitchen = page.locator(".lab-kitchen")
    expect(kitchen.locator("input[name=target]")).to_be_visible()
    page.keyboard.press("Escape")
    expect(kitchen).to_be_hidden()
    button(lab, "Picor y aromas").click()
    lab.get_by_role("slider", name="Cítrico", exact=True).press("End")
    lab.get_by_role("button", name=re.compile("^Aplicar cambio: semilla cilantro", re.I)).click()
    expect(lab.locator(".design-recipe")).to_contain_text("semilla cilantro")
    button(lab, "Usar en mi receta").click()
    sheet = page.locator("dialog.product-sheet[open]")
    first_gap = check_position(sheet)
    if folder := os.environ.get("LAB_SCREENSHOTS"):
        page.screenshot(path=Path(folder) / f"aplicada-{engine}-{width}.png")
    button(sheet, "Ver mezcla y dosis").click()
    second_gap = check_position(sheet)
    button(sheet, "Volver al Laboratorio").click()
    expect(button(lab, "Usar en mi receta")).to_be_focused()
    print(f"PASS {engine} {width}: confirmation below toolbar by {first_gap}/{second_gap} px", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine in ("webkit", "chromium", "firefox"):
            browser = getattr(pw, engine).launch(**browser_launch_options())
            try:
                for width in (320, 390):
                    context = browser.new_context(
                        viewport={"width": width, "height": 640 if width == 320 else 844},
                        has_touch=engine != "firefox", reduced_motion="reduce", locale="es-MX",
                    )
                    try:
                        check(context.new_page(), engine, width)
                    finally:
                        context.close()
            finally:
                browser.close()
