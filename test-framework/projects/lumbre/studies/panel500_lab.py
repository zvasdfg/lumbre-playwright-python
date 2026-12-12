"""Parameterized local UI journeys for the 500-visit synthetic panel."""

import re
from urllib.parse import parse_qs, urlsplit

from playwright.async_api import expect

from .design_lab import _add, _card, _close_sheet, _lab, _pick, _reader, _save, _search, _status, _store


INGREDIENT_QUERIES = [
    ("chile de árbol", "chile árbol", "chile_arbol"),
    ("pimienta rosa", "pimienta rosa", "pimienta_rosa"),
    ("orégano", "oregano", "oregano_mexicano"),
    ("ajo en grano", "ajo granulado", "ajo_granulado"),
    ("azúcar mascabado", "azúcar morena", "azucar_morena"),
    ("pimentón ahumado", "paprika ahumada", "paprika_ahumada"),
    ("hongo shiitake", "shiitake", "shiitake_seco"),
    ("limón en polvo", "cáscara de limón", "cascara_limon"),
    ("sal kosher", "sal kosher", "sal_kosher"),
    ("chipotle", "chipotle", "chipotle_seco"),
]

TOPIC_QUERIES = [
    ("cómo acomodar las brasas", "distribucion carbon", 4),
    ("temperatura interna", "punto de coccion", 7),
    ("cómo limpiar parrilla", "limpieza mantenimiento", 9),
    ("cómo controlar llamaradas", "control flama", 10),
    ("comparar mezclas", "prueba sazonador", 24),
    ("grasa infiltrada", "marmoleo", 39),
    ("pollo muslo", "pollo pechuga", 49),
    ("como guardar sobras", "sobrantes", 74),
    ("que asar de verduras", "matriz vegetales", 105),
    ("quemada por fuera", "quemando por fuera", 79),
]


def _case(v, values):
    return values[v.profile['variant'] % len(values)]


def _mode(v):
    return v.profile['persona_mode']


async def _activate(v, label, control):
    await v.step(label, control.press("Enter") if _mode(v) == "sistematico" else control.click())


async def blend_search(v):
    lab = await _lab(v)
    query, fallback, key = _case(v, INGREDIENT_QUERIES)
    if _mode(v) in ("precavido", "sistematico"):
        query = fallback
    field = _search(lab)
    await v.step(f"Buscar «{query}» en la despensa", field.fill(query))
    marker = lab.locator(f'[data-ingredient-id="{key}"]')
    initial = await marker.count()
    counter = await lab.locator('.catalog-status').inner_text()
    if not initial and query != fallback:
        await v.step(f"Probar «{fallback}» como alternativa", field.fill(fallback))
    canonical = await marker.count()
    if not canonical:
        # Record if the published display label differs from the literal alternative.
        await v.step("Limpiar búsqueda para ir a la familia del ingrediente", field.fill(""))
    card, name = await _card(v, lab, key)
    v.observe("Búsqueda en despensa", f"«{query}»: {counter}; comprobado después: {name}.")
    if not initial and canonical:
        v.friction("blend-nombre-cotidiano", f"«{query}» no muestra {name}; «{fallback}» sí. Consulta inicial: {counter}.")
    if _mode(v) != "rapido":
        await _activate(v, f"Abrir ficha de {name}", card.get_by_role('button', name='Ficha', exact=True))
        dialog = v.page.get_by_role('dialog', name=name, exact=True)
        await expect(dialog).to_be_visible()
        v.observe("Qué aporta la ficha", (await dialog.locator('.ingredient-observation-legend').all_inner_texts() or [name])[0])
        await v.step("Regresar al catálogo", v.page.keyboard.press('Escape'))


