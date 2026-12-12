"""Navigation, responsive and accessibility probes for fictional UX reviewers."""

from playwright.async_api import expect


def drawer(page):
    return page.locator(".mobile-nav")


def base(page):
    return page.url.split("#", 1)[0]


async def box(locator):
    await expect(locator).to_be_visible()
    b = await locator.bounding_box()
    return {key: round(val) for key, val in b.items()}


async def footer_link(v, section):
    await v.step(f"Saltar desde el pie a {section}", v.page.locator(f'footer a[href="#{section}"]').click())
    await v.page.wait_for_url(f"**/#{section}")


async def initial_fold(v):
    p = v.page
    first = p.locator("#tienda .product-store-link").first
    viewport = p.viewport_size
    controls = p.locator("#tienda .product-store-link")
    above = await controls.evaluate_all("links => links.filter(a=>{const r=a.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}).length")
    await v.step("Deslizar una tarjeta para localizar el siguiente producto", p.locator("#tienda .product-card").nth(1).scroll_into_view_if_needed())
    v.observe("Tienda al primer pantallazo", f"{above} de {await controls.count()} compras completas eran visibles a {viewport['height']} px. El primer enlace describe el producto: {(await first.get_attribute('aria-label'))}.")
    v.recommend("Ver un producto enseguida me orienta, pero no leo eso como vista del catálogo entero.", "Mantener la tienda arriba; probar un enlace breve que lleve a los cuatro productos, sin duplicar ‘Comprar’." )


async def shortcuts(v):
    p = v.page
    nav = p.get_by_role("navigation", name="Herramientas de Lumbre", exact=True)
    names = await nav.get_by_role("link").all_inner_texts()
    await v.step("Elegir Combustible desde el atajo de la portada, sin abrir Menú", nav.get_by_role("link", name="Calculador de combustible").click())
    await p.wait_for_url("**/#planificador")
    v.observe("Etiquetas y destino", f"{', '.join(names)}. Se enfocó «{await p.evaluate('document.activeElement.id')}».")
    v.recommend("Con una sola acción llego al calculador sin dejar la tienda como prioridad inicial.", "Conservar los cuatro atajos en móvil y medir el primer salto antes de moverlos abajo.")


async def footer_jump(v):
    p = v.page
    await v.step("Desplazarse hasta el final después de leer Método", p.locator("footer").scroll_into_view_if_needed())
    await footer_link(v, "carne")
    await expect(p.locator("#carne")).to_be_focused()
    v.observe("Regreso útil", "El pie conserva una entrada al calculador; al activarla el foco pasa a la sección.")
    v.recommend("Desde el fondo aprovecho el pie; no necesito buscar otra vez el menú superior.", "Mantener el pie como segundo acceso, no repetir otro bloque idéntico inmediatamente antes.")


async def direct_menu(v):
    p = v.page
    await v.step("Abrir el menú tras entrar por un vínculo directo a combustible", drawer(p).locator("summary").click())
    selected = drawer(p).locator('a[aria-current="location"]')
    await expect(selected).to_have_attribute("href", "#planificador")
    title = await selected.inner_text()
    await v.step("Volver desde el menú al Recetario", drawer(p).get_by_role("link", name="Recetario").click())
    await expect(drawer(p)).not_to_have_attribute("open", "")
    v.observe("Orientación tras enlace directo", f"El menú señala {title} y se cierra al elegir otra sección.")
    v.recommend("Valoro que un enlace directo no me deje sin ubicación en el menú.", "Usar la misma etiqueta del destino en accesos compartidos y navegación.")


