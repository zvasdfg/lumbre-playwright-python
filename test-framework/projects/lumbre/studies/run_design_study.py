"""Execute 100 independent UX/UI review scenarios against the local build of Lumbre."""

import argparse
import asyncio
from collections import Counter
from datetime import datetime
from importlib import import_module
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.async_api import async_playwright, expect

from .design_study_findings import prioritize
from .design_study_report import render
from .run_first_visit_study import Visit, compact


GROUPS = {
    "navigation": "Navegación y accesibilidad",
    "commerce": "Tienda, Recetario e impresión",
    "planning": "Carne y planificación del fuego",
    "lab": "Blend Creator y Almanaque",
}


class DesignVisit(Visit):
    def __init__(self, page, profile, output):
        super().__init__(page, profile)
        self.output, self.feedback, self.captures = output, [], []

    async def step(self, label, awaitable):
        before = urlsplit(self.page.url).fragment or "portada"
        idx = len(self.steps)
        try:
            return await super().step(label, awaitable)
        finally:
            if idx < len(self.steps):
                self.steps[idx].update(desde=before, hasta=urlsplit(self.page.url).fragment or "portada")

    def recommend(self, prefer, next_step):
        self.feedback.append({"perspectiva_ficticia": compact(prefer, 800), "propuesta": compact(next_step, 800)})

    async def capture(self, slug):
        assert re.fullmatch(r"[a-z0-9-]+", slug), slug
        relative = f"capturas/{self.profile['id']}-{slug}.png"
        await self.page.screenshot(path=self.output / relative, animations="disabled", timeout=5000)
        self.captures.append(relative)


def profiles(group_filter=None):
    result = []
    for position, group in enumerate(GROUPS):
        if group_filter and group_filter != group:
            continue
        cases = import_module(f".design_{group}", __package__).CASES
        assert len(cases) == 25, (group, len(cases))
        for i, case in enumerate(cases, start=1):
            width, height = case["viewport"]
            result.append({"entry": "home", "browser": "chromium", "years": 4, **case,
                           "id": f"D{25 * position+i:03}", "group": group, "group_name": GROUPS[group],
                           "width": width, "height": height})
    for field in ("name", "scenario", "id"):
        assert len({case[field] for case in result}) == len(result), field
    return result


async def run_case(browser, profile, base, output):
    origin = urlsplit(base)
    raw_start = profile.get("start", "")
    assert not raw_start or re.fullmatch(r"#[a-zA-Z-]+", raw_start), raw_start
    entry = base + "/" + raw_start
    blocked, page_errors, local_errors = [], [], []
    context_args = {
        "viewport": {"width": profile["width"], "height": profile["height"]},
        "locale": "es-MX", "has_touch": profile["width"] < 520,
        "service_workers": "block", "reduced_motion": profile.get("reduced_motion", "no-preference"),
    }
    if profile.get("forced_colors"):
        context_args["forced_colors"] = profile["forced_colors"]
    context = await browser.new_context(**context_args)

    async def guard(route):
        parts = urlsplit(route.request.url)
        if parts.scheme in {"blob", "data"} or (parts.scheme, parts.netloc) == (origin.scheme, origin.netloc):
            await route.continue_()
        else:
            blocked.append(parts.netloc)
            await route.abort()

    await context.route("**/*", guard)
    page = await context.new_page()
    page.set_default_timeout(4000)
    page.on("pageerror", lambda error: page_errors.append(compact(error)))
    page.on("response", lambda response: local_errors.append(compact(response.url)) if response.status >= 400 else None)
    visit = DesignVisit(page, profile, output)
    error, overflow = None, None
    try:
        await visit.step("Entrada nueva al portal local", page.goto(entry, wait_until="domcontentloaded"))
        await expect(page.locator("[data-app-ready=true]")).to_be_visible()
        await profile["run"](visit)
        if not (len(visit.steps) >= 2 and visit.observations and visit.feedback):
            raise ValueError("Escenario sin interacción, evidencia u opinión")
        overflow = await page.evaluate("Math.max(0, document.documentElement.scrollWidth - innerWidth)")
        if overflow:
            visit.friction("desborde-final", f"El documento terminó {overflow} px más ancho que la pantalla.")
    except Exception as exc:
        error = compact(f"{type(exc).__name__}: {exc}", 1000)
    finally:
        await context.close()
    return {**{key: val for key, val in profile.items() if key != "run"}, "entrada": entry,
            "acciones": visit.steps, "evidencia": visit.observations, "fricciones": visit.frictions,
            "notas": visit.feedback if not error else [], "capturas": visit.captures, "error_del_guion": error,
            "errores_js": page_errors, "recursos_con_error": local_errors,
            "red_externa_bloqueada": blocked, "desborde_final": overflow}


def summarize(records):
    completed = [visit for visit in records if not visit["error_del_guion"]]
    return {"revision": "r001", "fecha": datetime.now(ZoneInfo("America/Mexico_City")).isoformat(),
            "total": len(records), "completas": len(completed), "acciones": sum(len(row["acciones"]) for row in records),
            "con_fricciones": sum(bool(visit["fricciones"]) for visit in completed),
            "con_notas": sum(bool(visit["notas"]) for visit in completed),
            "movil": sum(row["width"] < 520 for row in records),
            "motores": dict(Counter(row["browser"] for row in completed)),
            "por_area": dict(Counter(row["group_name"] for row in records)),
            "fricciones": dict(Counter(item["id"] for row in completed for item in row["fricciones"]))}


def write_report(output, data, highlights=None):
    data = {**data, "hallazgos_priorizados": prioritize(data) if highlights is None else highlights}
    (output / "visitas.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    (output / "index.html").write_text(render(data), encoding="utf-8")


async def run(args):
    cases = profiles(args.group)
    if args.only:
        selected = set(args.only.upper().split(","))
        cases = [case for case in cases if case["id"] in selected]
        assert len(cases) == len(selected), "Hay IDs no reconocidos"
    args.output.mkdir(parents=True, exist_ok=False)
    (args.output / "capturas").mkdir()
    sem = asyncio.Semaphore(args.workers)
    async with async_playwright() as playwright:
        engines = {kind: await getattr(playwright, kind).launch() for kind in sorted({case["browser"] for case in cases})}

        async def one(case):
            async with sem:
                result = await run_case(engines[case["browser"]], case, args.base.rstrip("/"), args.output)
                print(f"{result['id']} {result['name']}: {result['error_del_guion'] or 'completo'}", flush=True)
                return result

        records = await asyncio.gather(*(one(case) for case in cases))
        for engine in engines.values():
            await engine.close()
    summary = summarize(records)
    write_report(args.output, {"resumen": summary, "visitas": records})
    print(json.dumps(summary, indent=2, ensure_ascii=False), flush=True)
    return summary["completas"] == summary["total"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3001")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=6, choices=range(1, 11))
    parser.add_argument("--group", choices=GROUPS)
    parser.add_argument("--only", help="Casos DNNN separados por comas")
    args = parser.parse_args()
    origin = urlsplit(args.base)
    if (origin.hostname != "127.0.0.1" or origin.scheme != "http" or origin.username or origin.password
            or origin.path not in {"", "/"} or origin.fragment or origin.query):
        parser.error("Sólo se admite una compilación HTTP local en 127.0.0.1.")
    return 0 if asyncio.run(run(args)) else 1


if __name__ == "__main__":
    raise SystemExit(main())
