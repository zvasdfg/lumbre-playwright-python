"""Run 100 named fictional first visits; user actions are executed in Chromium on loopback."""

import argparse
import asyncio
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.async_api import async_playwright, expect

from . import journey_commerce, journey_cooking, journey_discovery
from .journey_findings import synthesize_insights
from .journey_personas import build_journey_personas
from .journey_report import render_report
from .run_first_visit_study import Visit, compact

ROUTES = {
    "buy_compare": ("Comparar antes de comprar", "tienda", journey_commerce.buy_compare),
    "buy_from_recipe": ("De una receta al sazonador", "recetas", journey_commerce.buy_from_recipe),
    "recipe_fire": ("De la receta al combustible", "recetas", journey_cooking.recipe_fire),
    "event_change": ("Cambiar el plan para un grupo", "recetas", journey_cooking.event_change),
    "limited_equipment": ("Cocinar con el equipo disponible", "planificador", journey_cooking.limited_equipment),
    "mobile_return": ("Retomar la consulta en móvil", "recetas", journey_cooking.mobile_return),
    "reuse_plan": ("Guardar y reutilizar el plan", "planificador", journey_cooking.reuse_plan),
    "blend_or_buy": ("Hacer un blend o comprarlo", "laboratorio", journey_commerce.blend_or_buy),
    "learn_and_cook": ("Aprender una técnica y aplicarla", "metodo", journey_discovery.learn_and_cook),
    "missing_menu": ("Resolver un menú sin receta exacta", "recetas", journey_discovery.missing_menu),
}

VOICES = {
    "compra-retorno-desde-receta": "Abrí la receta para saber si valía la pena el frasco. Quisiera volver a ese mismo frasco sin buscarlo otra vez.",
    "compra-rendimiento-sin-referencia": "Para cocinar en casa me basta «al gusto»; para comprar para mi grupo necesito una orientación de cuánto rinde el frasco.",
    "compra-comparacion-en-fichas": "Las fichas me dieron los ingredientes, pero con el mismo precio y peso me ayudaría ver de un vistazo para qué usar cada rub.",
    "compra-verificacion-externa": "Puedo elegir un sazonador aquí; para decidir si compro todavía hay datos que tendría que confirmar en la tienda.",
    "quick-estimate-single-batch": "Sí veo cuánto comprar y la referencia de una tanda. Si la carne no cabe toda, no quiero adivinar cuánto más combustible preparar.",
    "quick-plan-reset-on-reload": "Volví a la sección correcta, pero no al plan que había dejado. Si estoy en el súper, no quiero capturar otra vez comensales, corte y equipo.",
    "advanced-no-prefill-from-quick": "Si paso al avanzado, quiero ajustar la parte especial de mi parrilla; no empezar con otros datos de cocción.",
    "single-main-in-shopping-list": "Para un asado con varios platos, me serviría una sola compra para el grupo en vez de anotar cada corte por separado.",
    "staple-not-in-shopping-list": "La receta de hamburguesas trae pan, pero la lista que copié no. Si uso esa lista en el súper, me gustaría verla marcada como parcial.",
    "recipe-unscaled-after-headcount": "La compra ya usa mi número de invitados, pero las cantidades de la ficha siguen en la tanda base. Quiero ver qué puedo escalar y qué no cambia automáticamente.",
    "quick-diameter-fixed": "Si no sé la medida exacta del kettle prestado, necesito distinguir la referencia de 57 cm de una estimación para mi equipo.",
    "equipment-confirmation-needed": "Está bien que no invente una cifra. Me ayudaría saber qué revisar en el asador o qué otra cocción puedo elegir.",
    "equipment-no-estimate": "Prefiero que me diga que no puede estimarlo. Si puedo salvar la comida cambiando de técnica, quiero ver esa opción ahí mismo.",
    "blend-compartir-borrador": "Me sirve que el borrador se quede aquí; si lo voy a preparar con alguien más, quisiera poder pasarle la ficha sin que dependa de mi pestaña.",
    "blend-picor-fuera-del-radar": "El radar me explica el sabor, pero no cuánto picará el chile. Preferiría una indicación aparte, sin volver más complicada la gráfica.",
    "consulta-sin-paso-a-cocinar": "La lámina sirve para entender el porqué. Si ya la consulté, preferiría saltar desde ahí a una receta que aplique esa técnica.",
    "menu-especifico-fuera-del-catalogo": "Me gusta que me enseñe platos que sí existen. Quiero distinguir si sólo son del mismo corte o si de verdad me sirven para el menú que traigo.",
}