async def skip(v):
    p = v.page
    await v.step("Recorrer el primer Tab desde el documento recién cargado", p.keyboard.press("Tab"))
    await expect(p.get_by_role("link", name="Saltar al contenido")).to_be_focused()
    await v.step("Activar el salto con Enter", p.keyboard.press("Enter"))
    await expect(p.locator("#tienda")).to_be_focused()
    await v.step("Dar Tab desde el inicio del contenido", p.keyboard.press("Tab"))
    v.observe("Secuencia de foco", f"El salto enfocó Tienda; el siguiente control fue {await p.evaluate('document.activeElement.getAttribute("aria-label") || document.activeElement.textContent.trim()')}.")
    v.recommend("Puedo evitar el encabezado sin usar un ratón y empezar en contenido.", "Conservar este contrato al cambiar el orden de Tienda o introducir nuevos accesos al principio.")


async def escape_menu(v):
    p = v.page
    summary = drawer(p).locator("summary")
    await v.step("Enfocar Menú y abrirlo con teclado", summary.press("Enter"))
    await expect(drawer(p)).to_have_attribute("open", "")
    await v.step("Recorrer dos destinos y cancelar con Escape", p.keyboard.press("Tab"))
    await p.keyboard.press("Tab")
    await p.keyboard.press("Escape")
    await expect(summary).to_be_focused()
    v.observe("Salida del menú", f"Abierto: {await drawer(p).get_attribute('open') is not None}; foco volvió a {await summary.inner_text()}.")
    v.recommend("Cerrar un menú debería devolverme a donde empecé, no arriba sin saber qué pasó.", "Mantener Escape y probarlo en cada vista estrecha, no sólo con un toque fuera.")


async def history(v):
    p = v.page
    await v.go("recetas")
    await v.go("carne")
    await v.step("Usar Atrás del navegador, no un control del portal", p.go_back(wait_until="domcontentloaded"))
    await p.wait_for_url("**/#recetas")
    await v.step("Usar Adelante del navegador", p.go_forward(wait_until="domcontentloaded"))
    await p.wait_for_url("**/#carne")
    v.observe("Historial de secciones", "Atrás regresó a #recetas y Adelante a #carne sin recargar la aplicación.")
    v.recommend("Mi gesto Atrás conserva la navegación por módulos.", "Mantener entradas de historial separadas para secciones; no crear otra para cada pequeño cambio de estilo.")


async def legacy(v):
    p = v.page
    await v.step("Abrir un vínculo antiguo a Presentación", p.goto(base(p) + "#presentacion"))
    await expect(p.locator("#metodo")).to_be_focused()
    v.observe("Destino de un vínculo guardado", "#presentacion siguió apuntando a Método y dejó el foco en la sección actual.")
    v.recommend("El vínculo anterior sigue siendo útil aunque haya cambiado el nombre de la sección.", "Mantener aliases ya publicados y destacar sus equivalentes en pruebas de navegación.")


async def unknown_anchor(v):
    p = v.page
    await v.step("Abrir un vínculo con un ancla inexistente", p.goto(base(p) + "#recetariio"))
    h1 = p.locator("#tienda h1")
    await expect(h1).to_be_in_viewport()
    notice = await p.get_by_text("No encontramos la sección de ese enlace.", exact=False).is_visible()
    v.observe("Llegada con ancla inválida", f"URL: #{p.url.split('#')[-1]}; vista: {await h1.inner_text()}; aviso de destino: {notice}.")
    if not notice:
        v.friction("ancla-invalida-sin-ayuda", "Un marcador inválido deja la URL incorrecta, abre Tienda y no indica cómo recuperar el destino pedido.")
    v.recommend("Si un enlace ya no existe, no quiero suponer que sí abrió la sección que buscaba.", "Para anclas propias desconocidas, mostrar un aviso discreto con acceso a secciones o normalizar la URL sin romper enlaces válidos.")


async def tablet_at_850(v):
    p = v.page
    await v.step("Inspeccionar el menú a 850 px", drawer(p).locator("summary").click())
    at = await drawer(p).get_attribute("open") is not None
    await v.step("Ampliar un píxel hasta el breakpoint de escritorio", p.set_viewport_size({"width": 851, "height": 740}))
    nav = p.get_by_role("navigation", name="Navegación principal", exact=True)
    await expect(nav).to_be_visible()
    width = await p.evaluate("document.documentElement.scrollWidth")
    await v.step("Abrir Método en el encabezado horizontal", nav.get_by_role("link", name="Método").click())
    await p.wait_for_url("**/#metodo")
    v.observe("Cambio de navegación a 850/851", f"Menú abierto a 850: {at}; página a 851: {width} px. Método abrió en el modo horizontal.")
    v.recommend("La navegación cambia de forma sin perder los destinos en el ancho limítrofe.", "Conservar un caso justo a cada lado del punto de quiebre cuando se cambien etiquetas o se agregue una herramienta.")


