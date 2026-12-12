"""Cooking journeys for 500 simulated visitors; record outcomes, not food claims."""

import re

from playwright.async_api import expect

from .first_visit_food import recipe_search


# Verified public labels and ordinary Mexican search vocabulary. Additional words
# describe an intent, not a claim that the site offers that recipe or equipment.
FOOD = (
    ("res-sin-hueso", "Carne asada · arrachera o bistec", "arrachera", "carne asada mexicana"),
    ("ribeye", "Ribeye sin hueso", "ribeye", "ojo de bife"),
    ("res-molida", "Hamburguesas", "hamburguesas", "burger"),
    ("costilla-res", "Costillar de res", "costillar de res", "beef ribs"),
    ("brisket", "Brisket", "brisket", "pecho de res ahumado"),
    ("costilla-cerdo", "Costillar de cerdo", "costillar de cerdo", "costillas de puerco"),
    ("cerdo-sin-hueso", "Cerdo asado · lomo o bistec", "lomo de cerdo", "bisteces de cerdo"),
    ("espaldilla-cerdo", "Pulled pork", "pulled pork", "cerdo deshebrado"),
    ("pollo-entero", "Pollo entero asado", "pollo entero", "pollo asado"),
    ("pollo-hueso", "Pollo en piezas", "pollo en piezas", "muslos al carbón"),
    ("pollo-sin-hueso", "Pechuga de pollo", "pechuga de pollo", "filetes de pechuga"),
    ("pavo-entero", "Pavo entero asado", "pavo entero", "pavo navideño"),
    ("filete-pescado", "Filete de pescado", "filete de pescado", "pescado a la parrilla"),
    ("camaron-limpio", "Camarones a la parrilla", "camarones", "brochetas de camarón"),
)
GEAR = {"kettle": "Kettle 57 cm", "kamado": "kamado", "offset": "offset",
        "gas_lp": "gas LP", "gas_natural": "gas natural", "pellets": "pellets",
        "abierta": "parrilla abierta", "ahumador": "ahumador vertical",
        "horno_electrico": "horno eléctrico"}


def index(v):
    return int(v.profile["variant"])


def mode(v):
    return v.profile["persona_mode"]


def dish(v, offset=0):
    return FOOD[(index(v) + offset) % len(FOOD)]


def people(v, minimum=2, choices=16):
    return minimum + (index(v) * 7 + len(mode(v))) % choices


def btn(area, name):
    return area.get_by_role("button", name=name, exact=True)


def field(area, name):
    return area.get_by_label(name, exact=True)


def meat(v):
    return v.page.locator("#carne .meat-calculator")


def quick(v):
    return v.page.get_by_test_id("quick-fire-planner")


async def words(locator):
    await expect(locator).to_be_visible(timeout=5000)
    return " ".join((await locator.inner_text()).split())


async def choose(v, area, food):
    await v.step(f"Elegir {food[1]}", field(area, "Preparación").select_option(food[0]))


async def headcount(v, count):
    await v.step(f"Planear para {count} personas", field(meat(v), "Personas").fill(str(count)))


async def gear(v, equipment):
    await v.step(f"Evaluar {GEAR[equipment]}", field(quick(v), "Equipo").select_option(equipment))
    value = await words(quick(v).locator(".quick-fire-quantity"))
    v.observe(f"Salida para {GEAR[equipment]}", value)
    return value


async def find(v, query, target):
    search = recipe_search(v.page)
    await v.step(f"Buscar «{query}»", search.fill(query))
    card = v.page.get_by_test_id("recipe-card").filter(has=v.page.get_by_role("heading", name=target, exact=True))
    if await card.count():
        return card.get_by_role("button")
    suggestion = v.page.get_by_test_id("recipe-search-empty").get_by_role("button", name="Ver receta " + target, exact=True)
    if await suggestion.count():
        v.observe("Encontrada como sugerencia, no como resultado directo", target)
        return suggestion
    return None


async def recipe(v, food, query=None):
    opener = await find(v, query or food[2], food[1])
    if opener is None and query and query != food[2]:
        v.friction("cocina-nombre-comun-no-encuentra", f"«{query}» no ofrece {food[1]}; se probó una consulta canónica.")
        opener = await find(v, food[2], food[1])
    assert opener is not None, (query, food)
    await v.step(f"Abrir ficha de {food[1]}", opener.click())
    sheet = v.page.get_by_role("dialog", name=food[1], exact=True)
    v.observe("Rendimiento y tiempo de referencia", await words(sheet.locator(".recipe-sheet-meta")))
    return sheet


