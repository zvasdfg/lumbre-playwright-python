"""Motion must not replace controls, steal focus or change a recipe or a blend."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_test_options import browser_launch_options

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:3001").rstrip("/")

# Observe real animations, not timing-sensitive snapshots of a single frame.
OBSERVE = """
window.motionChecks = {titles: [], panels: [], blur: [], fades: []};
const watch = new MutationObserver(() => {
  const tag = document.documentElement.dataset.lumbrePanel;
  if (tag) window.motionChecks.panels.push(tag);
});
watch.observe(document, {attributes:true, subtree:true, attributeFilter:['data-lumbre-panel']});
document.addEventListener('animationstart', e => {
  if(e.animationName === 'lumbre-focus') window.motionChecks.blur.push(e.animationName);
  if(e.pseudoElement?.includes('lumbre-panel')) window.motionChecks.fades.push(e.pseudoElement);
});
const animate = Element.prototype.animate;
Element.prototype.animate = function(frames, options) {
  const animation = animate.call(this, frames, options);
  if (this.matches('#product-sheet-title, #recipe-sheet-title')) {
    window.motionChecks.titles.push(this.id);
  }
  return animation;
};
"""


def verify(browser, width, reduced):
    page = browser.new_page(viewport={"width": width, "height": 844}, has_touch=width < 600,
                            reduced_motion="reduce" if reduced else "no-preference")
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(OBSERVE)
    page.goto(BASE + "/")
    product = page.locator(".product-card-open").first
    expect(product).to_be_visible()
    expect(page.locator(".product-store-link").first).to_be_in_viewport(ratio=0.99)
    if width > 1100:
        link = page.locator('.site-header > nav a[href="#recetas"]')
        link.hover()
        if not reduced:
            link.evaluate("e=>Promise.all(e.getAnimations().map(a=>a.finished))")
            assert float(link.evaluate("e=>getComputedStyle(e).scale")) > 1
        else:
            assert link.evaluate("el=>getComputedStyle(el).scale") in ("none", "1")
    product.focus()
    product.press("Enter")
    sheet = page.locator("dialog.product-sheet[open]")
    expect(sheet).to_be_visible()
    expect(sheet.locator("#product-sheet-title")).to_have_count(1)
    size = sheet.evaluate("e => [e.scrollWidth, e.clientWidth]")
    assert size[0] <= size[1] + 1, (width, reduced, size)
    page.keyboard.press("Escape")
    expect(product).to_be_focused()

    nav = ".store-tool-links" if width < 600 else ".site-header > nav"
    page.locator(nav + ' a[href="#recetas"]').click()
    group = page.locator("#recetas .filter-group")
    pork = group.get_by_role("button", name="Cerdo", exact=True)
    pork.click()
    expect(pork).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".recipe-card .recipe-meta span:first-child").first).to_have_text("Cerdo")
    expect(page.locator("html[data-lumbre-panel]")).to_have_count(0)
    # A fast second tap can arrive before the first snapshot was painted.
    group.evaluate("""group => {
        const tabs = [...group.querySelectorAll('button')];
        for (const name of ['Res', 'Cerdo']) tabs.find(b => b.textContent === name).click();
    }""")
    expect(page.locator("html[data-lumbre-panel]")).to_have_count(0)
    expect(pork).to_have_attribute("aria-pressed", "true")
    recipe = page.locator(".quick-recipe-card").first
    recipe.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    title = recipe.locator("h3").text_content()
    button = recipe.locator("button")
    button.focus()
    button.press("Enter")
    expect(sheet.locator("#recipe-sheet-title")).to_have_text(title)
    assert sheet.evaluate("e => e.scrollWidth <= e.clientWidth + 1")
    if not reduced:
        sheet.evaluate("e=>Promise.all(e.getAnimations({subtree:true}).map(a=>a.finished))")
        assert page.evaluate("motionChecks.blur.length > 0")
    page.keyboard.press("Escape")
    expect(button).to_be_focused()
    expect(pork).to_have_attribute("aria-pressed", "true")

    page.locator(nav + ' a[href="#laboratorio"]').click()
    lab = page.locator(".lab-designer")
    lab.get_by_role("combobox", name="Receta de partida", exact=True).select_option("106")
    weights = lab.locator(".design-recipe tbody tr")
    expect(weights.first).to_be_visible()
    before = weights.all_text_contents()
    for label in ("Por peso", "Por ingrediente"):
        toggle = lab.get_by_role("button", name=label, exact=True)
        toggle.click()
        expect(toggle).to_have_attribute("aria-pressed", "true")
        expect(page.locator("html[data-lumbre-panel]")).to_have_count(0)
    if width < 600:
        aromas = lab.get_by_role("button", name="Picor y aromas", exact=True)
        aromas.tap()
        # No snapshot is allowed to postpone the very first slider action.
        assert aromas.get_attribute("aria-pressed") == "true"
        assert page.locator("html[data-lumbre-panel]").count() == 0
        expect(lab.get_by_role("slider", name="Ahumado", exact=True)).to_be_visible()
        heat = lab.get_by_role("slider", name="Picante", exact=True)
        heat.scroll_into_view_if_needed()
        assert heat.evaluate("""el => {
            const r = el.getBoundingClientRect();
            return document.elementFromPoint(r.x+r.width/2, r.y+r.height/2) === el;
        }""")
    assert before == weights.all_text_contents()
    state = page.evaluate("motionChecks")
    if reduced:
        assert not any(state.values()), state
    else:
        assert state["titles"] == ["product-sheet-title", "recipe-sheet-title"], state
        if page.evaluate("!!document.startViewTransition"):
            assert set(state["panels"]) == {"recipes", "goals"}, state
            if browser.browser_type.name == "chromium":
                assert any("transition-new" in e for e in state["fades"]), state
    assert not errors, errors
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    print("PASS", browser.browser_type.name, width, reduced,
          {k: sorted(set(v)) for k, v in state.items()}, flush=True)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for name, width in [("chromium", 1366), ("chromium", 320), ("webkit", 390), ("firefox", 1280)]:
            browser = getattr(pw, name).launch(**browser_launch_options())
            try:
                for reduced in (False, True):
                    verify(browser, width, reduced)
            finally:
                browser.close()