async def keyboard_reflow(v):
    p = v.page
    await v.step("Reducir el espacio disponible como aproximación de reflujo", p.set_viewport_size({"width": 360, "height": 800}))
    await v.step("Abrir el menú de la ventana reducida", drawer(p).locator("summary").click())
    await v.step("Seleccionar el calculador de carne en el menú", drawer(p).get_by_role("link", name="Calculador de carne").click())
    await p.wait_for_url("**/#carne")
    card = await box(p.locator(".meat-inputs"))
    hscroll = await p.evaluate("document.documentElement.scrollWidth - innerWidth")
    v.observe("Reflujo del formulario", f"Espacio del formulario: {card['width']} px; diferencia horizontal de página: {hscroll} px. Se midió un viewport estrecho, no zoom real del SO.")
    if hscroll > 0:
        v.friction("reflujo-horizontal", f"El formulario requirió {hscroll} px adicionales horizontalmente.")
    v.recommend("Prefiero que algún texto ocupe dos líneas antes que mover el formulario de lado a lado.", "Mantener reflujo de campos y etiquetas al aumentar tamaño de letra; probar además zoom real con usuarios.")


async def forced_colors(v):
    p = v.page
    await v.step("Enfocar por teclado la acción de comprar con colores forzados", p.locator("#tienda .product-card-open").first.press("Tab"))
    element = p.locator("#tienda .product-store-link").first
    await expect(element).to_be_focused()
    metrics = await element.evaluate("e=>({ forced:matchMedia('(forced-colors:active)').matches, border:getComputedStyle(e).borderTopWidth, fg:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor})")
    v.observe("Estilo en alto contraste simulado", f"{metrics}. Se verificó CSS presentado, no lectura humana.")
    v.recommend("Aunque el sistema no conserve el rojo, necesito que el botón siga teniendo una forma distinguible.", "No forzar una paleta sobre preferencias del sistema; mantener borde, etiqueta y foco como señales independientes.")


async def modal_tab(v):
    p = v.page
    card = p.locator(".product-card-open").first
    await v.step("Abrir la ficha de producto únicamente con teclado", card.press("Enter"))
    modal = p.get_by_role("dialog")
    await expect(modal).to_be_visible()
    escaped = []
    for _ in range(10):
        await v.step("Avanzar un Tab con la ficha abierta", p.keyboard.press("Tab"))
        if await p.evaluate("Boolean(document.activeElement.closest('main'))"):
            escaped.append(await p.evaluate("document.activeElement.tagName"))
    await v.step("Cerrar la ficha con Escape", p.keyboard.press("Escape"))
    await expect(card).to_be_focused()
    v.observe("Foco de modalidad", f"10 Tabs; controles del portal alcanzados detrás del diálogo: {len(escaped)}. Escape volvió a la tarjeta.")
    if escaped:
        v.friction("modal-foco-escapa", "Se pudo enfocar contenido bajo la ficha durante la secuencia de Tab.")
    v.recommend("En una ficha larga quiero seguir en la ficha y volver al disparador al terminar.", "Conservar modalidad nativa y retorno de foco al editar las fichas.")