async def interpret_recipe(v):
    food = dish(v)
    await v.go("recetas")
    sheet = await recipe(v, food, food[3] if mode(v) != "sistematico" else food[2])
    jump, heading = (("Ingredientes", "Ingredientes") if mode(v) in {"comparador", "rapido"}
                     else ("Acompañamientos", "Acompañamientos habituales") if mode(v) == "explorador"
                     else ("Preparación", "Preparación paso a paso"))
    await v.step(f"Saltar dentro de la ficha a {jump}", sheet.get_by_role("link", name=jump, exact=True).click())
    chosen = sheet.get_by_role("heading", name=heading, exact=True)
    await expect(chosen).to_be_focused()
    v.observe(jump, await words(chosen.locator("..")))
    doneness = sheet.get_by_role("heading", name="Cómo saber que está listo", exact=True).locator("..")
    await v.step("Ubicar la señal de cocción antes de preparar", doneness.scroll_into_view_if_needed())
    v.observe("Cómo saber que está listo", await words(doneness))
    v.observe("Manejo seguro", await words(sheet.locator(".recipe-safety")))


async def recover_recipe(v):
    tests = (
        ("alitas de pollo ahumadas", 9), ("hamburguesas vegetarianas", 2),
        ("cordero entero al carbón", 0), ("hamburguesas y camarones", 13),
        ("hambrguesas", 2), ("briksét", 4), ("tilapia", 12),
        ("costilla de res sin hueso", 3), ("pizza al carbón", 1),
        ("lomo sin ajo", 6),
    )
    query, food_index = tests[index(v) % len(tests)]
    food = FOOD[food_index]
    await v.go("recetas")
    search = recipe_search(v.page)
    await v.step(f"Probar una búsqueda espontánea: «{query}»", search.fill(query))
    empty = v.page.get_by_test_id("recipe-search-empty")
    if await empty.is_visible():
        text = await words(empty)
        v.observe("Qué ofrece la búsqueda inicial", text)
        suggestions = empty.get_by_role("button", name=re.compile("^Ver receta "))
        if ("alitas" in query or "vegetarianas" in query or "sin ajo" in query) and await suggestions.count():
            v.friction("cocina-sugerencia-incumple-restriccion", f"«{query}» devolvió una sugerencia ante un requisito explícito no cubierto: {text}")
        if "alitas" in query:
            v.friction("cocina-no-hay-alitas-ahumadas", f"«{query}»: {text} Es una solicitud de catálogo, no un resultado incorrecto; pollo en piezas no figura como alita ahumada.")
        if mode(v) in {"explorador", "comparador"} and await suggestions.count():
            await v.step("Inspeccionar la primera sugerencia sin tomarla por equivalente", suggestions.first.click())
            opened = v.page.get_by_role("dialog")
            v.observe("Resultado sugerido", await words(opened.get_by_role("heading", level=2)))
            await v.step("Cerrar la sugerencia", btn(opened, "Cerrar ficha de receta").click())
    else:
        v.observe("Resultado directo", " | ".join(await v.page.get_by_test_id("recipe-card").get_by_role("heading").all_inner_texts()))
    await v.step("Limpiar consulta para elegir el próximo plato", btn(v.page.locator("#recetas"), "Limpiar búsqueda").click())
    await expect(search).to_be_focused()
    await recipe(v, food)