async def blend_start(v):
    lab = await _lab(v)
    first, second = _case(v, [("flor_sal", "paprika_dulce"), ("sal_kosher", "ajo_granulado"),
                             ("sal_mar_gruesa", "pimienta_negra"), ("sal_colima", "chile_ancho"),
                             ("sal_kosher", "azucar_morena"), ("flor_sal", "sumac")])
    if _mode(v) in ("explorador", "comparador"):
        await v.step("Elegir el fuego para este ensayo", lab.get_by_label("Primero, el fuego", exact=True).select_option("indirecto"))
    _, name_a, qty_a = await _add(v, lab, first)
    _, name_b, qty_b = await _add(v, lab, second)
    amounts = [await qty_a.input_value(), await qty_b.input_value()]
    bench = lab.get_by_role('complementary', name="Tu mezcla")
    starter = await lab.get_by_role('button', name=re.compile(r'sugerir|recomendar proporci|balancear|cantidades base', re.I)).count()
    v.observe("Punto de partida tras elegir dos ingredientes", f"{name_a} y {name_b}; gramos {'vacíos' if not any(amounts) else amounts}; controles visibles de cantidades base: {starter}.")
    if not any(amounts) and not starter:
        v.friction("blend-sin-punto-de-partida", "La persona puede elegir ingredientes pero necesita traer cantidades propias. El editor no ofrece iniciar con una plantilla ni con cantidades base.")
    if _mode(v) != "rapido":
        await _activate(v, "Saltar al resumen de la mezcla", lab.get_by_role('button', name="Ver mi mezcla (2)", exact=True))
        v.observe("Ayuda junto a la mezcla", (await bench.get_by_text(re.compile(r"Borrador sin guardar|Escribe al menos 3 caracteres")).all_inner_texts())[:2])


async def blend_profile(v):
    lab = await _lab(v)
    first, second = _case(v, [("sal_kosher", "azucar_morena"), ("flor_sal", "azucar_morena"),
                             ("pimienta_negra", "azucar_morena"), ("paprika_dulce", "azucar_morena")])
    n = v.profile['variant']
    factor = 1 if _mode(v) in ("rapido", "precavido") else 2
    _, a, ca = await _add(v, lab, first, 8 + n % 6)
    _, b, cb = await _add(v, lab, second, 3 + n % 5)
    radar = lab.locator('.lab-radar')
    direct_note = lab.get_by_text(re.compile("La mezcla contiene endulzante"))
    v.observe("Ajuste inicial en directo", f"{a} + {b}; aviso de endulzante visible: {await direct_note.is_visible()}.")
    before = await radar.locator('svg title').text_content()
    if factor > 1:
        await v.step("Duplicar la cantidad del componente base", ca.fill(str((8 + n % 6) * factor)))
        await v.step("Duplicar el endulzante para conservar proporción", cb.fill(str((3 + n % 5) * factor)))
    else:
        await v.step("Reducir el endulzante para una mezcla distinta", cb.fill('1'))
    after = await radar.locator('svg title').text_content()
    await v.step("Comparar la advertencia en fuego indirecto", lab.get_by_label('Primero, el fuego').select_option('indirecto'))
    v.observe("Perfil y límites declarados", f"{before} → {after}; aviso directo en indirecto: {await direct_note.is_visible()}. {await radar.locator('small').inner_text()}")
    if await direct_note.is_visible():
        v.friction("blend-aviso-fuego-inconsistente", "El aviso específico de cocción directa permanece tras cambiar a indirecto.")


async def blend_variant(v):
    lab = await _lab(v)
    n = v.profile['variant']
    first, second = _case(v, [("flor_sal", "pimienta_negra"), ("sal_colima", "paprika_dulce"),
                             ("sal_kosher", "ajo_granulado"), ("sal_mar_gruesa", "chile_ancho")])
    await _add(v, lab, first, 6 + n % 10)
    _, name, _ = await _add(v, lab, second, 3 + n % 5)
    alias = f"Ensayo {v.profile['id']}"
    sheet = await _store(v, lab, alias)
    v.observe("Ficha guardada", await sheet.get_by_role('region', name="Cantidades para preparar tu mezcla").inner_text())
    await _close_sheet(v, sheet)
    if _mode(v) in ("comparador", "explorador"):
        await _activate(v, "Crear una variante para no sobrescribir la base", lab.get_by_role('button', name="Crear variante", exact=True))
        qty = lab.get_by_role('spinbutton', name=f"Gramos de {name}", exact=True)
        await v.step("Aumentar un solo ingrediente", qty.fill(str(4 + n % 5)))
        await v.step("Guardar la segunda mezcla", _save(lab).click())
        await _close_sheet(v, sheet)
        v.observe("Convivencia de base y variante", await lab.get_by_test_id('session-blends').get_by_role('heading').all_inner_texts())
    elif _mode(v) == "precavido":
        await _activate(v, "Eliminar solo el ensayo ficticio", lab.get_by_role('button', name=f"Eliminar blend {alias}", exact=True))
        await _activate(v, "Recuperar el ensayo", lab.get_by_role('button', name="Deshacer eliminación", exact=True))
    else:
        await v.step("Recargar la pestaña tras guardar", v.page.reload(wait_until='domcontentloaded'))
        await expect(lab.get_by_label('Primero, el fuego')).to_be_visible()
    retained = lab.get_by_test_id('session-blends').get_by_role('heading', name=alias, exact=True)
    if not await retained.is_visible():
        v.friction("blend-base-perdida", f"No aparece la ficha {alias} después de probar continuidad.")


