"""Run 100 synthetic, fresh-browser journeys against a loopback portal preview.

No real participants, remote navigation, payments or requests to outside services.
Run from the repository with PYTHONPATH=test-framework and installed Playwright.
"""
import argparse
import asyncio
from collections import Counter
from datetime import datetime
from html import escape
import json
from pathlib import Path
from time import perf_counter
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.async_api import async_playwright, expect

from . import first_visit_food, first_visit_lab, first_visit_tools
from .first_visit_profiles import build_profiles

LABELS = {
    "tienda": "Tienda", "recetas": "Recetario", "carne": "Calculador de carne",
    "planificador": "Calculador de combustible", "laboratorio": "Blend Creator", "metodo": "Método",
}
ROUTES = {
    "recipe": ("Buscar receta", "recetas", first_visit_food.recipe),
    "meat": ("Calcular carne", "carne", first_visit_tools.meat),
    "fuel": ("Calcular combustible", "planificador", first_visit_tools.fuel),
    "product": ("Ver producto", "tienda", first_visit_food.product),
    "combo": ("Receta → carne → fuego", "recetas", first_visit_food.combo),
    "blend": ("Crear mezcla", "laboratorio", first_visit_lab.blend),
    "almanac": ("Consultar Almanaque", "metodo", first_visit_lab.almanac),
    "method": ("Leer Método y continuar", "metodo", first_visit_tools.method),
    "advanced": ("Construir plan avanzado", "planificador", first_visit_tools.advanced),
    "recovery": ("Recuperar una búsqueda", "recetas", first_visit_food.recovery),
}

# Evaluation questions, not human feedback or untested product claims.
QUESTIONS = {
    "recipe": "¿Se encontraría igual con un nombre regional o una búsqueda menos exacta?",
    "meat": "¿Queda claro qué va a la compra, qué se sirve y qué depende del rendimiento?",
    "fuel": "¿Se entiende si la cifra es para la tanda o para la carga inicial?",
    "product": "¿Se reconoce qué datos se confirman al salir a la tienda?",
    "combo": "¿Se nota qué preparación se conserva y qué cantidad corresponde al grupo?",
    "blend": "¿Se distingue consultar una ficha, agregar un ingrediente y guardar la mezcla?",
    "almanac": "¿Se puede encontrar una lámina por tema sin conocer su número?",
    "method": "¿El principio leído ayuda a elegir el siguiente paso sin volver a la portada?",
    "advanced": "¿Se distingue qué campo cambia el plan y qué dato debe comprobarse en el asador?",
    "recovery": "¿Hay una pista útil para corregir la consulta sin adivinar el término exacto?",
}

ROUTE_EVIDENCE = {
    "recipe": ("Receta encontrada", "Ingrediente principal"),
    "meat": ("Peso crudo en la lista", "Peso comestible y porción"),
    "fuel": ("Respuesta de combustible", "Punto de partida"),
    "product": ("Precio y presentación en la tarjeta", "Producto consultado"),
    "combo": ("Compra conservada al pasar al fuego", "Resultado de combustible"),
    "blend": ("Confirmación de guardado", "Detalle visto en la ficha del ingrediente"),
    "almanac": ("Documento abierto", "Arte de lámina cargado"),
    "method": ("Regreso a una herramienta", "Título del Método"),
    "advanced": ("Consumo indicado por la guía", "Presupuesto y reserva"),
    "recovery": ("Orientación sin resultados", "Receta encontrada"),
}