async def scale_event(v):
    food = dish(v)
    count = people(v)
    await v.go("carne")
    panel = meat(v)
    await choose(v, panel, food)
    await headcount(v, count)
    original = await words(panel.locator(".meat-purchase-summary"))
    v.observe("Compra inicial: crudo, porción cocida y piezas", original)
    sides = field(panel, "Incluir acompañamientos")
    if mode(v) in {"comparador", "explorador"}:
        await v.step("Comparar si el grupo ya trae las guarniciones", sides.uncheck())
        v.observe("Compra sin guarniciones", await words(panel.locator(".meat-purchase-summary")))
        await v.step("Restaurar los acompañamientos al plan", sides.check())
    elif mode(v) == "precavido":
        await v.step("Comprobar el rendimiento antes de comprar", panel.get_by_text("Cómo se calculó", exact=True).click())
        v.observe("Supuestos del corte", await words(panel.locator(".meat-assumptions").last))
    else:
        await headcount(v, count + 2)
        v.observe("Compra tras confirmarse otras dos personas", await words(panel.locator(".meat-purchase-summary")))
    v.observe("Guarniciones efectivamente ofrecidas", await words(panel.locator(".meat-sides")))
    # Isolated clipboard refusal reveals the exact payload without touching the host.
    await v.page.evaluate("""() => { if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText',
      {configurable: true, value: async () => { throw new DOMException('Prueba aislada', 'NotAllowedError'); }}); }""")
    await v.step("Obtener la lista con un navegador que no concede portapapeles", btn(panel, "Copiar lista").click())
    manual = field(panel, "Lista para copiar")
    await expect(manual).to_be_focused(timeout=5000)
    shopping = await manual.input_value()
    v.observe("Lista realmente generada", shopping)
    if food[0] == "res-molida" and not re.search(r"\bpan(?:es)?\b", shopping, re.I):
        await v.step("Verificar si la propia receta sí pide pan", btn(panel, "Ver receta").click())
        ingredients = await words(v.page.get_by_role("dialog", name=food[1], exact=True).locator(".recipe-ingredients"))
        if re.search(r"\bpan(?:es)?\b", ingredients, re.I):
            v.friction("cocina-lista-hamburguesa-sin-pan", "La lista copiada de hamburguesas no incluye el pan que pide la ficha. Es lista de carne y guarniciones, no una compra completa de la receta.")


async def cross_cook(v):
    food = dish(v, 4)
    count = people(v, minimum=18, choices=13) if mode(v) != "rapido" else people(v, 2, 5)
    await v.go("recetas")
    sheet = await recipe(v, food)
    await v.step("Pasar de la ficha a la compra", btn(sheet, "Calcular carne para esta receta").click())
    await expect(field(meat(v), "Preparación")).to_have_value(food[0])
    await headcount(v, count)
    v.observe("Compra personalizada", await words(meat(v).locator(".meat-purchase-summary")))
    await v.step("Usar esa preparación para calcular el combustible", btn(meat(v), "Calcular combustible").click())
    await expect(field(quick(v), "Preparación")).to_have_value(food[0])
    gear_option = ("kamado", "gas_lp", "pellets", "offset", "kettle", "ahumador")[(index(v) + len(mode(v))) % 6]
    await gear(v, gear_option)
    scope = " | ".join(await quick(v).locator(".quick-fire-note").all_inner_texts())
    v.observe("Compra y alcance al llegar a combustible", scope)
    assert f"Compra para {count} personas" in scope, scope
    advanced_link = quick(v).get_by_role("link", name="ajusta la duración en el planificador avanzado", exact=True)
    if await advanced_link.is_visible():
        v.friction("cocina-combustible-no-calcula-capacidad", f"Para {count} personas, el aviso remite a un ajuste manual si no cabe en una tanda. No estima el número de tandas ni su combustible total.")
        if mode(v) in {"precavido", "sistematico"}:
            await v.step("Seguir el aviso de ajustar la duración", advanced_link.click())
            editor = v.page.get_by_test_id("fire-planner")
            await expect(editor).to_be_visible()
            objective = await field(editor, "Objetivo de cocción").input_value()
            equipment = await field(editor, "Equipo").input_value()
            selected_hours = await field(editor, "Horas de cocción").input_value()
            v.observe("Contexto al llegar al avanzado", f"Rápido: {gear_option}; avanzado: {equipment}, {objective}, horas: {selected_hours or 'vacías'}")
            expected_equipment = {"gas_lp": "gas", "gas_natural": "gas"}.get(gear_option, gear_option)
            if equipment != expected_equipment:
                v.friction("cocina-avanzado-no-hereda-equipo", f"El atajo abre un editor con {equipment}, aunque el equipo elegido fue {gear_option}. Debe volver a seleccionarse antes de usar el plan.")