async def almanac_topics(v):
    reader, _ = await _reader(v)
    query, canonical, document = _case(v, TOPIC_QUERIES)
    if _mode(v) in ("precavido", "sistematico"):
        query = canonical
    await _activate(v, "Abrir la búsqueda de láminas", reader.get_by_role('button', name="Buscar lámina", exact=True))
    field = reader.get_by_role('searchbox', name="Buscar por número, título o tema")
    search = reader.get_by_role('search', name="Índice del Almanaque")
    match = search.get_by_role('button', name=re.compile(rf'^{document:03} ·'))
    await v.step(f"Escribir «{query}»", field.fill(query))
    initial = await match.count()
    count = await search.get_by_role('status').inner_text()
    if not initial and query != canonical:
        await v.step(f"Volver a probar con «{canonical}»", field.fill(canonical))
    canonical_match = await match.count()
    if canonical_match:
        await _activate(v, "Abrir la lámina temática localizada", match)
    else:
        await _activate(v, "Cerrar el buscador para usar el índice", reader.get_by_role('button', name="Buscar lámina", exact=True))
        await _pick(v, reader, document)
    v.observe("Consulta real y documento encontrado", f"«{query}»: {count}; documento útil inicial: {bool(initial)}; {(await _status(reader).inner_text()).strip()}.")
    if not initial and canonical_match:
        v.friction("almanaque-sinonimos-usuario", f"La consulta «{query}» no recuperó la lámina {document:03}; sí aparece con «{canonical}».")


async def almanac_read(v):
    reader, _ = await _reader(v)
    document = _case(v, [4, 24, 74, 7, 49, 50, 52, 58, 79, 101])
    await _pick(v, reader, document)
    text_mode = reader.get_by_role('button', name="Leer como texto", exact=True)
    note = reader.get_by_label('Nota editorial', exact=True)
    art = reader.get_by_test_id('almanac-page').get_by_role('img')
    available = await text_mode.is_visible()
    image_loaded = await art.evaluate('e => new Promise(resolve => { if (e.complete) return resolve(e.naturalWidth); e.addEventListener("load", () => resolve(e.naturalWidth), {once:true}); e.addEventListener("error", () => resolve(0), {once:true}); setTimeout(() => resolve(e.naturalWidth), 2200); })')
    v.observe("Equivalente legible y contenido cargado", f"{(await _status(reader).inner_text()).strip()}; alternativa en texto: {available}; ancho natural de imagen: {image_loaded}px; {await note.inner_text()}")
    if available:
        await _activate(v, "Leer sin depender de la imagen", text_mode)
        reading = reader.get_by_role('region', name="Área de lectura del Almanaque")
        v.observe("Capítulos en texto accesible", await reading.get_by_role('heading').all_inner_texts())
    else:
        v.friction("almanaque-texto-parcial", f"El documento {document:03} sigue siendo una imagen sin transcripción de su contenido. Sí muestra una nota editorial independiente.")
        if _mode(v) != "rapido":
            await _activate(v, "Ampliar para intentar leer el arte original", reader.get_by_role('button', name="Ampliar para leer"))


async def almanac_zoom(v):
    reader, _ = await _reader(v)
    document = _case(v, [4, 7, 9, 10, 24, 31, 39, 49, 52, 58, 74, 79, 101])
    await _pick(v, reader, document)
    await _activate(v, "Ampliar la lámina para leer sus detalles", reader.get_by_role('button', name="Ampliar para leer"))
    current = await _status(reader).inner_text()
    reading = reader.get_by_role('region', name="Área de lectura del Almanaque")
    geom = await reading.evaluate('e=>({frame:e.clientWidth, image:e.scrollWidth, focus:e===document.activeElement})')
    if _mode(v) in ("sistematico", "precavido"):
        await v.step("Navegar horizontalmente con una flecha sin salir de la lectura", v.page.keyboard.press('ArrowRight'))
        if current != await _status(reader).inner_text():
            v.friction("almanaque-zoom-tecla-cambia-doc", "En zoom, una flecha horizontal cambió la lámina en vez de recorrerla.")
    await _activate(v, "Avanzar al siguiente documento sin cambiar el zoom", reader.get_by_role('button', name="Página siguiente"))
    await expect(_status(reader)).to_contain_text(f"DOC. {document + 1:03}")
    retained = await reader.get_by_role('button', name="Ajustar página").is_visible()
    v.observe("Lectura con zoom al avanzar", f"Marco {geom['frame']}px, área desplazable {geom['image']}px, foco inicial en lector {geom['focus']}; zoom conservado: {retained}.")
    if not retained:
        v.friction("almanaque-zoom-se-pierde", "El lector vuelve a Ajuste de página al avanzar, antes de que el usuario lo solicite.")