ROLE_EVIDENCE = {
    "Ingeniería industrial": ("Peso crudo en la lista", "Respuesta de combustible"),
    "Ingeniería mecánica": ("Montaje y tiempo de referencia", "Punto de partida"),
    "Ingeniería de software": ("Compra conservada al pasar al fuego", "Confirmación de guardado"),
    "Medicina general": ("Punto de cocción", "Respuesta de combustible"),
    "Enfermería": ("Punto de cocción", "Documento abierto"),
    "Diseño gráfico": ("Arte de lámina cargado", "Orientación sin resultados"),
    "Diseño de producto": ("Detalle visto en la ficha del ingrediente", "Orientación sin resultados"),
    "Labores del hogar": ("Acompañamientos sugeridos", "Peso crudo en la lista"),
    "Pitmaster": ("Punto de partida", "Montaje y tiempo de referencia"),
    "Cocina de restaurante": ("Tanda de referencia de la ficha", "Rinde con guarniciones"),
    "Administración de restaurante": ("Código y peso neto", "Precio en ficha"),
    "Evaluación de accesibilidad": ("Orientación sin resultados", "Regreso a una herramienta"),
    "Comercio independiente": ("Precio y presentación en la tarjeta", "Nota de disponibilidad y envío"),
}

FOLLOW_UPS = {
    "busqueda-sin-alternativa": "Probar un botón «Limpiar búsqueda» y sugerencias con nombres que sí existan en el catálogo.",
    "almanaque-indice-largo": "Probar un índice por temas, además de la elección por número.",
    "almanaque-lamina-angosta": "Probar un control visible para ampliar la lámina en móvil, conservando su diseño.",
    "lab-familias-plegadas": "Probar un acceso a los ingredientes seleccionados sin obligar a expandir todas las familias.",
    "equipo-requiere-verificacion": "Explicar qué debe comprobarse en ese equipo antes de mostrar una cifra.",
    "estimacion_condicionada": "Mostrar qué montaje debe verificarse y qué alternativas compatibles hay, sin omitir la condición.",
}


def compact(value, limit=460):
    return " ".join(str(value).split())[:limit]


class Visit:
    def __init__(self, page, profile):
        self.page, self.profile = page, profile
        self.steps, self.observations, self.frictions = [], [], []

    async def step(self, label, awaitable):
        action = {"accion": label, "estado": "ejecutada"}
        self.steps.append(action)
        try:
            return await awaitable
        except Exception as error:
            action.update(estado="interrumpida", nota=compact(error))
            raise

    def observe(self, label, value):
        self.observations.append({"etiqueta": label, "valor": compact(value)})

    def friction(self, key, observation):
        if not any(item["id"] == key for item in self.frictions):
            self.frictions.append({"id": key, "observacion": compact(observation)})

    async def go(self, section):
        page = self.page
        location = page.url.split("#", 1)
        if len(location) == 2 and location[1] == section:
            await expect(page.locator(f"main > section#{section}")).to_be_visible()
            self.observe("Entrada directa", LABELS[section])
            return
        if self.profile["width"] <= 850:
            dock = page.get_by_role("navigation", name="Herramientas de Lumbre", exact=True)
            use_shortcut = (
                section in {"recetas", "carne", "planificador", "laboratorio"}
                and self.profile["entry"] == "home"
                and urlsplit(page.url).fragment in {"", "tienda"}
                and int(self.profile["id"][1:]) % 2 == 0
                and await dock.is_visible()
            )
            if use_shortcut:
                nav, source = dock, "atajos de portada"
            else:
                menu = page.locator(".mobile-nav")
                if await menu.get_attribute("open") is None:
                    await self.step("Abrir el menú móvil", menu.locator(":scope > summary").click())
                nav, source = menu.get_by_role("navigation"), "menú móvil"
        else:
            nav, source = page.get_by_role("navigation", name="Navegación principal", exact=True), "encabezado"
        await self.step(f"Abrir {LABELS[section]} desde {source}", nav.get_by_role("link", name=LABELS[section], exact=True).click())
        await page.wait_for_url(f"**/#{section}")
        await expect(page.locator(f"main > section#{section}")).to_be_visible()


