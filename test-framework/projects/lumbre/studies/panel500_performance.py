"""Cold, serial measurements against the same local build; not a field benchmark."""

import argparse
import asyncio
import json
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit

from playwright.async_api import TimeoutError, async_playwright, expect


DESTINATIONS = (
    ("Tienda", "", "#tienda .product-store-link"),
    ("Recetario", "#recetas", "#recetas [data-testid=recipe-card] button"),
    ("Blend Creator", "#laboratorio", "#laboratorio .ingredient-lab select"),
)


async def run(base, output):
    local = urlsplit(base)
    assert local.scheme == "http" and local.hostname in ("127.0.0.1", "localhost", "::1")
    measurements = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for delay_ms in (0, 120):
            for label, anchor, selector in DESTINATIONS:
                for repeat in range(5):
                    context = await browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True,
                                                        reduced_motion="reduce", service_workers="block")

                    async def guard(route):
                        url = urlsplit(route.request.url)
                        if (url.scheme, url.netloc) != (local.scheme, local.netloc):
                            await route.abort()
                            return
                        if delay_ms:
                            await asyncio.sleep(delay_ms / 1000)
                        await route.continue_()

                    await context.route("**/*", guard)  # routing disables HTTP cache
                    page = await context.new_page()
                    await page.add_init_script("""window.__panelLCP = null;
                        if (PerformanceObserver.supportedEntryTypes.includes('largest-contentful-paint')) {
                          new PerformanceObserver(list => {
                            const e = list.getEntries().at(-1);
                            if (e) window.__panelLCP = e.startTime;
                          }).observe({type:'largest-contentful-paint',buffered:true});
                        }""")
                    await page.goto(base.rstrip("/") + "/" + anchor, wait_until="domcontentloaded")
                    await expect(page.locator(selector).first).to_be_visible()
                    ready = await page.evaluate("performance.now()")
                    await page.wait_for_load_state("load")
                    # Let the initial viewport paint and its nearby lazy assets register.
                    try:
                        await page.wait_for_function("() => performance.getEntriesByName('first-contentful-paint').length > 0", timeout=1500)
                    except TimeoutError:
                        pass  # First-paint data is optional on headless browsers.
                    await asyncio.sleep(.25)
                    stats = await page.evaluate("""() => {
                        const e = performance.getEntriesByType('resource');
                        const paint = performance.getEntriesByName('first-contentful-paint')[0];
                        return {fcp: paint?.startTime || null, lcp: window.__panelLCP,
                          index: [...document.scripts].find(s => s.src.includes('/assets/index-'))?.src.split('/').at(-1),
                          resources: e.length,
                          script: e.filter(r=>new URL(r.name).pathname.endsWith('.js')).reduce((n,r)=>n+r.encodedBodySize,0),
                          assets: e.reduce((n,r)=>n+r.encodedBodySize,0)};
                    }""")
                    measurements.append({"ruta": label, "demora_ms": delay_ms, "repeticion": repeat + 1, "control_visible_ms": round(ready), **stats})
                    await context.close()
        await browser.close()
    summary = []
    for delay in (0, 120):
        for label, _, _ in DESTINATIONS:
            group = [r for r in measurements if r["ruta"] == label and r["demora_ms"] == delay]
            summary.append({"ruta": label, "demora_ms": delay, "n": len(group),
                            **{key: round(median(r[key] for r in group if r[key] is not None)) if any(r[key] is not None for r in group) else None
                               for key in ("control_visible_ms", "fcp", "resources", "script", "assets")},
                            "min_control": min(r["control_visible_ms"] for r in group),
                            "max_control": max(r["control_visible_ms"] for r in group)})
    output.write_text(json.dumps({"mediciones": measurements, "resumen": summary}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3001")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    asyncio.run(run(args.base, args.output))