async def purchase_focus(v):
    p = v.page
    product = p.locator("#tienda .product-card").first
    await v.step("Llegar a Comprar con Tab, sin abrir la tienda", product.locator(".product-card-open").press("Tab"))
    cta = product.locator(".product-store-link")
    await expect(cta).to_be_focused()
    styles = await cta.evaluate("e=>[getComputedStyle(e).outlineColor,getComputedStyle(e).outlineWidth,e.matches(':focus-visible')]")
    v.observe("Indicador de compra por teclado", f"Color, ancho, visibilidad: {styles}.")
    v.recommend("El contorno oscuro en fondo claro ahora sí me permite saber que estoy en Comprar.", "Guardar este caso como regresión y evitar `outline: currentColor` cuando el texto blanco quede sobre fondo blanco fuera del botón.")


async def almanac_escape(v):
    p = v.page
    trigger = p.locator(".header-almanac button.almanac-trigger")
    await v.step("Entrar al lector desde el encabezado, con Space", trigger.press("Space"))
    await expect(p.get_by_role("dialog", name="Almanaque de fuego")).to_be_visible()
    await v.step("Salir antes de elegir una página", p.keyboard.press("Escape"))
    await expect(trigger).to_be_focused()
    await v.go("recetas")
    v.observe("Lectura exploratoria y salida", "El foco volvió al disparador del encabezado tras la carga diferida; la navegación al Recetario siguió operable.")
    v.recommend("Si el lector no era lo que quería, Escape debe devolver control de inmediato.", "Mantener la vuelta al disparador externo cuando se reemplace un componente diferido.")


async def reduced_motion(v):
    p = v.page
    await v.step("Abrir el lector con movimiento reducido habilitado", p.locator(".header-almanac .almanac-trigger").click())
    reader = p.get_by_role("dialog", name="Almanaque de fuego")
    await v.step("Pasar de portada a lámina", reader.get_by_role("button", name="Página siguiente", exact=True).click())
    await expect(reader.get_by_test_id("almanac-page-status")).to_contain_text("DOC.")
    animation = await reader.get_by_test_id("almanac-page").evaluate("e=>getComputedStyle(e).animationName")
    v.observe("Transición en movimiento reducido", animation)
    if animation != "none":
        v.friction("movimiento-no-respetado", f"El lector conserva la animación {animation}.")
    v.recommend("Quiero leer sin que una animación de cambio de página sea obligatoria.", "Mantener el cambio directo en el lector y aplicar la misma preferencia a mejoras de navegación futuras.")


async def type_and_units(v):
    p = v.page
    await v.go("planificador")
    values = p.locator(".quick-fire-output .quick-fire-facts dt")
    await expect(values.first).to_be_visible()
    fields = await values.evaluate_all("nodes=>nodes.map(e=>[e.textContent,getComputedStyle(e).fontSize])")
    await v.step("Abrir el detalle de supuestos para comprobar jerarquía", p.locator(".quick-fire-details > summary").click())
    v.observe("Tipografía de etiquetas y unidades", fields)
    v.recommend("Me orientan mejor etiquetas y unidades en su propia línea que una cifra suelta.", "Conservar método, temperatura de equipo y duración como datos independientes; medir legibilidad física de la letra secundaria a distancia de cocina.")


async def orientation(v):
    p = v.page
    menu = drawer(p)
    await v.step("Abrir el menú en vertical", menu.locator("summary").click())
    await v.step("Girar a una vista horizontal que cruza a escritorio", p.set_viewport_size({"width": 932, "height": 430}))
    await expect(p.get_by_role("navigation", name="Navegación principal", exact=True)).to_be_visible()
    await v.step("Volver a vertical sin querer reabrir el menú", p.set_viewport_size({"width": 390, "height": 844}))
    leftover = await menu.get_attribute("open") is not None
    v.observe("Estado al volver al ancho móvil", "El menú reapareció abierto." if leftover else "El menú quedó cerrado.")
    if leftover:
        v.friction("menu-reaparece-rotacion", "Tras vertical → escritorio horizontal → vertical, el menú conservó `open` y volvió a cubrir el inicio.")
    v.recommend("Al volver a vertical no quiero que reaparezca un menú ya cerrado por el cambio de modo.",
                "Cerrar el menú al pasar a escritorio." if leftover else "Conservar el cierre al cambiar de orientación como prueba de regresión.")