def synthetic_note(profile, visit, error):
    # Prioritize evidence relevant to the role; never synthesize a quote or sentiment.
    observations = {x["etiqueta"]: x["valor"] for x in visit.observations}
    keys = (*ROLE_EVIDENCE.get(profile["occupation"], ()), *ROUTE_EVIDENCE[profile["route"]])
    label = next((key for key in keys if observations.get(key)), None)
    follow_ups = [FOLLOW_UPS[f["id"]] for f in visit.frictions if f["id"] in FOLLOW_UPS]
    if error:
        outcome = "El recorrido quedó interrumpido; conviene reproducir el paso antes de atribuirlo a la interfaz."
    elif label:
        outcome = f'En pantalla — {label}: {compact(observations[label], 240).rstrip(".")}.'
    else:
        outcome = "El recorrido registró acciones, pero no una salida de contenido."
    follow_up = " ".join(follow_ups) if follow_ups else QUESTIONS[profile["route"]]
    return f'Desde este perfil: {profile["lens"]} {outcome} {follow_up}'


async def run_one(browser, profile, base):
    start = perf_counter()
    route_label, destination, execute = ROUTES[profile["route"]]
    entry = base + ("/#" + destination if profile["entry"] == "deep" else "/")
    origin = urlsplit(base)
    external, errors, assets = [], [], []
    context = await browser.new_context(
        viewport={"width": profile["width"], "height": profile["height"]},
        locale="es-MX", has_touch=profile["width"] < 520,
        service_workers="block",
    )

    async def guard(route):
        parts = urlsplit(route.request.url)
        if parts.scheme in {"blob", "data"} or (parts.scheme, parts.netloc) == (origin.scheme, origin.netloc):
            await route.continue_()
        else:
            external.append(parts.netloc)
            await route.abort()

    await context.route("**/*", guard)
    page = await context.new_page()
    page.set_default_timeout(5000)
    page.set_default_navigation_timeout(10000)
    page.on("pageerror", lambda error: errors.append(compact(error)))
    page.on("response", lambda response: assets.append(compact(response.url))
            if response.status >= 400 and urlsplit(response.url).netloc == origin.netloc else None)
    visit = Visit(page, profile)
    error = None
    overflow = None
    try:
        await visit.step("Abrir el portal por primera vez", page.goto(entry, wait_until="domcontentloaded"))
        await expect(page.locator("[data-app-ready=true]")).to_be_visible()
        await execute(visit)
        await page.evaluate("document.fonts.ready")
        overflow = await page.evaluate("Math.max(0, document.documentElement.scrollWidth - innerWidth)")
        if overflow:
            visit.friction("page-overflow", f"La página desborda horizontalmente {overflow}px al terminar.")
        if errors:
            visit.friction("pageerror", f"El navegador registró {len(errors)} error(es) de JavaScript.")
        if assets:
            visit.friction("missing-resource", f"El navegador registró {len(assets)} respuesta(s) local(es) con error.")
    except Exception as exc:
        error = compact(f"{type(exc).__name__}: {exc}")
    finally:
        await context.close()
    status = "Interrumpido" if error else "Con observación" if visit.frictions else "Completado"
    return {
        **profile, "recorrido": route_label, "url_entrada": entry, "estado": status,
        "acciones": visit.steps, "evidencia": visit.observations, "fricciones": visit.frictions,
        "nota_simulada": synthetic_note(profile, visit, error),
        "error": error, "errores_navegador": errors, "recursos_con_error": assets,
        "destinos_externos_bloqueados": external, "desbordamiento_px": overflow,
        "segundos_automacion": round(perf_counter() - start, 2),
    }


def esc(value):
    return escape(str(value), quote=True)


