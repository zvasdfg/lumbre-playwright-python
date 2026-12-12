"""Standalone HTML report: observed browser evidence and fictional reactions stay separate."""

from html import escape


def h(value):
    return escape(str(value), quote=True)


def items(values):
    return "".join(f"<li>{value}</li>" for value in values)


def render_report(study, insights):
    summary, records = study["resumen"], study["visitas"]
    ids = {row["id"]: row for row in records}
    findings = []
    for finding in insights:
        examples = ", ".join(f'<a href="#{h(i)}">{h(ids[i]["name"])}</a>' for i in finding["examples"] if i in ids)
        findings.append(f"""<article class="insight"><h3>{h(finding['title'])}</h3>
<p><strong>Evidencia:</strong> {h(finding['fact'])}</p><p><strong>Qué probar:</strong> {h(finding['next'])}</p>
<p class="muted">Casos: {examples}</p></article>""")
    visits = []
    for row in records:
        voice = row["voz_ficticia"]
        outcome = "Interrumpido" if row["error_del_guion"] else "Con fricción" if row["fricciones"] else "Sin fricción registrada"
        decision_line = row["decisiones"][-1]["elige"] if row["decisiones"] else outcome
        friction = items(f'{h(f["observacion"])} <small>· {h(f["id"])}</small>' for f in row["fricciones"])
        actions = items(f'{h(a["accion"])} <small>· {h(a["desde"])} → {h(a["hasta"])}</small>' for a in row["acciones"])
        reads = items(f'<b>{h(e["etiqueta"])}</b>: {h(e["valor"])}' for e in row["evidencia"])
        decisions = items(f'<b>{h(d["momento"])}: {h(d["elige"])}</b> — {h(d["motivo"])}' for d in row["decisiones"])
        failure = f'<p class="warning">Interrupción del guion: {h(row["error_del_guion"])}</p>' if row["error_del_guion"] else ""
        visits.append(f"""<details id="{h(row['id'])}" class="visit" data-route="{h(row['route'])}" data-outcome="{h(outcome)}">
<summary><span><b>{h(row['name'])}</b> <small>{h(row['id'])} · {row['age']} años · {h(row['occupation'])}</small></span>
<span>{h(decision_line)}</span></summary>
<div class="body"><p class="muted">{h(row['city'])} · {row['width']}×{row['height']} · {h(row['recorrido'])} · {'enlace directo' if row['entry']=='deep' else 'portada'}</p>
<p><b>Situación:</b> {h(row['context'])} <b>Qué vino a hacer:</b> {h(row['intent'])}</p>
<h3>Qué eligió este perfil</h3><ul>{decisions or '<li>No llegó a una decisión.</li>'}</ul>
<div class="voice"><h3>Comentario ficticio</h3><p>{h(voice['comentario'])}</p>
<p><b>Lo que prefiere:</b> {h(voice['prefiere'])}</p><p><b>Qué le gustaría usar o mejorar:</b> {h(voice['pide'])}</p></div>
{f'<h3>Fricciones observadas</h3><ul>{friction}</ul>' if friction else ''}
{failure}<h3>Acciones ejecutadas en Chromium</h3><ol>{actions}</ol>
<h3>Evidencia de la interfaz</h3><ul>{reads or '<li>Sin evidencia registrada.</li>'}</ul></div></details>""")
    scenarios = {k: value for k, value in summary["por_escenario"].items() if value["sesiones"]}
    scenario_table = "".join(f'<tr><th scope="row">{h(v["nombre"])}</th><td>{v["sesiones"]}</td><td>{v["completas"]}</td><td>{v["salidas_simuladas"]}</td></tr>'
                             for v in scenarios.values())
    options = "".join(f'<option value="{h(k)}">{h(v["nombre"])}</option>' for k, v in scenarios.items())
    a, b = summary["edades"]
    return f"""<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumbre · {summary['total']} sesiones simuladas</title>
<style>
:root{{color-scheme:light;--ink:#191713;--line:#cbc6bd;--accent:#782d22;--paper:#f8f7f4}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,sans-serif}}
main{{margin:auto;max-width:1100px;padding:clamp(12px,4vw,48px)}}header{{border-top:4px solid var(--accent);padding-top:14px}}
h1{{font-size:clamp(32px,6vw,58px);line-height:1.05;margin:.2em 0 .35em}}h2{{line-height:1.2;margin:1.6em 0 .6em}}h3{{font-size:1.08rem;margin:.6em 0 .35em}}p{{max-width:80ch;margin:.45em 0 1em}}a{{color:var(--accent)}}
button,select,input,summary,a{{scroll-margin-top:16px}}:focus-visible{{outline:2px solid var(--accent);outline-offset:3px}}
.muted,small{{color:#5c554b}}.warning{{color:#8c2017}}.eyebrow{{font:750 .85rem/1.4 ui-monospace,monospace;color:var(--accent)}}
.counts,.filters{{display:flex;flex-wrap:wrap;gap:.6rem 1.2rem}}.counts span{{border-bottom:1px solid var(--line);padding:.2rem 0}}.counts b{{font-size:1.2rem}}
.insights{{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}}.insight,.visit{{background:#fff;border:1px solid var(--line);padding:12px 16px}}
.insight{{border-top:2px solid var(--accent)}}.visit{{margin:.65rem 0;scroll-margin-top:12px;overflow-wrap:anywhere}}summary{{cursor:pointer;min-height:34px}}summary span:first-child{{display:inline-block}}summary span:last-child{{display:block;color:var(--accent);margin-left:16px;font-size:.875rem}}
.body{{border-top:1px solid var(--line);margin-top:10px;padding:10px 0;}}.voice{{background:var(--paper);border-left:3px solid var(--accent);padding:6px 12px}}
table{{width:100%;border-collapse:collapse}}td,th{{border-bottom:1px solid var(--line);padding:7px;text-align:left;overflow-wrap:anywhere}}
.filters label{{flex:1 1 200px;min-width:0;display:grid;gap:.2rem}}input,select{{min-height:44px;max-width:100%;width:100%;font:inherit}}[hidden]{{display:none!important}}
@media(max-width:480px){{th,td{{padding:5px;font-size:.82rem}}.visit,.insight{{padding:10px}}}}
</style><main>
<header><p class="eyebrow">LUMBRE / SIMULACIÓN DE NAVEGACIÓN</p><h1>{summary['total']} primeras visitas con un plan realista</h1>
<p>Perfiles, restricciones y decisiones ficticios. Los clics, estados y resultados técnicos sí se ejecutaron en el portal local. No hubo entrevistas, tráfico de clientes, pedidos, pagos ni consultas externas de envío o stock.</p></header>
<div class="counts"><span><b>{summary['completas']}</b> recorridos completos</span><span><b>{summary['acciones']}</b> acciones registradas</span>
<span><b>{summary['moviles']}</b> en móvil</span><span><b>{summary['salidas_simuladas']}</b> salidas de compra ensayadas</span></div>
<p class="muted">{summary['ocupaciones']} ocupaciones · {a}–{b} años · cada persona arrancó en una sesión limpia. Los recuentos sólo describen los casos diseñados, no conversión ni frecuencia real.</p>
<h2>Qué conviene cambiar o preservar</h2><div class="insights">{''.join(findings) or '<p>La sesión de prueba todavía no incluye una síntesis editorial.</p>'}</div>
<h2>Escenarios ejecutados</h2><table><thead><tr><th scope="col">Escenario</th><th scope="col">Visitas</th><th scope="col">Completas</th><th scope="col">Salida de compra</th></tr></thead>
<tbody>{scenario_table}</tbody></table>
<h2>Personas, decisiones y comentarios</h2><div class="filters">
<label>Nombre, ocupación o palabra<input type="search" id="query" placeholder="Ej. pavo, horno, ahumar"></label>
<label>Escenario<select id="route"><option value="">Todos</option>{options}</select></label>
<label>Resultado<select id="outcome"><option value="">Todos</option><option>Con fricción</option><option>Sin fricción registrada</option><option>Interrumpido</option></select></label></div>
<p id="shown" role="status">{summary['total']} visitas visibles</p>{''.join(visits)}</main>
<script>
const query=document.querySelector('#query'), route=document.querySelector('#route'), outcome=document.querySelector('#outcome');
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const cards=[...document.querySelectorAll('.visit')].map(e=>[e,norm(e.textContent)]);
function filter(){{let count=0;const q=norm(query.value.trim());for(const [e,txt] of cards){{
e.hidden=!!((route.value&&e.dataset.route!==route.value)||(outcome.value&&e.dataset.outcome!==outcome.value)||!txt.includes(q));if(!e.hidden)count++}}
document.querySelector('#shown').textContent=count+(count===1?' visita visible':' visitas visibles');}}
query.addEventListener('input',filter);route.addEventListener('change',filter);outcome.addEventListener('change',filter);
function highlight(){{const el=document.getElementById(location.hash.slice(1));if(el&&el.matches('.visit')){{if(el.hidden){{query.value='';route.value='';outcome.value='';filter()}}el.open=true;el.scrollIntoView()}}}}
window.addEventListener('hashchange',highlight);highlight();
</script></html>"""
