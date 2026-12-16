"""Render the reviewed Lumbre r001 study and its filterable evidence, offline."""

import argparse
from collections import Counter
from html import escape
import json
from pathlib import Path


def h(value):
    return escape(str(value), quote=True)


def links(ids):
    return " · ".join(f'<a href="#{h(id_)}">{h(id_)}</a>' for id_ in ids)


def report(data, performance):
    summary, rows = data["resumen"], data["visitas"]
    finished = {r["id"]: r for r in rows if not r["error_guion"]}

    def for_codes(*codes):
        return [r for r in rows if not r["error_guion"] and any(f["id"] in codes for f in r["fricciones"])]

    def cite(*ids):
        return f'<small class="refs">Casos: {links([i for i in ids if i in finished])}.</small>'

    def evidence(*codes):
        matched = for_codes(*codes)
        return f'<small class="refs">{len(matched)} recorridos con evidencia: {links([r["id"] for r in matched[:6]])}.</small>'

    def finding(title, body, recommendation, refs, level=""):
        return (f'<article class="finding"><h3>{h(title)}</h3>'
                f'<p>{h(body)}</p><p><strong>{h(level or "Siguiente paso")}:</strong> {h(recommendation)}</p>{refs}</article>')

    nav_codes = ("menu-movil-perdio-destino", "navegacion-enlace-no-activa-al-primer-intento")
    geometry = [r for r in rows if r.get("geometria") and r["geometria"]["document"] > r["geometria"]["viewport"]]
    small = Counter(r["browser"] for r in geometry)
    stats = ((summary["completos"], "recorridos completos"), (summary["acciones_confirmadas"], "acciones confirmadas"),
             (summary["móvil"], "recorridos en teléfonos"), (summary["perfiles_con_friccion"], "perfiles con alguna fricción registrada"))
    stat_cards = "".join(f'<div><strong>{n:,}</strong><span>{h(label)}</span></div>' for n, label in stats)
    checks = (
        finding("1 · Menú general: un toque puede cerrar el menú sin navegar",
                "En WebKit móvil, el toque sí cayó sobre el enlace. Luego el botón Menú perdió el foco sin informar un destino y el desplegable se cerró antes de que el enlace recibiera el clic. El teclado y las rutas alternativas funcionaron. No es el mismo control que la cuadrícula Herramientas.",
                "Corregir el cierre prematuro y probar el primer toque en iPhone real, además de teclado y clic fuera del menú.", evidence(*nav_codes), "Primero"),
        finding("2 · El equipo puede cambiar al pasar de Combustible a la guía avanzada",
                "P030 eligió offset para 30 personas. Al seguir el enlace para ajustar una tanda grande, la guía abrió en kettle. También se reprodujo desde kamado. Una estimación calculada con el equipo incorrecto puede parecer igualmente válida.",
                "Transmitir equipo y combustible compatibles y mantener visibles el origen y el alcance del cálculo; pedir confirmación si el editor no puede conservar un ajuste.",
                evidence("cocina-avanzado-no-hereda-equipo"), "Primero"),
        finding("3 · Una búsqueda al horno abre el encabezado de asador",
                "Con «costillas de cerdo al horno» o «costillar de cerdo sin humo», abre primero el resumen de 4–5 h en asador. Los 20 recorridos de esta familia sí conservaron la variante al elegir Hornear sin humo explícitamente desde Combustible.",
                "Que el resultado de búsqueda presente primero la variante de horno cuando proceda, con ambas variantes disponibles. No crear otra ficha ni cambiar los tiempos ya validados para el caso.",
                evidence("cocina-consulta-horno-abre-asador"), "Primero"),
    )
    print_codes = ("cocina-lista-hamburguesa-sin-pan", "cocina-compra-no-imprimible", "cocina-impresion-no-advierte-alcance")
    shopping_issues = for_codes(*print_codes)
    shopping = ()
    if shopping_issues:
        examples = dict.fromkeys(f["observacion"] for row in shopping_issues for f in row["fricciones"] if f["id"] in print_codes)
        shopping = (finding("La compra y la ficha deben coincidir",
                            " ".join(list(examples)[:3]),
                            "Contrastar los ingredientes de la lista y la ficha con la compra calculada. Mantener las cantidades en papel sin imprimir los controles ni multiplicar tiempos por comensal.",
                            evidence(*print_codes)),)
    utility = (
        finding("El cálculo por tanda es útil; una parrillada no siempre es una sola tanda",
                "La compra para el grupo y la referencia de combustible se distinguen. Para grupos grandes sí se muestra un aviso, pero no se sabe cuántas tandas caben. Cambiar de proteína sustituye la anterior: útil para comparar, no para repartir el menú.",
                "Antes de crear otra herramienta, probar un resumen que conserve compras separadas y diga qué falta para estimar tandas (capacidad/equipo). No multiplicar combustible por invitado.",
                evidence("cocina-combustible-no-calcula-capacidad", "cocina-comparacion-proteinas-no-acumula")),
        *shopping,
        finding("Blend Creator funciona bien para registrar; menos para arrancar",
                "Las mezclas registradas conservan gramos y variantes, y el radar responde al cambiar ingredientes. Los 19 recorridos que intentaron iniciar una mezcla encontraron el mismo dilema: tras elegir ingredientes, deben saber qué gramos ingresar.",
                "Ofrecer dos o tres fórmulas base opcionales, distinguidas de las LMB-F comerciales. Mantener el modo libre y no llenar ni inventar datos al guardar.", evidence("blend-sin-punto-de-partida")),
    )
    design = (
        finding("La portada no falla en lo que intentaba resolver el retoque",
                "En los recorridos de portada, los accesos móviles se mantuvieron en dos columnas con blancos táctiles de 44 px o más y el primer Comprar quedó visible en las ventanas comprobadas. Eso verifica el diseño construido; no prueba que la cuadrícula sea la organización preferida por personas reales.",
                "No volver a mover Comprar solo por esta simulación. Para validar si la cuadrícula ayuda, comparar con un acceso más compacto en móvil y medir primer toque, tiempo para encontrar herramienta y toque inadvertido.",
                cite("P015", "P062", "P126")),
        finding("La identidad visual tiene un papel útil, pero el lenguaje debe traducirla",
                "Es fácil reconocer frasco, código y uso en la tarjeta. La ficha también explica que el radar es cualitativo. En Método, los títulos técnicos como Energía, Geometría y Respuesta aportan carácter, pero al terminar un principio no hay un enlace cercano para aplicarlo.",
                "Conservar tinta, paleta y estructura editorial. Añadir un solo puente práctico donde exista relación real; por ejemplo, de Combustible al calculador o de Geometría a la lámina de distribución de carbón.",
                evidence("metodo-sin-siguiente-paso-contextual") + cite("P021", "P067")),
        finding("El Recetario expresa la marca, pero dedica mucho espacio a explicar que es un recetario",
                "En la revisión visual a 390 × 844, el título, párrafo y las categorías ocupan casi los primeros 450 px; el buscador aparece debajo. El dibujo a tinta diferencia la ficha de una foto de catálogo, pero en la tarjeta es pequeño: sirve como pista visual, no como instrucción.",
                "Probar una introducción más breve y poner la búsqueda antes de los filtros. Mantener el dibujo técnico y reservar los detalles del corte para la ficha, donde se pueden leer.",
                '<small class="refs">Revisión visual: <a href="evidencia/revision-recetario-390.png">Recetario</a> · <a href="evidencia/revision-metodo-390.png">Método</a> · <a href="evidencia/revision-portada-390.png">Tienda</a>.</small>'),
    )
    accessibility = (
        finding("La búsqueda no siempre habla como el parrillero",
                "Entre las 11 búsquedas formuladas con lenguaje cotidiano en cada módulo, 5 no recuperaron el ingrediente esperado y 10 no devolvieron la lámina buscada. Ejemplos: «chile de árbol» frente a «chile árbol»; «grasa infiltrada» frente a «marmoleo».",
                "Agregar un mapa pequeño de nombres comunes y probarlo por módulo, sin declarar equivalentes ingredientes distintos. Mantener el guardarraíl del Recetario: una coincidencia no debe contradecir proteína, equipo o método explícitos.",
                evidence("blend-nombre-cotidiano", "almanaque-sinonimos-usuario")),
        finding("Ampliar y compartir funcionan; el texto sigue incompleto",
                "El lector conserva el zoom y abre la misma lámina al compartirla. Las láminas 004, 024 y 074 tienen lectura en texto; las muestras 050, 058 y 079 no, aunque algunas tengan notas editoriales.",
                "Priorizar equivalentes en texto verificados para láminas consultadas en cocina. No reemplazar las ilustraciones ni contar notas sueltas como transcripción.",
                evidence("almanaque-texto-parcial") + cite("P018", "P003")),
        finding("En pantallas estrechas, WebKit desplaza lateralmente algunos módulos",
                f"Al terminar, {len(geometry)} ventanas mostraron un documento más ancho que el viewport ({dict(small)}). P114 midió 361 px en una ventana de 320 px. En la verificación aislada de esa anchura, ocultar el menú de Herramientas no eliminó el desborde; se observa en los controles de los calculadores, y en algunos recorridos también al cargar Blend Creator.",
                "Comprobar selects, texto largo y paneles a 320–390 px en Safari. Corregir la causa, no esconder el desborde con recortes globales.", cite("P114", "P149", "P350")),
    )
    trust = (
        finding("Tienda: no hay que inventar cuánto rinde un frasco",
                "Tarjetas y fichas apuntaron al mismo producto de Tiendanube, y la ficha separa peso neto de dosis. Se puede escoger por tipo de uso, pero no se puede decidir cuántos frascos requiere una reunión sin medir rendimiento.",
                "Validar dosis y rendimiento por aplicación en pruebas de cocina antes de añadir una estimación comercial. No publicar proporciones ni confirmar inventario desde el portal.",
                evidence("tienda-falta-rendimiento-validado") + cite("P014", "P005", "P010")),
        finding("Una solicitud de catálogo, no un error de búsqueda",
                "La búsqueda de alitas ahumadas no forzó una receta incompatible. El catálogo sí tiene pollo en piezas, pero no una ficha específica para alitas ahumadas.",
                "Priorizar esa receta solo si la demanda real acompaña; el comportamiento de no inventar resultados se conserva.", evidence("cocina-no-hay-alitas-ahumadas")),
    )

    def state(row):
        return "interrumpido" if row["error_guion"] else "friccion" if row["fricciones"] else "completo"

    status_text = {"interrumpido": "Interrupción del guion", "friccion": "Con fricción", "completo": "Sin fricción registrada"}
    visits = []
    for r in rows:
        state_value = state(r)
        notes = [e for e in r["evidencia"] if e["etiqueta"] not in ("Entrada directa", "Punto de partida")]
        note = (f"Considerando {r['watch_for']}: {r['fricciones'][0]['observacion']}" if r["fricciones"]
                else f"Considerando {r['watch_for']}: {notes[0]['valor']}" if notes else "Sin evidencia suficiente para un comentario específico.")
        actions = "".join(f'<li>{h(a["accion"])} <small>#{h(a["desde"])} → #{h(a["hasta"])}</small></li>' for a in r["acciones"])
        observations = "".join(f'<li><b>{h(e["etiqueta"])}</b> · {h(e["valor"])}</li>' for e in r["evidencia"])
        flags = "".join(f'<li>{h(item["observacion"])} <small>{h(item["id"])}</small></li>' for item in r["fricciones"])
        asset = f'<p><a href="{h(r["captura_final"])}">Captura al terminar el recorrido</a></p>' if r["captura_final"] else ""
        error = f'<p>{h(r["error_guion"])}</p>' if r["error_guion"] else ""
        visits.append(f'''<details class="visit" id="{h(r['id'])}" data-group="{h(r['group'])}" data-state="{state_value}" data-experience="{h(r['experience'])}">
          <summary><strong>{h(r['id'])} · {h(r['name'])}</strong> <span>{h(r['area'])}</span> <small>{h(status_text[state_value])}</small></summary>
          <p>{h(r['age'])} años · {h(r['occupation'])} · {h(r['experience'])} · {h(r['browser'])} · {r['width']} × {r['height']}</p>
          <p><b>Contexto ficticio:</b> {h(r['persona_context'])}. {h(r['behavior'])}</p>
          <p><b>Encargo:</b> {h(r['objective'])} <b>Qué observó:</b> {h(r['focus'])}</p>
          <p><b>Lectura simulada, no testimonio:</b> {h(note)}</p>
          {error}<h4>Acciones</h4><ol>{actions}</ol><h4>Evidencia de pantalla</h4><ul>{observations}</ul>
          {f'<h4>Fricciones</h4><ul>{flags}</ul>' if flags else ''}{asset}</details>''')

    def perf_value(value, suffix=""):
        return "—" if value is None else h(f"{value}{suffix}")

    measures = "".join(f'''<tr><th scope="row">{h(m['ruta'])}</th><td>{m['demora_ms']} ms</td>
          <td>{m['n']}</td><td>{m['control_visible_ms']} ms <small>({m['min_control']}–{m['max_control']})</small></td>
          <td>{perf_value(m['fcp'], ' ms')}</td><td>{round(m['script']/1024)} KiB</td><td>{round(m['assets']/1024)} KiB</td></tr>'''
        for m in performance["resumen"])
    engines = ", ".join(f"{h(k)} {v}" for k, v in summary["motores"].items())
    groups = ", ".join(f"{h(k)} {v}" for k, v in summary["grupos"].items())
    build = h(performance["mediciones"][0].get("index", "no registrado"))
    options = lambda values: "".join(f'<option value="{h(k)}">{h(k)}</option>' for k in values)
    return f'''<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Lumbre · 500 recorridos simulados</title><style>{CSS}</style><main id="arriba">
      <header><p class="eyebrow">LUMBRE / AUDITORÍA DEL PORTAL / R001</p><h1>500 primeras visitas</h1>
      <p>Qué funciona, qué cambia una decisión de cocina y qué aún tenemos que validar con personas.</p>
      <div class="stats">{stat_cards}</div></header>
      <nav aria-label="Informe"><a href="#prioridad">Prioridades</a><a href="#utilidad">Utilidad</a><a href="#diseno">Diseño e identidad</a>
      <a href="#accesibilidad">Accesibilidad</a><a href="#rendimiento">Rendimiento</a><a href="#tienda">Tienda</a><a href="#expediente">500 fichas</a></nav>
      <section id="prioridad"><h2>Primero: tres errores de continuidad</h2>{''.join(checks)}</section>
      <section id="utilidad"><h2>Utilidad y claridad de las herramientas</h2>{''.join(utility)}</section>
      <section id="diseno"><h2>Diseño, navegación e identidad Lumbre</h2>{''.join(design)}</section>
      <section id="accesibilidad"><h2>Accesibilidad y lenguaje</h2>{''.join(accessibility)}</section>
      <section id="rendimiento"><h2>Rendimiento medido en local</h2>
      <p>30 aperturas en serie, Chromium a 390 × 844 con caché fría. Se añadieron 120 ms antes de liberar cada solicitud local en una segunda condición, sin límite de ancho de banda. No representa 4G ni rendimiento en producción. Los bytes incluyen recursos terminados hasta 250 ms después de verificar control, carga y primer contenido; no son el peso de todo el portal ni el tamaño gzip de un CDN. Build: <code>{build}</code>.</p>
      <div class="table-wrap"><table><caption>Medianas por destino. Entre paréntesis, mínimo y máximo del control visible.</caption><thead><tr><th>Entrada</th><th>Demora/solicitud</th><th>n</th><th>Control visible</th><th>Primer contenido</th><th>JS observado</th><th>Recursos observados</th></tr></thead>
      <tbody>{measures}</tbody></table></div>
      <p><strong>Qué optimizar:</strong> una inspección adicional de las solicitudes encontró que Tienda y Recetario descargan las cuatro fotos de los frascos (aprox. 1.35 MiB en conjunto), además de varias ilustraciones de recetas. Empezaría por miniaturas responsivas para el móvil y limitar las imágenes de secciones no visibles. El JS observado fue de unos 443 KiB en Tienda/Recetario y 644 KiB al abrir el laboratorio. Mantener la división por módulos y revisar la espera hasta que aparece el selector de Blend Creator. La tabla no mide interacciones con CPU lenta.</p></section>
      <section id="tienda"><h2>Tienda, confianza y demanda</h2>{''.join(trust)}</section>
      <section id="metodo"><h2>Cómo se hizo y cuáles son los límites</h2>
      <p>Perfiles ficticios y automatizados con contexto limpio; cada uno tiene nombre, edad, ocupación, motivación, encargo y uno de cinco estilos de navegación. Son {len(summary['tareas'])} familias de escenarios con insumos y ramas distintas: {groups}. Motores: {engines}. {summary['teclado_navegación']} perfiles asignados a navegar con teclado; no todos los pasos de esos perfiles usaron exclusivamente teclado.</p>
      <p>Las necesidades cruzan experiencia: <a href="#P159">Renata</a>, en su primera temporada, buscó un punto de partida en Blend Creator. <a href="#P030">Clara</a>, aficionada ocasional, necesitó dimensionar una tanda de grupo. <a href="#P054">Elena</a>, pitmaster, necesitó que el equipo fuera el mismo al pasar a la guía avanzada. Son casos para entender qué revisar, no opiniones atribuidas a personas reales.</p>
      <p>Se observaron acciones y salidas reales del portal local. Los supuestos y las recomendaciones son del evaluador: no hubo participantes humanos, validación de recetas en cocina, prueba en teléfonos físicos ni pagos. No se abrió Tiendanube; sus enlaces se comprobaron sin salir del portal. No usar {summary['perfiles_con_friccion']}/{summary['completos']} como tasa de abandono o prevalencia: los encargos buscan deliberadamente situaciones distintas.</p>
      <p>{summary['interrumpidos']} interrupciones de guion · {summary['visitas_error_js']} visitas con error JS · {summary['visitas_error_recurso']} con recursos locales fallidos · {summary['visitas_red_bloqueada']} con intentos de red externos bloqueados. Origen <code>{h(data['origen'])}</code>. Ver <a href="visitas.json">datos de los recorridos</a> y <a href="rendimiento-verificado.json">mediciones crudas</a>.</p></section>
      <section id="expediente"><h2>Expediente de los 500 perfiles</h2>
      <div class="filters"><label>Buscar por nombre, ID o tarea <input id="search" type="search"></label>
        <label>Área <select id="group"><option value="">Todas</option>{options(summary['grupos'])}</select></label>
        <label>Experiencia <select id="experience"><option value="">Todas</option>{options(summary['experiencia'])}</select></label>
        <label>Resultado <select id="state"><option value="">Todos</option>{''.join(f'<option value="{h(k)}">{h(v)}</option>' for k,v in status_text.items())}</select></label></div>
      <p id="total" role="status">{len(rows)} fichas</p>{''.join(visits)}</section><footer><a href="#arriba">Volver al principio</a></footer>
      </main><script>{JS}</script></html>'''