def markup(summary, records):
    stats = "".join(f'<li><strong>{count}</strong> {esc(label.lower())}</li>'
                    for label, count in summary["estados"].items())
    route_stats = "".join(
        f'<tr><th scope="row">{esc(ROUTES[name][0])}</th><td>{sum(counts.values())}</td>'
        f'<td>{counts.get("Completado", 0)}</td><td>{counts.get("Con observación", 0)}</td>'
        f'<td>{counts.get("Interrumpido", 0)}</td></tr>'
        for name, counts in summary["recorridos"].items()
    )
    entries = []
    for row in records:
        steps = "".join(f'<li>{esc(item["accion"])}{"" if item["estado"] == "ejecutada" else " · interrumpida"}</li>'
                        for item in row["acciones"])
        evidence = "".join(f'<li><strong>{esc(item["etiqueta"])}</strong>: {esc(item["valor"])}</li>'
                           for item in row["evidencia"])
        friction = "".join(f'<li>{esc(item["observacion"])}</li>' for item in row["fricciones"])
        explanation = f'<p class="warning">Interrupción: {esc(row["error"])}</p>' if row["error"] else ""
        entries.append(f"""
<details class="visit" id="{esc(row["id"])}" data-route="{esc(row["route"])}" data-status="{esc(row["estado"])}">
<summary><b>{esc(row["id"])}</b> · {esc(row["occupation"])}, {row["age"]} años ·
{esc(row["recorrido"])} <span>{esc(row["estado"])}</span></summary>
<p>{esc(row["experience"])} · {row["width"]} × {row["height"]} ·
{"enlace directo" if row["entry"] == "deep" else "portada"} · {esc(row["dish_name"])}</p>
<p><strong>Interés:</strong> {esc(row["goal"])}</p>
<h3>Acciones automatizadas</h3><ol>{steps}</ol>
<h3>Evidencia de la interfaz</h3><ul>{evidence or "<li>Sin salida registrada.</li>"}</ul>
{f'<h3>Fricciones observadas</h3><ul>{friction}</ul>' if friction else ''}
{explanation}
<p class="note"><strong>Nota simulada (no es un testimonio):</strong> {esc(row["nota_simulada"])}</p>
</details>""")
    opts = "".join(f'<option value="{esc(name)}">{esc(config[0])}</option>' for name, config in ROUTES.items())
    return f"""<!doctype html>
<html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumbre · 100 primeras visitas simuladas</title>
<style>
*{{box-sizing:border-box}} body{{margin:0;color:#161616;background:#f3f2ef;font:16px/1.55 system-ui,sans-serif}}
main{{max-width:980px;margin:auto;padding:22px}} header{{border-top:4px solid #7b251b;padding-top:12px}}
h1{{font-size:clamp(26px,5vw,44px);line-height:1.1;margin:.3em 0}} h2{{font-size:1.3em}}
h3{{font-size:1em;margin-bottom:.2em}} p,li{{max-width:76ch}} .muted{{color:#454545}}
.stats{{display:flex;flex-wrap:wrap;gap:1rem;list-style:none;padding:0}} .stats li{{border-bottom:2px solid #7b251b}}
table{{border-collapse:collapse;width:100%;font-size:.9em}} td,th{{border:1px solid #bcbab5;padding:5px;text-align:left;overflow-wrap:anywhere}}
.controls{{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}} label{{display:grid;gap:2px}}
input,select{{min-height:40px;font:inherit;max-width:100%}} .visit{{background:#fff;border:1px solid #c6c3bc;margin:8px 0;padding:0 12px}}
summary{{padding:10px 0;cursor:pointer}} summary span{{font-size:.85em;color:#674338}}
.note{{padding:10px 12px;border-left:3px solid #7b251b;background:#f5f1ea}} .warning{{color:#791e14}}
@media(max-width:480px){{main{{padding:14px}}table{{font-size:.8em}}td,th{{padding:4px}}.controls label{{width:100%}}}}
</style>
<main><header><p>LUMBRE · ESTUDIO SINTÉTICO R001</p><h1>{len(records)} primeras visitas simuladas</h1>
<p>Automatización en la vista local. No se reclutaron personas ni se reprodujeron conductas espontáneas.
El navegador ejecutó rutas guionadas; las notas por perfil son perspectivas hipotéticas para discutir.</p></header>
<ul class="stats">{stats}</ul>
<p class="muted">{summary["portada"]} desde portada · {summary["enlace_directo"]} con enlace directo ·
{summary["movil"]} móvil · {summary["tableta"]} tableta · {summary["escritorio"]} escritorio ·
{summary["ocupaciones"]} ocupaciones · {summary["edad_min"]}–{summary["edad_max"]} años.
Ninguna visita contacta la tienda externa ni realiza una compra.</p>
<h2>Resultados por recorrido</h2>
<table><thead><tr><th>Ruta</th><th>Total</th><th>Completado</th><th>Con observación</th><th>Interrumpido</th></tr></thead>
<tbody>{route_stats}</tbody></table>
<h2>Perfiles, acciones y notas</h2>
<div class="controls"><label>Buscar perfil u ocupación <input id="query" type="search"></label>
<label>Recorrido <select id="route"><option value="">Todos</option>{opts}</select></label>
<label>Resultado <select id="outcome"><option value="">Todos</option><option>Con observación</option>
<option>Completado</option><option>Interrumpido</option></select></label></div>
<p id="count" role="status">{len(records)} perfiles visibles</p>
{''.join(entries)}
</main>
<script>
const query=document.querySelector('#query'), route=document.querySelector('#route'), outcome=document.querySelector('#outcome');
const simplify=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function filter(){{
  let count=0;
  for(const row of document.querySelectorAll('.visit')) {{
    row.hidden=(route.value && row.dataset.route!==route.value)||(outcome.value && row.dataset.status!==outcome.value)
      ||!simplify(row.textContent).includes(simplify(query.value.trim()));
    if(!row.hidden) count++;
  }}
  document.querySelector('#count').textContent=count+' perfiles visibles';
}}
query.addEventListener('input',filter); route.addEventListener('change',filter); outcome.addEventListener('change',filter);
const selected=document.getElementById(location.hash.slice(1));
if(selected && selected.matches('.visit')) selected.open=true;
</script></html>"""