async def structure(v):
    p = v.page
    await v.go("metodo")
    elements = await p.locator("main > section").evaluate_all("sections=>sections.map(e=>[e.id,e.getAttribute('aria-label') || e.getAttribute('aria-labelledby')])")
    h1 = await p.locator("h1").all_inner_texts()
    v.observe("Mapa del documento", f"H1: {h1}. Etiquetas por sección: {elements}.")
    unlabeled = [section for section, label in elements if not label]
    if unlabeled:
        v.friction("seccion-sin-etiqueta", f"Secciones sin etiqueta programática: {unlabeled}.")
    v.recommend("El mapa de secciones debería orientarme aunque no pueda usar su orden visual.", "Mantener nombres de región estables y comprobarlos con navegación por regiones en lectores de pantalla reales.")


async def home_logo(v):
    p = v.page
    await v.go("recetas")
    await v.step("Volver al inicio desde el logotipo", p.get_by_role("link", name="Lumbre, inicio").click())
    await p.wait_for_url("**/#inicio")
    await expect(p.locator("main#inicio")).to_be_focused()
    await expect(p.locator("#tienda h1")).to_be_in_viewport()
    v.observe("Marca como regreso", "El logotipo se llama «Lumbre, inicio»; enfoca el inicio del portal y deja visible Tienda, sin salir del sitio.")
    v.recommend("Es cómodo que la marca me regrese al comienzo sin perder el sitio en el que estaba.", "No convertir el logo del portal en salida silenciosa; mantener Tiendanube sólo en acciones de compra.")


async def same_red(v):
    p = v.page
    card = p.get_by_test_id("product-card").first
    await v.step("Examinar y enfocar la ficha antes de considerar comprar", card.locator(".product-card-open").focus())
    dims = await card.evaluate("e=>['.product-visual-label','.product-store-link'].map(s=>{const n=e.querySelector(s);return [n.textContent.trim(),getComputedStyle(n).backgroundColor,Math.round(n.getBoundingClientRect().width)];})")
    v.observe("Jerarquía de dos acciones en tarjeta", dims)
    v.recommend("El rojo hace visibles las dos acciones; su posición y etiqueta todavía diferencian consultar de comprar.", "Mantener Comprar en su propio renglón y no depender solamente del color para decidir qué acción es principal.")


async def link_positions(v):
    p = v.page
    await v.go("metodo")
    elems = await p.locator("footer a[href]").evaluate_all("links=>links.map(e=>[e.textContent,getComputedStyle(e).textDecorationLine,Math.round(e.getBoundingClientRect().height)])")
    await footer_link(v, "recetas")
    v.observe("Navegación de pie vs botón de acción", elems)
    v.recommend("Un enlace subrayado con destino claro no necesita otro botón rojo.", "Mantener las referencias y los saltos del pie como enlaces, con un foco distinguible al usar teclado.")


async def bottom_state(v):
    p = v.page
    await v.step("Desplazar la página hacia el pie", p.locator("footer").scroll_into_view_if_needed())
    await expect(p.locator("footer")).to_be_in_viewport()
    anchors = await p.locator("footer nav a").evaluate_all("a=>a.map(x=>x.getAttribute('href'))")
    await v.step("Abrir Blend Creator desde el pie con Enter", p.locator('footer a[href="#laboratorio"]').press("Enter"))
    await p.wait_for_url("**/#laboratorio")
    await expect(p.get_by_label("Primero, el fuego")).to_be_visible()
    v.observe("Entrada a módulo diferido desde abajo", f"Pie: {anchors}. Blend Creator terminó de cargar y presentó sus controles.")
    v.recommend("Desde el pie me interesa que el salto abra la herramienta, no un rompecabezas de cargas.", "Conservar espacio de carga y anunciar fallas en el destino, sin desplazar a la persona a otra sección.")


