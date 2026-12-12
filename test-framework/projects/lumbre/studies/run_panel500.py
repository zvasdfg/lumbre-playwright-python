"""500 synthetic first visits, with network restricted to one local portal origin."""

import argparse
import asyncio
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
from time import perf_counter
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.async_api import async_playwright, expect

from .panel500_people import build_people
from .run_first_visit_study import LABELS, Visit, compact


class PanelVisit(Visit):
    async def step(self, label, awaitable):
        before, start, i = urlsplit(self.page.url).fragment, perf_counter(), len(self.steps)
        try:
            return await super().step(label, awaitable)
        finally:
            if i < len(self.steps):
                self.steps[i].update(desde=before or "portada", hasta=urlsplit(self.page.url).fragment or "portada",
                                     ms_guion=round((perf_counter() - start) * 1000))

    async def go(self, section):
        page = self.page
        if urlsplit(page.url).fragment == section or (not self.profile["keyboard"] and self.profile["width"] > 850):
            return await super().go(section)
        dock = page.get_by_role("navigation", name="Herramientas de Lumbre", exact=True)
        pointed_shortcut = (not self.profile["keyboard"] and section in {"recetas", "carne", "planificador", "laboratorio"}
                            and urlsplit(page.url).fragment in {"", "tienda"} and self.profile["variant"] % 2 == 0
                            and await dock.is_visible())
        if pointed_shortcut:
            navigation = dock
            source = "Herramientas de portada"
        elif self.profile["width"] <= 850:
            menu = page.locator(".mobile-nav")
            if await menu.get_attribute("open") is None:
                summary = menu.locator("summary")
                await self.step("Abrir menú móvil", summary.press("Enter") if self.profile["keyboard"] else summary.click())
            navigation = menu
            source = "menú móvil"
        else:
            navigation = page.get_by_role("navigation", name="Navegación principal", exact=True)
            source = "navegación principal"
        link = navigation.get_by_role("link", name=LABELS[section], exact=True)
        await self.step(f"Ir a {LABELS[section]} desde {source}", link.press("Enter") if self.profile["keyboard"] else link.click())
        try:
            await page.wait_for_url(f"**/#{section}", timeout=3600)
        except Exception:
            if source != "menú móvil" or self.profile["keyboard"]:
                raise
            self.friction("menu-movil-perdio-destino", f"Se abrió el menú móvil y el clic en {LABELS[section]} no cambió la dirección al destino esperado.")
            await self.step("Recuperar con la dirección directa de la sección", page.goto(page.url.split("#")[0] + f"#{section}", wait_until="domcontentloaded"))
        await expect(page.locator(f"main > section#{section}")).to_be_visible()


async def one(browser, profile, tasks, base, output, captures):
    origin = urlsplit(base)
    entry = base + "/" + (f"#{profile['anchor']}" if profile["anchor"] else "")
    context = await browser.new_context(viewport={"width": profile["width"], "height": profile["height"]},
                                        locale="es-MX", has_touch=profile["mobile"], service_workers="block",
                                        accept_downloads=False,
                                        reduced_motion="reduce" if profile["keyboard"] or profile["variant"] % 7 == 0 else "no-preference")
    external, errors, misses = set(), [], []

    async def guard(route):
        request = urlsplit(route.request.url)
        if request.scheme in {"blob", "data"} or (request.scheme, request.netloc) == (origin.scheme, origin.netloc):
            await route.continue_()
        else:
            external.add(request.netloc)
            await route.abort()

    await context.route("**/*", guard)
    page = await context.new_page()
    page.set_default_timeout(6500)
    page.set_default_navigation_timeout(11000)
    page.on("pageerror", lambda exc: errors.append(compact(exc)))
    page.on("response", lambda response: misses.append(urlsplit(response.url).path)
            if response.status >= 400 and urlsplit(response.url).netloc == origin.netloc else None)
    v = PanelVisit(page, profile)
    exception = None
    geometry = None
    evidence_image = None
    start = perf_counter()
    try:
        await v.step("Entrar con una sesión nueva", page.goto(entry, wait_until="domcontentloaded"))
        await expect(page.locator('[data-app-ready="true"]')).to_be_visible()
        await tasks[profile["task"]](v)
        geometry = await page.evaluate("""() => ({viewport: innerWidth, document: document.documentElement.scrollWidth,
            section: location.hash.slice(1) || 'tienda', scroll: Math.round(scrollY)})""")
        if errors:
            v.friction("error-javascript", "; ".join(errors))
        if misses:
            v.friction("recurso-local-con-error", "; ".join(misses[:5]))
    except Exception as exc:
        # Selector and runner failures are recorded separately from product findings.
        exception = compact(f"{type(exc).__name__}: {exc}", 4500)
    finally:
        if v.frictions and not exception:
            code = "".join(c for c in v.frictions[0]["id"] if c.isascii() and (c.isalnum() or c == "-")) or "hallazgo"
            if code not in captures and len(captures) < 20:
                captures.add(code)
                try:
                    evidence_image = f"evidencia/{profile['id']}-{code}.png"
                    await page.screenshot(path=output / evidence_image, animations="disabled", timeout=4000)
                except Exception:
                    evidence_image = None
        await context.close()
    return {**profile, "acciones": v.steps, "evidencia": v.observations, "fricciones": v.frictions, "error_guion": exception,
            "errores_js": errors, "recursos_fallidos": misses, "red_externa_bloqueada": sorted(external),
            "geometria": geometry, "captura_final": evidence_image, "segundos_guion": round(perf_counter() - start, 2)}