async def compare_equipment(v):
    options = (("kettle", "kamado"), ("offset", "pellets"), ("gas_lp", "gas_natural"),
               ("abierta", "kettle"), ("ahumador", "offset"), ("abierta", "gas_lp"),
               ("horno_electrico", "pellets"), ("kamado", "offset"))
    first, second = options[index(v) % len(options)]
    await v.go("planificador")
    await choose(v, quick(v), dish(v))
    a = await gear(v, first)
    b = await gear(v, second)
    if (first, second) == ("gas_lp", "gas_natural") and a.startswith("Prepara") and b.startswith("Prepara"):
        v.observe("Importante: las unidades no son comparables", f"Se leen por separado: {a} / {b}")
    if b.startswith("Confirma el montaje"):
        confirmation = quick(v).locator(".quick-fire-confirm")
        v.observe("Condición para pedir al dueño del equipo", await words(confirmation))
        await expect(confirmation.get_by_role("checkbox")).not_to_be_checked()
    if mode(v) in {"comparador", "precavido", "sistematico"}:
        facts = quick(v).locator(".quick-fire-details")
        if await facts.is_visible():
            await v.step("Abrir supuestos y fuentes", facts.locator("summary").click())
            v.observe("Texto de referencia del segundo equipo", await words(facts))
    if b.startswith("Sin estimación"):
        v.observe("Combinación rechazada, no resultado inventado", b)


async def oven_fallback(v):
    if mode(v) in {"precavido", "explorador"}:
        await v.go("recetas")
        demand = ("costillas de cerdo al horno", "costillar de cerdo sin humo")[index(v) % 2]
        sheet = await recipe(v, FOOD[5], demand)
        summary = await words(sheet.locator(".recipe-sheet-meta"))
        if "en asador" in summary.lower() and "horno" not in summary.lower():
            v.friction("cocina-consulta-horno-abre-asador", f"«{demand}» llega a una ficha cuyo resumen prioritario dice {summary}; el método solicitado debe elegirse en otro paso.")
        await v.step("Ir al calculador desde la receta que se encontró", btn(sheet, "Calcular combustible").click())
    else:
        await v.go("planificador")
        await choose(v, quick(v), FOOD[5])
    await gear(v, "horno_electrico")
    await v.step("Elegir hornear sin humo en lugar de ahumar", field(quick(v), "Cómo preparar el costillar").select_option("hornear"))
    v.observe("Presupuesto para la alternativa de horno", await words(quick(v).locator(".quick-fire-quantity")))
    await v.step("Abrir la ficha de la variante confirmada", btn(quick(v), "Ver receta").click())
    sheet = v.page.get_by_role("dialog", name=FOOD[5][1], exact=True)
    summary = await words(sheet.locator(".recipe-sheet-meta"))
    v.observe("La ficha después de elegir horno", summary)
    if "en horno" not in summary.lower():
        v.friction("cocina-variante-horno-no-persiste", f"Tras elegir el método Hornear sin humo, la ficha muestra: {summary}")


async def compare_cuts(v):
    pairs = ((0, 1), (2, 8), (3, 5), (4, 7), (8, 9), (9, 10), (11, 8), (12, 13))
    left, right = (FOOD[i] for i in pairs[index(v) % len(pairs)])
    count = people(v, minimum=5)
    await v.go("carne")
    panel = meat(v)
    await choose(v, panel, left)
    await headcount(v, count)
    if mode(v) in {"sistematico", "comparador"}:
        await v.step("Abrir control de la porción", panel.locator(".meat-portion-control summary").click())
        grams = 160 + 5 * (index(v) % 19)
        await v.step(f"Fijar {grams} gramos cocidos por persona", field(panel, "Gramos cocidos por persona").fill(str(grams)))
    initial = await words(panel.locator(".meat-purchase-summary"))
    v.observe(f"Primera opción: {left[1]}", initial)
    await choose(v, panel, right)
    next_purchase = await words(panel.locator(".meat-purchase-summary"))
    v.observe(f"Segunda opción: {right[1]}", next_purchase)
    await expect(field(panel, "Personas")).to_have_value(str(count))
    if mode(v) in {"explorador", "comparador"} and left[1] not in next_purchase:
        v.friction("cocina-comparacion-proteinas-no-acumula", "Cambiar de preparación conserva las personas, pero sustituye el cálculo anterior. No permite repartir y comprar dos proteínas para el mismo grupo.")
    await choose(v, panel, left)
    returned = await words(panel.locator(".meat-purchase-summary"))
    v.observe("Primer resultado al volver", returned)
    if initial != returned:
        v.friction("cocina-alternar-cortes-cambia-compra", f"Sin tocar personas ni guarniciones, al volver a {left[1]} el cálculo cambió: {initial} → {returned}")