async def button_regions(v):
    p = v.page
    await v.go("recetas")
    search = p.get_by_role("textbox", name="Buscar recetas", exact=True)
    await v.step("Escribir con el control de limpieza inicialmente inactivo", search.fill("chorizo unavailable fricción"))
    clear = p.get_by_role("button", name="Limpiar búsqueda", exact=True)
    active = await box(clear)
    await v.step("Limpiar con Enter y continuar escribiendo", clear.press("Enter"))
    await expect(search).to_be_focused()
    bg = await clear.evaluate("e=>getComputedStyle(e).backgroundColor")
    v.observe("Control activo e inactivo", f"Objetivo activo: {active['width']} × {active['height']} px. Tras limpiar queda desactivado, con fondo {bg}; se devolvió el foco al campo.")
    v.recommend("El color ayuda si está acompañado por el estado real y el foco vuelve al campo.", "Conservar controles desactivados reconocibles y devolver foco a la acción siguiente natural.")


async def share_product_address(v):
    p = v.page
    card = p.get_by_test_id("product-card").nth(1)
    await v.step("Abrir la segunda ficha para intentar retomar exactamente ese producto", card.locator(".product-card-open").click())
    modal = p.get_by_role("dialog")
    title = await modal.get_by_role("heading", level=2).inner_text()
    address = p.url
    await v.step("Recargar la misma dirección local", p.reload(wait_until="domcontentloaded"))
    await expect(p.locator("[data-app-ready=true]")).to_be_visible()
    try:
        await expect(modal.get_by_role("heading", name=title, level=2, exact=True)).to_be_visible(timeout=4000)
        reopened = True
    except AssertionError:
        reopened = False
    v.observe("Dirección de la ficha", f"Se abrió «{title}». Dirección: {address}. Ficha reabierta al recargar: {reopened}.")
    if not reopened:
        v.friction("ficha-no-compartible", "La dirección del portal no representa el producto abierto y no recupera su ficha tras recargar.")
    v.recommend("Si se la mando a otra persona, quiero compartir este sazonador exacto con su información, no enviarla a la portada.", "Probar enlaces profundos estables por SKU antes de añadir más navegación; distinguirlos del enlace de compra externo.")


def review(name, years, specialty, viewport, scenario, focus, run, **extra):
    return dict(name=name, years=years, specialty=specialty, viewport=viewport, scenario=scenario, focus=focus, run=run, **extra)