CSS = """
:root{background:#f5f1ea;color:#211e1b;font:16px/1.55 system-ui,sans-serif;--red:#852d20;--edge:#c8bdb0}
*{box-sizing:border-box}body{margin:0}main{max-width:1050px;margin:auto;padding:clamp(16px,4vw,48px)}
header{padding-bottom:26px;border-bottom:2px solid var(--red)}h1,h2,h3,h4,.eyebrow{font-family:ui-monospace,monospace;line-height:1.2}
h1{font-size:clamp(2.2rem,7vw,4.4rem);margin:8px 0}.eyebrow{font-size:.78rem;letter-spacing:.12em;color:var(--red);font-weight:bold}
h2{font-size:1.6rem;margin:0 0 24px}h3{margin:0;font-size:1.13rem}h4{margin:1.3em 0 .2em}p{max-width:80ch}
section{scroll-margin-top:10px;margin-top:44px}.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.stats div,.finding,.visit{border:1px solid var(--edge);background:#fff;padding:16px}.stats strong{display:block;color:var(--red);font-size:1.9rem;line-height:1}
.stats span{display:block;margin-top:8px}nav,.filters{display:flex;gap:6px 16px;flex-wrap:wrap;align-items:end;margin:16px 0}
a{color:#72251b;text-underline-offset:3px}nav a{display:inline-flex;align-items:center;min-height:44px}:focus-visible{outline:2px solid var(--red);outline-offset:3px}
.finding{margin:12px 0}.finding p:last-of-type{margin-bottom:8px}.refs{display:block;color:#544d45}.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;background:#fff}caption{text-align:left;margin-bottom:8px}th,td{text-align:left;padding:8px;border:1px solid var(--edge)}
.filters label{display:grid;gap:3px}.filters input,.filters select{font:inherit;border:1px solid #887c70;background:#fff;min-height:44px;padding:6px;max-width:100%}
.visit{margin:6px 0;scroll-margin-top:10px;overflow-wrap:anywhere}.visit summary{cursor:pointer;min-height:28px}.visit summary span{color:#56271e;margin-left:7px}.visit summary small{margin-left:7px}.visit:not([open]){padding-block:8px}
.visit:target{border:2px solid var(--red)}.visit[hidden]{display:none}.visit li small{color:#514b42}footer{padding:30px 0}
@media(max-width:630px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.filters label{min-width:0}.visit summary small{display:block}}
"""