async def rescue_input(v):
    await v.go("carne")
    panel = meat(v)
    await choose(v, panel, dish(v, 7))
    if mode(v) in {"rapido", "explorador"}:
        invalid = ("0", "-3", "4.5", "")[index(v) % 4]
        await v.step(f"Introducir una cantidad inválida de personas: «{invalid}»", field(panel, "Personas").fill(invalid))
        v.observe("Pista para corregir personas", await words(panel.locator("#meat-guests-error")))
        await v.go("planificador")
        if "El cálculo de compra quedó incompleto" not in " ".join(await quick(v).locator(".quick-fire-note").all_inner_texts()):
            v.friction("cocina-combustible-omision-error-grupo", "Con número de personas inválido, combustible no avisó que se muestra una tanda de referencia sin compra confirmada.")
        await v.step("Volver a la compra para corregir", btn(quick(v), "Calcular carne").click())
        await headcount(v, people(v))
    else:
        await headcount(v, people(v))
        summary = panel.locator(".meat-portion-control summary")
        await v.step("Abrir ajuste de gramos", summary.click())
        g = ("0", "4000", "1.5")[index(v) % 3]
        await v.step(f"Escribir un gramaje inválido: {g}", field(panel, "Gramos cocidos por persona").fill(g))
        await v.step("Plegar el ajuste antes de leer qué falló", summary.click())
        error = panel.locator("#meat-portion-error")
        if await error.is_visible():
            v.observe("Error que conserva visibilidad al plegar", await words(error))
        else:
            v.friction("cocina-porcion-invalida-oculta", "El error de porción se oculta al plegar el ajuste y no se indica cómo recuperar la compra.")
        await v.step("Reabrir ajuste para corregir gramos", summary.click())
        await v.step("Volver a una porción entera", field(panel, "Gramos cocidos por persona").fill(str(145 + index(v))))
    await expect(btn(panel, "Calcular combustible")).to_be_enabled()
    v.observe("Compra utilizable tras la corrección", await words(panel.locator(".meat-amount")))


async def build_advanced(v):
    await v.go("planificador")
    wrapper = v.page.locator("#planificador-avanzado")
    await v.step("Abrir el planificador para un montaje propio", wrapper.locator("summary").first.click())
    editor = wrapper.get_by_test_id("fire-planner")
    equipment = ("kettle", "gas", "kamado", "ahumador", "pellets", "offset")[index(v) % 6]
    goal = "ahumar" if equipment in {"ahumador", "pellets", "offset"} else "asar"
    await v.step(f"Elegir {goal}", field(editor, "Objetivo de cocción").select_option(goal))
    await v.step(f"Elegir el equipo {equipment}", field(editor, "Equipo").select_option(equipment))
    hours = 1 + (index(v) % 5) if goal == "asar" else 5 + (index(v) % 6)
    duration = field(editor, "Horas de cocción")
    await v.step(f"Ingresar {hours} h de cocción", duration.fill(str(hours)))
    if mode(v) in {"comparador", "sistematico"}:
        c = (115 if goal == "ahumar" else 165) + index(v) % 12
        temperature = field(editor, "Temperatura de trabajo")
        await v.step(f"Anotar {c} °C de trabajo", temperature.fill(str(c)))
        await v.step("Abrir detalles para usar la escala del termómetro", editor.locator(".planner-customize summary").click())
        await v.step("Cambiar la unidad a °F sin retocar el calor", field(editor, "Unidad de temperatura").select_option("F"))
        after = await temperature.input_value()
        v.observe("Temperatura tras conversión", f"{c} °C → {after} °F")
        if not after or abs(float(after.replace(",", ".")) - (c * 1.8 + 32)) > 1:
            v.friction("cocina-cambio-unidad-cambia-el-ajuste", f"El campo pasó de {c} °C a {after} °F, no al equivalente esperado.")
    await v.step("Construir un plan local, sin guardarlo ni encender", btn(editor, "Construir plan de fuego").click())
    alert = editor.locator(".planner-validation")
    if await alert.is_visible():
        v.observe("Validación al construir sin verificación de montaje", await words(alert))
        return
    v.observe("Estado de construcción", await words(editor.get_by_role("status", name="Plan de fuego listo", exact=True)))
    v.observe("Presupuesto y reserva declarados", await words(editor.locator(".fire-fuel-estimate")))