ROUTE_VOICES = {
    "buy_compare": "Si encuentro un rub que encaja con lo que cocino, seguiría a la tienda para confirmar el pedido.",
    "buy_from_recipe": "Me sirve ver el sazonador recomendado dentro de la receta; así entiendo para qué lo usaría antes de elegir.",
    "recipe_fire": "Empezar por la receta y llegar al cálculo con el corte ya elegido me ahorra tener que traducir el platillo a un método.",
    "event_change": "Cuando cambia el número de invitados, prefiero recalcular sobre lo que ya decidí en vez de empezar otra vez.",
    "limited_equipment": "Primero necesito saber qué puedo hacer con el equipo que tengo, no cuál sería el equipo ideal.",
    "mobile_return": "Prefiero una consulta que pueda dejar a medias y recuperar cuando vuelva al teléfono.",
    "reuse_plan": "Guardar un ensayo me resulta útil si puedo recuperarlo con un nombre y distinguirlo de la siguiente prueba.",
    "blend_or_buy": "Para una prueba pequeña me sirve pesar el blend; para resolver una comida, compararía ese trabajo con usar un frasco listo.",
    "learn_and_cook": "Lo de la técnica me interesa si puedo aplicarlo en la misma visita al platillo que tengo enfrente.",
    "missing_menu": "Si mi receta no existe, puedo valorar un plan B, siempre que el corte o la cocción realmente me sirvan.",
}


class Journey(Visit):
    def __init__(self, page, profile):
        super().__init__(page, profile)
        self.decisions, self.handoffs = [], []

    async def step(self, label, awaitable):
        before = urlsplit(self.page.url).fragment or "portada"
        item = len(self.steps)
        try:
            return await super().step(label, awaitable)
        finally:
            if item < len(self.steps):
                self.steps[item].update(desde=before, hasta=urlsplit(self.page.url).fragment or "portada")

    def decision(self, label, outcome, evidence):
        self.decisions.append({"momento": label, "elige": compact(outcome), "motivo": compact(evidence, 700)})

    async def follow_buy(self, link):
        href = await link.get_attribute("href")
        target = urlsplit(href or "")
        assert target.scheme == "https" and target.hostname == "lumbre16.mitiendanube.com" and target.path.startswith("/productos/"), href
        # Exercise a trusted click, but stop the navigation before contacting the store.
        # The browser-context origin guard below is a second layer that cannot send a remote request.
        await self.page.evaluate("""href => {
          delete window.__studyHandoff;
          window.addEventListener('click', event => {
            const a = event.target.closest('a');
            if (a && a.href === href) {
              event.preventDefault();
              window.__studyHandoff = { link: a.href, trusted: event.isTrusted };
            }
          }, { capture: true, once: true });
        }""", href)
        await self.step("Tocar «Comprar en la tienda» (salida detenida antes de Tiendanube)", link.click())
        result = await self.page.evaluate("window.__studyHandoff ?? null")
        assert result == {"link": href, "trusted": True}, result
        self.handoffs.append(href)
        self.observe("Salida de compra ensayada", "El botón apunta al producto en Tiendanube. El clic se detuvo dentro del simulador: sin stock, envío, pedido ni pago verificados.")


def feedback(p, visit, error):
    if error:
        return {"comentario": "Mi recorrido quedó incompleto en la simulación; esta visita no sustenta una conclusión sobre esa pantalla.",
                "prefiere": p["priority"], "pide": p["requested_tool"]}
    codes = [entry["id"] for entry in visit.frictions]
    # Keep the persona's own priority and proposal, together with an explanation grounded in the route.
    line = next((VOICES[key] for key in VOICES if key in codes), ROUTE_VOICES[p["route"]])
    if p["route"] == "missing_menu" and any("Adapta" in item["elige"] for item in visit.decisions):
        line = "No encontré el plato que pensaba hacer, pero esta vez sí puedo cambiar de menú. La alternativa me deja sacar una compra en lugar de empezar de cero."
    if p["route"] in {"buy_compare", "buy_from_recipe"} and any("presupuesto" in item["elige"] for item in visit.decisions):
        line = "Con ese subtotal ya rebaso mi tope, antes de contar el envío. Preferiría comparar una opción de un solo frasco."
    if visit.handoffs and p["route"] in {"buy_compare", "buy_from_recipe", "blend_or_buy"}:
        line += " Sí seguiría a la tienda; aún no sé si hay stock ni cuánto cuesta que llegue."
    return {"comentario": line, "prefiere": p["priority"], "pide": p["requested_tool"]}