def summarize(rows):
    complete = [r for r in rows if not r["error_guion"]]
    return {"solicitados": len(rows), "completos": len(complete), "interrumpidos": len(rows) - len(complete),
            "acciones_confirmadas": sum(a["estado"] == "ejecutada" for r in rows for a in r["acciones"]),
            "perfiles_con_friccion": sum(bool(r["fricciones"]) for r in complete),
            "grupos": Counter(r["group"] for r in complete), "tareas": Counter(r["task"] for r in complete),
            "experiencia": Counter(r["experience"] for r in complete), "comportamiento": Counter(r["persona_mode"] for r in complete),
            "motores": Counter(r["browser"] for r in complete), "móvil": sum(r["mobile"] for r in complete),
            "teclado_navegación": sum(r["keyboard"] for r in complete),
            "fricciones": Counter(f["id"] for r in complete for f in r["fricciones"]),
            "visitas_error_js": sum(bool(r["errores_js"]) for r in complete),
            "visitas_error_recurso": sum(bool(r["recursos_fallidos"]) for r in complete),
            "visitas_red_bloqueada": sum(bool(r["red_externa_bloqueada"]) for r in rows)}


async def run(args):
    from . import panel500_commerce, panel500_cook, panel500_lab

    base = args.base.rstrip("/")
    url = urlsplit(base)
    if url.scheme != "http" or url.hostname not in {"127.0.0.1", "localhost", "::1"} or url.path or url.query or url.fragment:
        raise ValueError("Este panel sólo usa una raíz HTTP de loopback.")
    groups = [("Cocinar y planear", 200, panel500_cook), ("Tienda y navegar", 150, panel500_commerce),
              ("Mezclar y consultar", 150, panel500_lab)]
    tasks = {key: fn for _, _, module in groups for key, fn in module.TASKS.items()}
    people = build_people(groups)
    if args.only:
        match = set(args.only.split(","))
        people = [person for person in people if person["id"] in match or person["task"] in match]
    if args.sample:
        covered = set()
        people = [person for person in people if person["task"] not in covered and not covered.add(person["task"])]
    assert people
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=False)
    (output / "evidencia").mkdir()
    semaphore = asyncio.Semaphore(args.workers)
    captures = set()
    async with async_playwright() as p:
        names = {profile["browser"] for profile in people}
        browsers = {name: await getattr(p, name).launch() for name in names}

        async def handle(profile):
            async with semaphore:
                row = await one(browsers[profile["browser"]], profile, tasks, base, output, captures)
                if row["error_guion"]:
                    print(f"{row['id']} {row['task']}: {row['error_guion'][:560]}", flush=True)
                return row

        rows = []
        with (output / "avance.jsonl").open("w", encoding="utf-8") as journal:
            for pending in asyncio.as_completed([handle(profile) for profile in people]):
                row = await pending
                rows.append(row)
                journal.write(json.dumps(row, ensure_ascii=False) + "\n")
                if len(rows) % 25 == 0 or len(rows) == len(people):
                    journal.flush()
                    print(f"{len(rows)}/{len(people)} procesados", flush=True)
        for browser in browsers.values():
            await browser.close()
    rows.sort(key=lambda r: r["id"])
    summary = summarize(rows)
    data = {"fecha": datetime.now(ZoneInfo("America/Mexico_City")).isoformat(), "origen": base,
            "revision": "r001", "resumen": summary, "visitas": rows}
    (output / "visitas.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3001")
    parser.add_argument("--workers", type=int, default=7)
    parser.add_argument("--output", required=True)
    parser.add_argument("--only", help="IDs o claves de tarea separados por coma")
    parser.add_argument("--sample", action="store_true", help="Un caso por tarea")
    asyncio.run(run(parser.parse_args()))


if __name__ == "__main__":
    main()