CASES = [
    review("Amanda Nájera", 8, "Diseño móvil de comercio", (320, 568), "Revisar cuánto del catálogo queda visible al abrir la portada en la fila del súper.", "Primera pantalla", initial_fold),
    review("Kevin Arellano", 3, "Diseño de interacción móvil", (375, 667), "Encontrar combustible sin usar el menú escondido ni bajar por las tarjetas.", "Atajos móviles", shortcuts),
    review("Clara Vázquez", 16, "Arquitectura de información", (1440, 900), "Regresar desde el pie a una herramienta tras leer la presentación editorial.", "Navegación del pie", footer_jump),
    review("Irene Trejo", 6, "Diseño de producto para marketplaces", (390, 844), "Llegar desde una recomendación que enlaza al calculador y consultar en qué módulo quedó.", "Ubicación en menú móvil", direct_menu, start="#planificador", entry="deep"),
    review("Sergio Montes", 11, "Accesibilidad y teclado", (1280, 800), "Iniciar la visita sin ratón y saltar los controles repetidos del encabezado.", "Enlace de salto", skip, mode="sólo teclado"),
    review("Elvira López", 5, "Sistemas de interacción accesibles", (320, 640), "Abrir el menú de la vista estrecha y deshacerlo después de recorrer dos enlaces.", "Cancelar menú con Escape", escape_menu, mode="sólo teclado"),
    review("Darío Villalobos", 9, "Navegación y modelos mentales", (1024, 768), "Visitar recetas y carne; comprobar Atrás y Adelante propios del navegador.", "Historial de secciones", history, browser="firefox"),
    review("Nora Villaseñor", 19, "Migraciones y contenido web", (768, 1024), "Abrir un marcador publicado antes de que Presentación se llamara Método.", "Alias histórico válido", legacy),
    review("Ignacio Mena", 7, "Diseño de recuperación y errores", (390, 844), "Abrir un enlace mal escrito y ver si se entiende por qué no aparece el recetario.", "Error de enlace profundo", unknown_anchor),
    review("Alba Pineda", 12, "Diseño responsive", (850, 740), "Poner la ventana justo al borde entre menú móvil y escritorio y activar un destino.", "Punto de quiebre", tablet_at_850),
    review("Martha Rosas", 14, "Accesibilidad de baja visión", (1280, 800), "Simular espacio estrecho de lectura y revisar el reflujo del calculador de carne.", "Reflujo, no zoom clínico", keyboard_reflow, mode="ventana estrecha"),
    review("Valentín Ochoa", 10, "Sistemas visuales en alto contraste", (1440, 900), "Inspeccionar la forma de Comprar cuando el sistema fuerza sus propios colores.", "Colores forzados", forced_colors, forced_colors="active", mode="alto contraste simulado"),
    review("Teresa Figueroa", 9, "Diseño de diálogos y overlays", (1440, 900), "Abrir por teclado y hacer diez Tabs antes de cerrar para comprobar modalidad.", "Foco y modalidad", modal_tab, mode="sólo teclado"),
    review("Mario Santillán", 4, "Diseño visual accesible", (768, 1024), "Llegar a Comprar con Tab sin activar una salida de la tienda.", "Foco de comprar", purchase_focus, mode="sólo teclado"),
    review("Ana Paula Millán", 8, "Accesibilidad en catálogos editoriales", (1440, 900), "Abrir el lector por curiosidad y salir con Escape para continuar por el encabezado.", "Salida del Almanaque", almanac_escape, mode="apertura y cierre por teclado"),
    review("Leo Zamudio", 6, "Diseño de movimiento", (430, 932), "Pasar página con movimiento reducido en la configuración del navegador.", "Preferencia de movimiento", reduced_motion, reduced_motion="reduce", mode="movimiento reducido"),
    review("Luz Marina Cota", 15, "Tipografía de interfaces", (390, 844), "Distinguir método, temperatura y duración al consultar supuestos de combustible.", "Lectura de etiquetas", type_and_units),
    review("Sofía Mercado", 7, "Interacción en dispositivos orientables", (390, 844), "Abrir menú, girar a modo horizontal y volver a vertical durante la navegación.", "Rotación con menú abierto", orientation, browser="webkit"),
    review("Wendy Pedraza", 18, "Arquitectura semántica", (1440, 900), "Catalogar regiones al abrir Método sin guiarse por la tipografía grande.", "Estructura del documento", structure),
    review("Pablo Maciel", 2, "Diseño de navegación para marcas", (412, 915), "Volver a Tienda tocando la marca después de consultar recetas.", "Destino del logotipo", home_logo, browser="webkit"),
    review("Emilia Román", 4, "Diseño de formularios accesibles", (320, 640), "Recuperarse de una búsqueda inusual sin abandonar el foco ni confundir la acción inactiva.", "Estados de controles", button_regions),
    review("Roberto Laguna", 21, "Dirección visual de comercio", (390, 844), "Comparar forma y peso visual de Ver ficha y Comprar en la primera tarjeta.", "Jerarquía del rojo", same_red),
    review("Isabel Tapia", 13, "Diseño editorial digital", (1280, 900), "Distinguir enlaces normales del pie de las llamadas de acción y seguir uno a recetas.", "Enlaces de pie de página", link_positions),
    review("Fabiana Canales", 3, "Diseño front-end para herramientas", (360, 800), "Activar por teclado un módulo diferido desde el pie y comprobar su estado final.", "Salto a módulo diferido", bottom_state, browser="firefox"),
    review("Gabriel Quirarte", 11, "UX de estado y continuidad", (1024, 768), "Abrir un sazonador, conservar su dirección e intentar recuperar la misma ficha por URL.", "Recuperabilidad de la ficha", share_product_address),
]