async def run_case(browser, profile, base):
    label, section, exercise = ROUTES[profile["route"]]
    start = base + ("/#" + section if profile["entry"] == "deep" else "/")
    origin = urlsplit(base)
    context = await browser.new_context(viewport={"width": profile["width"], "height": profile["height"]},
                                        locale="es-MX", has_touch=profile["width"] < 520, service_workers="block")
    blocked, page_errors, bad_responses = [], [], []

    async def guard(route):
        parts = urlsplit(route.request.url)
        if parts.scheme in {"blob", "data"} or (parts.scheme, parts.netloc) == (origin.scheme, origin.netloc):
            await route.continue_()
        else:
            blocked.append(parts.netloc)
            await route.abort()

    await context.route("**/*", guard)
    page = await context.new_page()
    page.set_default_timeout(5000)
    page.on("pageerror", lambda error: page_errors.append(compact(error)))
    page.on("response", lambda res: bad_responses.append(compact(res.url)) if res.status >= 400 else None)
    visit = Journey(page, profile)
    error, overflow = None, None
    try:
        await visit.step("Abrir el portal por primera vez", page.goto(start, wait_until="domcontentloaded"))
        await expect(page.locator("[data-app-ready=true]")).to_be_visible()
        await exercise(visit)
        if not visit.decisions:
            raise ValueError("El guion no registró una decisión")
        overflow = await page.evaluate("Math.max(0, document.documentElement.scrollWidth - innerWidth)")
        if overflow:
            visit.friction("desborde-de-pagina", f"El documento desborda {overflow} px al terminar la visita.")
    except Exception as exc:
        error = compact(f"{type(exc).__name__}: {exc}", 900)
    finally:
        await context.close()
    return {**profile, "recorrido": label, "entrada": start, "acciones": visit.steps,
            "decisiones": visit.decisions, "evidencia": visit.observations, "fricciones": visit.frictions,
            "salidas_de_compra_simuladas": visit.handoffs, "voz_ficticia": feedback(profile, visit, error),
            "error_del_guion": error, "errores_js": page_errors, "recursos_con_error": bad_responses,
            "intentos_bloqueados": blocked, "desborde_final_px": overflow}


def summarize(records):
    finished = [row for row in records if not row["error_del_guion"]]
    return {
        "revision": "r001", "fecha": datetime.now(ZoneInfo("America/Mexico_City")).isoformat(),
        "total": len(records), "completas": len(finished), "acciones": sum(len(row["acciones"]) for row in records),
        "salidas_simuladas": sum(bool(row["salidas_de_compra_simuladas"]) for row in finished),
        "con_fricciones": sum(bool(row["fricciones"]) for row in finished),
        "moviles": sum(row["width"] < 520 for row in records),
        "edades": [min(row["age"] for row in records), max(row["age"] for row in records)],
        "ocupaciones": len({row["occupation"] for row in records}),
        "fricciones": dict(Counter(f["id"] for row in finished for f in row["fricciones"])),
        "decisiones": dict(Counter(d["elige"] for row in finished for d in row["decisiones"])),
        "por_escenario": {key: {"nombre": label,
                                "sesiones": sum(row["route"] == key for row in records),
                                "completas": sum(row["route"] == key for row in finished),
                                "salidas_simuladas": sum(row["route"] == key and bool(row["salidas_de_compra_simuladas"]) for row in finished)}
                          for key, (label, _, _) in ROUTES.items()},
    }


def write_output(output, study):
    insights = synthesize_insights(study)
    study = {**study, "hallazgos": insights}
    output.mkdir(parents=True, exist_ok=True)
    (output / "visitas.json").write_text(json.dumps(study, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (output / "index.html").write_text(render_report(study, insights), encoding="utf-8")


async def run(args):
    profiles = build_journey_personas()
    assert len(profiles) == len({row["id"] for row in profiles}) == len({row["name"] for row in profiles}) == 100
    assert Counter(row["route"] for row in profiles) == Counter({key: 10 for key in ROUTES})
    if args.only:
        wanted = set(args.only.split(","))
        profiles = [row for row in profiles if row["id"] in wanted]
        if len(profiles) != len(wanted):
            raise ValueError("Hay un ID desconocido en --only")
    slots = asyncio.Semaphore(args.workers)
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()

        async def one(profile):
            async with slots:
                row = await run_case(browser, profile, args.base.rstrip("/"))
                print(f"{row['id']} {row['name']}: {row['error_del_guion'] or 'completa'}", flush=True)
                return row

        records = await asyncio.gather(*(one(p) for p in profiles))
        await browser.close()
    summary = summarize(records)
    write_output(args.output, {"resumen": summary, "visitas": records})
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    return summary["total"] == summary["completas"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3001")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=6, choices=range(1, 11))
    parser.add_argument("--only", help="IDs JNNN separados por comas; sin filtro ejecuta los 100")
    args = parser.parse_args()
    source = urlsplit(args.base)
    if source.hostname != "127.0.0.1" or source.scheme != "http" or source.username or source.path not in {"", "/"} or source.query or source.fragment:
        parser.error("El destino debe ser un preview HTTP en 127.0.0.1, sin rutas ni credenciales")
    return 0 if asyncio.run(run(args)) else 1


if __name__ == "__main__":
    raise SystemExit(main())