JS = """
const items=[...document.querySelectorAll('.visit')], fields=['search','group','experience','state'].map(id=>document.getElementById(id));
const plain=s=>s.toLocaleLowerCase('es-MX').normalize('NFD').replace(/\\p{Diacritic}/gu,'');
const texts=new Map(items.map(e=>[e,plain(e.textContent)]));
function filter(){const [q,group,exp,state]=fields.map(e=>e.value.trim());let count=0;
 for(const e of items){e.hidden=!(texts.get(e).includes(plain(q))&&(!group||e.dataset.group===group)&&(!exp||e.dataset.experience===exp)&&(!state||e.dataset.state===state));if(!e.hidden) count++;}
 document.getElementById('total').textContent=count+' fichas visibles';}
for(const f of fields){f.addEventListener('input',filter);f.addEventListener('change',filter);}
function go(){const id=location.hash.slice(1); if(!/^P[0-9]{3}$/.test(id))return;const e=document.getElementById(id); if(!e)return;
 if(e.hidden){fields.forEach(f=>f.value='');filter();}e.open=true;requestAnimationFrame(()=>e.scrollIntoView());}
window.addEventListener('hashchange',go);go();
"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    path = parser.parse_args().output
    rows = json.loads((path / "visitas.json").read_text(encoding="utf-8"))
    performance = json.loads((path / "rendimiento-verificado.json").read_text(encoding="utf-8"))
    (path / "index.html").write_text(report(rows, performance), encoding="utf-8")