async def print_plan(v):
    food = dish(v, 8)
    await v.go("carne")
    await choose(v, meat(v), food)
    await headcount(v, people(v, minimum=5))
    await v.step("Abrir receta desde la lista personalizada", btn(meat(v), "Ver receta").click())
    sheet = v.page.get_by_role("dialog", name=food[1], exact=True)
    personalize = sheet.get_by_role("region", name="Herramientas para esta receta", exact=True)
    v.observe("Cálculo en pantalla", await words(personalize))
    label = btn(sheet, "Imprimir receta base")
    if not await label.is_visible():
        v.friction("cocina-impresion-no-advierte-alcance", "El control no aclara que el cálculo actual no pasa al documento base.")
    else:
        await v.page.evaluate("() => { window.__panel500PrintCalls=0; window.print=()=>window.__panel500PrintCalls++; }")
        await v.step("Pedir impresión en vista de prueba, sin impresora", label.click())
        await v.page.wait_for_function("window.__panel500PrintCalls === 1")
    await v.step("Inspeccionar únicamente el contenido destinado a papel", v.page.emulate_media(media="print"))
    v.observe("Resumen de la receta base", await words(sheet.locator(".recipe-sheet-meta")))
    v.observe("Secciones impresas", " | ".join(await sheet.get_by_role("heading", level=3).all_inner_texts()))
    if await personalize.is_visible():
        v.friction("cocina-impresion-confunde-guia-y-compra", "La planeación personalizada sigue en el documento, aunque el rótulo dice receta base.")
    if mode(v) in {"sistematico", "comparador"} and not await personalize.is_visible():
        v.friction("cocina-compra-no-imprimible", "La ficha base no imprime la compra personalizada y el calculador ofrece Copiar lista, sin una impresión conjunta. Para una salida de papel del grupo se requiere otro paso fuera del portal.")
    await v.step("Regresar a la vista de pantalla", v.page.emulate_media(media="screen"))


TASKS = {fn.__name__: fn for fn in (interpret_recipe, recover_recipe, scale_event, cross_cook, compare_equipment, oven_fallback,
                                   compare_cuts, rescue_input, build_advanced, print_plan)}
SCENARIOS = {
    "interpret_recipe": ("Recetario y preparación", "Encontrar una receta conocida y confirmar qué debe vigilar antes de ponerla al fuego.", "Nombres mexicanos, orden del contenido, señales de cocción y seguridad; no interpretar una referencia como garantía."),
    "recover_recipe": ("Recetario y recuperación", "Buscar con sus propias palabras, incluso una receta no cubierta o una restricción, y recuperar una alternativa honesta.", "Resultados, sugerencias verificadas, vacío accionable y retorno del foco al campo."),
    "scale_event": ("Carne y lista de supermercado", "Ajustar invitados o guarniciones y sacar una lista que pueda llevar al supermercado.", "Crudo versus cocido, piezas enteras, ítems faltantes y recuperación cuando no funciona el portapapeles."),
    "cross_cook": ("Receta → compra → combustible", "Partir de la ficha, calcular el grupo y convertir ese contexto en un plan razonable de fuego.", "Traspaso de corte y comensales, alcance por tanda y continuidad del equipo en el avanzado."),
    "compare_equipment": ("Comparación de equipos", "Elegir entre los dos equipos disponibles sin confirmar un montaje que no conoce.", "Qué cambia entre briquetas, kg y m³, y cuándo una condición evita estimar el consumo."),
    "oven_fallback": ("Costillar de cerdo al horno", "Cocinar sin humo cuando falla el asador, conservando el método de horno hasta la ficha.", "Compatibilidad, diferencia entre búsqueda y variante confirmada, tiempo guiado sin falsa estimación eléctrica."),
    "compare_cuts": ("Cortes para un mismo evento", "Comparar dos proteínas para los mismos comensales y volver a la alternativa elegida.", "Estado restaurable, porción manual, decisiones con hueso y límite de un solo plato por lista."),
    "rescue_input": ("Recuperación del cálculo", "Corregir un número fuera de rango sin perder la receta ni tomar un estimado aislado por completo.", "Mensaje visible, respuesta al plegar, botones reactivables y paso claro para verificar al grupo."),
    "build_advanced": ("Editor de fuego avanzado", "Preparar una sesión de fuego propia, a veces utilizando otra unidad de termómetro.", "Compatibilidad, duración, temperatura de trabajo y tratamiento del equipo no verificado."),
    "print_plan": ("Impresión y cocina sin pantalla", "Conservar una receta legible en papel; distinguir el documento de la compra personalizada.", "Rótulo honesto, contenido que sí aparece al imprimir y utilidad fuera de línea."),
}