async def run(args):
    profiles = build_profiles()
    if args.only:
        wanted = set(args.only.split(","))
        profiles = [profile for profile in profiles if profile["id"] in wanted]
        if len(profiles) != len(wanted):
            raise ValueError("Algún ID de --only no existe")
    else:
        assert len(profiles) == 100 and len({p["id"] for p in profiles}) == 100
    sem = asyncio.Semaphore(args.workers)
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        async def bounded(profile):
            async with sem:
                record = await run_one(browser, profile, args.base.rstrip("/"))
                print(f'{record["id"]} {record["route"]}: {record["estado"]}', flush=True)
                return record
        records = await asyncio.gather(*(bounded(profile) for profile in profiles))
        await browser.close()
    summary = {
        "revision": "r001", "fecha": datetime.now(ZoneInfo("America/Mexico_City")).isoformat(),
        "total": len(records), "estados": dict(Counter(r["estado"] for r in records)),
        "recorridos": {route: dict(Counter(r["estado"] for r in records if r["route"] == route)) for route in ROUTES},
        "fricciones": dict(Counter(f["id"] for r in records for f in r["fricciones"])),
        "portada": sum(r["entry"] == "home" for r in records),
        "enlace_directo": sum(r["entry"] == "deep" for r in records),
        "movil": sum(r["width"] < 520 for r in records),
        "tableta": sum(520 <= r["width"] <= 850 for r in records),
        "escritorio": sum(r["width"] > 850 for r in records),
        "ocupaciones": len({r["occupation"] for r in records}),
        "edad_min": min(r["age"] for r in records), "edad_max": max(r["age"] for r in records),
    }
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "visitas.json").write_text(json.dumps({"resumen": summary, "visitas": records}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (args.output / "index.html").write_text(markup(summary, records), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3001")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=6, choices=range(1, 13))
    parser.add_argument("--only", help="IDs separados por coma para una prueba previa")
    arguments = parser.parse_args()
    parts = urlsplit(arguments.base)
    if parts.hostname not in {"127.0.0.1", "localhost", "::1"} or parts.scheme != "http" or parts.path not in {"", "/"} or parts.query or parts.fragment or parts.username:
        parser.error("La prueba sólo acepta un preview HTTP local en loopback")
    asyncio.run(run(arguments))
