"""Readable standalone report for the UX/UI simulation; no external assets."""

from html import escape


def h(value):
    return escape(str(value), quote=True)


def li(values):
    return "".join(f"<li>{value}</li>" for value in values)


def render(data):
    stats, records = data["resumen"], data["visitas"]
    ids = {x["id"]: x for x in records}
    findings = []
    for item in data.get("hallazgos_priorizados", []):
        examples = ", ".join(f'<a href="#{h(i)}">{h(ids[i]["name"])}</a>' for i in item["casos"] if i in ids)
        findings.append(f"""<article class="finding">
<p class="eyebrow">{h(item['priority'])}</p><h3>{h(item['title'])}</h3>
<p>{h(item['fact'])}</p><p><b>Probar:</b> {h(item['proposal'])}</p><p class="muted">Evidencia: {examples}</p></article>""")
    groups, reviews = {}, []
    for row in records:
        groups[row["group"]] = row["group_name"]
        status = "Interrumpido" if row["error_del_guion"] else "Con hallazgo" if row["fricciones"] else "Completado sin fricción"
        obs = li(f'<b>{h(x["etiqueta"])}</b>: {h(x["valor"])}' for x in row["evidencia"])
        friction = li(h(f["observacion"]) for f in row["fricciones"])
        steps = li(f'{h(x["accion"])} <small>{h(x["desde"])} → {h(x["hasta"])}</small>' for x in row["acciones"])
        notes = "".join(f'<div class="opinion"><p><b>Perspectiva simulada:</b> {h(n["perspectiva_ficticia"])}</p><p><b>Qué probaría:</b> {h(n["propuesta"])}</p></div>' for n in row["notas"])
        shots = li(f'<a href="{h(name)}">Abrir captura en este recorrido</a>' for name in row["capturas"])
        issue = f'<p class="warning">Error del guion: {h(row["error_del_guion"])}</p>' if row["error_del_guion"] else ""
        notes = notes or "<p>Sin opinión: la prueba quedó incompleta.</p>"
        reviews.append(f"""<details id="{h(row['id'])}" class="review" data-group="{h(row['group'])}" data-status="{h(status)}">
<summary><b>{h(row['name'])}</b> <small>{h(row['id'])} · {h(row['specialty'])} · {h(row['years'])} años diseñando</small><br>
<span>{h(row['focus'])} · {h(status)}</span></summary>
<div class="body"><p class="muted">{h(row['group_name'])} · {h(row['browser'])} · {row['width']} × {row['height']} · {h(row.get('mode', 'navegación de primera visita'))}</p>
<p><b>Encargo del perfil:</b> {h(row['scenario'])}</p>{notes}{issue}
{f'<h3>Fricciones comprobadas</h3><ul>{friction}</ul>' if friction else ''}
<h3>Acciones ejecutadas</h3><ol>{steps}</ol><h3>Evidencia de la interfaz</h3><ul>{obs}</ul>
{f'<ul>{shots}</ul>' if shots else ''}</div></details>""")
    group_options = "".join(f'<option value="{h(key)}">{h(title)}</option>' for key, title in groups.items())
    engines = ", ".join(f"{name}: {count}" for name, count in stats["motores"].items())
    return f"""<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumbre · {stats['total']} revisiones UX/UI simuladas</title>
<style>
:root{{--ink:#1b1916;--paper:#faf8f5;--line:#ccc4b9;--red:#7b251b;--muted:#575047}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,sans-serif}}
main{{max-width:1100px;margin:auto;padding:clamp(14px,4vw,48px)}}header{{border-top:4px solid var(--red);padding-top:16px}}
h1{{font-size:clamp(27px,5.5vw,52px);line-height:1.1;margin:.25em 0 .5em}}
h2{{line-height:1.2;margin:1.75em 0 .65em}}h3{{font-size:1.06rem;line-height:1.3;margin:.35em 0 .5em}}
p{{max-width:82ch;margin:.45em 0 1em}}a{{color:var(--red)}}:focus-visible{{outline:2px solid var(--red);outline-offset:3px}}
.eyebrow{{font:750 .8rem/1.4 ui-monospace,monospace;color:var(--red);text-transform:uppercase}}.muted,small{{color:var(--muted)}}
.stats,.filters{{display:flex;flex-wrap:wrap;gap:.5rem 1.2rem;margin:1em 0}}.stats span{{border-bottom:1px solid var(--line)}}
.findings{{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr))}}
.finding,.review{{background:#fff;border:1px solid var(--line);padding:12px 16px;overflow-wrap:anywhere}}
.finding{{border-top:2px solid var(--red)}}.review{{margin:10px 0;scroll-margin-top:14px}}
summary{{cursor:pointer;min-height:36px}}summary span{{font-size:.9rem;color:var(--red);margin-left:14px}}
.body{{padding-top:8px;margin-top:8px;border-top:1px solid var(--line)}}.opinion{{background:#f6f2ed;border-left:3px solid var(--red);padding:8px 12px;margin-block:10px}}
.opinion p:last-child{{margin-bottom:0}}.warning{{color:var(--red)}}
.filters > :is(label,.filter){{flex:1 1 185px;min-width:0;display:grid;gap:2px}}input,select{{min-height:44px;max-width:100%;width:100%;font:inherit}}
[hidden]{{display:none!important}}
@media(max-width:480px){{.finding,.review{{padding:10px}}}}
</style><main>
<header><p class="eyebrow">Método Lumbre / evaluación UX/UI</p><h1>{stats['total']} diseñadores simulados</h1>
<p>Los perfiles, su experiencia y su voz son ficticios. El navegador sí ejecutó los recorridos en la vista local de Lumbre. La evidencia separa lo que pasó de lo que el perfil preferiría. No son entrevistas, certificación de accesibilidad ni predicciones de conversión.</p></header>
<div class="stats"><span><b>{stats['completas']}</b> sesiones completas</span><span><b>{stats['acciones']}</b> acciones</span>
<span><b>{stats['movil']}</b> móviles</span><span><b>{stats['con_notas']}</b> perfiles con notas</span></div>
<p class="muted">{h(engines)}. Contexto limpio para cada visita. No se hicieron compras ni se navegó a servicios externos. Los recuentos describen casos diseñados, no prevalencia entre usuarios.</p>
<nav aria-label="Contenido del informe"><a href="#prioridades">Ir a prioridades</a> · <a href="#perfiles">Ir a los perfiles</a></nav>
<h2 id="prioridades">Qué debería cambiar primero</h2><div class="findings">{''.join(findings) or '<p>Sin síntesis editorial en esta corrida.</p>'}</div>
<h2 id="perfiles">Revisiones individuales</h2><div class="filters">
<label>Nombre, especialidad o problema<input type="search" id="query" placeholder="Ej. impresión, foco o Almanaque"></label>
<div class="filter"><label for="group">Área</label><select id="group"><option value="">Todas</option>{group_options}</select></div>
<div class="filter"><label for="status">Resultado</label><select id="status"><option value="">Todos</option><option>Con hallazgo</option><option>Completado sin fricción</option><option>Interrumpido</option></select></div></div>
<p id="counter" role="status">{stats['total']} perfiles visibles</p>{''.join(reviews)}
</main><script>
const query=document.querySelector('#query'),group=document.querySelector('#group'),statusFilter=document.querySelector('#status');
const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const reviews=Array.from(document.querySelectorAll('.review'),node=>[node,clean(node.textContent)]);
function filter(){{let n=0;for(const [node, text] of reviews){{
node.hidden=!!((group.value&&node.dataset.group!==group.value)||(statusFilter.value&&node.dataset.status!==statusFilter.value)||!text.includes(clean(query.value.trim())));if(!node.hidden)n++;
}}document.querySelector('#counter').textContent=`${{n}} ${{n===1?'perfil visible':'perfiles visibles'}}`;}}
query.addEventListener('input',filter);group.addEventListener('change',filter);statusFilter.addEventListener('change',filter);
function reveal(){{const node=document.getElementById(location.hash.slice(1));if(node&&node.matches('.review')){{if(node.hidden){{query.value='';group.value='';statusFilter.value='';filter()}}node.open=true;node.scrollIntoView()}}}}
window.addEventListener('hashchange',reveal);reveal();
</script></html>"""