async def almanac_share(v):
    reader, trigger = await _reader(v)
    document = _case(v, [4, 9, 24, 31, 49, 58, 74, 101, 105])
    await _pick(v, reader, document)
    clipboard_allowed = _mode(v) in ("rapido", "sistematico")
    await v.page.evaluate("""allow => Object.defineProperty(navigator, 'clipboard', {
        configurable:true, value:{writeText: async link => {
            if (!allow) throw new Error('Clipboard blocked for panel scenario');
            window.__panelShare = link;
        }}
    })""", clipboard_allowed)
    await _activate(v, "Copiar el enlace de la lámina seleccionada", reader.get_by_role('button', name="Copiar enlace de esta lámina", exact=True))
    if clipboard_allowed:
        await expect(reader.get_by_text('Enlace copiado.', exact=True)).to_be_visible()
        dest = await v.page.evaluate('window.__panelShare')
    else:
        manual = reader.get_by_role('textbox', name="No se pudo copiar automáticamente. Copia este enlace:")
        await expect(manual).to_be_focused()
        dest = await manual.input_value()
    target = urlsplit(dest)
    if target.netloc != urlsplit(v.page.url).netloc or parse_qs(target.query).get('lamina') != [f'{document:03}']:
        v.friction("almanaque-enlace-impreciso", "El vínculo copiado no identifica la lámina local exacta.")
        return
    if _mode(v) == "precavido":
        await v.step("Cerrar y regresar al portal", v.page.keyboard.press('Escape'))
        await _activate(v, "Volver a abrir el lector en la misma sesión", trigger)
        await expect(_status(reader)).to_contain_text(f'DOC. {document:03}')
    await v.step("Abrir el vínculo guardado en el portal local", v.page.goto(dest, wait_until='domcontentloaded'))
    await expect(_status(reader)).to_contain_text(f'DOC. {document:03}')
    v.observe("Portabilidad de una lámina", f"DOC. {document:03}; {'portapapeles disponible' if clipboard_allowed else 'copia manual con foco'}; el enlace volvió a abrir la misma lámina.")


TASKS = {fn.__name__: fn for fn in (blend_search, blend_start, blend_profile, blend_variant,
                                  almanac_topics, almanac_read, almanac_zoom, almanac_share)}

SCENARIOS = {
    'blend_search': ('Blend Creator', 'Encontrar un ingrediente por el nombre que usa al comprarlo, antes de considerarlo para una mezcla.', 'Lenguaje regional; claridad de las fichas y filtros.'),
    'blend_start': ('Blend Creator', 'Armar una primera mezcla a partir de dos productos disponibles en casa.', 'Carga mental y punto de partida para alguien sin receta memorizada.'),
    'blend_profile': ('Blend Creator', 'Revisar el balance al cambiar la cantidad de un componente o el tipo de fuego.', 'Claridad de la escala sensorial y advertencias que dependen de la técnica.'),
    'blend_variant': ('Blend Creator', 'Guardar o retomar un ensayo sin perder la fórmula original ni confundirla con un producto validado.', 'Continuidad, precisión y trazabilidad de pruebas caseras.'),
    'almanac_topics': ('Almanaque', 'Resolver una duda concreta de parrilla sin conocer el número de la página.', 'Descubrimiento por intención, jerga y pertinencia inmediata.'),
    'almanac_read': ('Almanaque', 'Consultar una instrucción visual y su alternativa desde una pantalla o método de lectura diferente.', 'Legibilidad, identidad editorial, acceso equivalente y avisos de seguridad.'),
    'almanac_zoom': ('Almanaque', 'Ampliar una nota técnica y pasar a una referencia vecina sin perder el modo de lectura.', 'Controles táctiles, foco, desplazamiento e interferencia de teclado.'),
    'almanac_share': ('Almanaque', 'Enviar o retomar el documento exacto sin necesidad de explicar su número ni pedir acceso al destinatario.', 'Portabilidad, retorno al contexto y degradación si el portapapeles falla.'),
}
