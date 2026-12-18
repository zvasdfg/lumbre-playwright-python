# Carne, Fuego y Recetario · recorridos conectados

Tienda sigue primero. Recetario (`#recetas`), Carne (`#carne`) y Fuego
(`#planificador`) usan 14 entradas de `portal/data/quick-cooks.ts`. El
portal conserva la preparación, personas, inclusión de guarniciones y
porción manual mientras navegas. Cada preparación conserva su porción manual
mientras dura la visita. No se transfieren datos de cálculo a Tiendanube.

- **Carne · Voy a comprar.** Personas × gramos comestibles por adulto = meta
  de servicio. Se divide entre el rendimiento neto y se compra hacia arriba en
  pasos de 50 g o en piezas completas. La meta no es todo lo que rinde la
  compra: el excedente no es merma. Hasta que edites «Personas», la sugerencia
  cambia con el corte. Escribir o pegar un número fija el grupo, incluso si
  coincide con la sugerencia. Entrar al campo y salir sin editar no lo fija.
- **Carne · Ya tengo la carne.** Peso crudo disponible × rendimiento = carne
  cocida comestible. Las porciones completas se cuentan hacia abajo, antes de
  redondear las etiquetas. Admite gramos enteros o kg con punto o coma y hasta
  tres decimales (1 g a 500 kg). No se completa el peso hasta la siguiente
  pieza. El peso y la unidad se conservan por corte durante la visita. Al
  cambiar de modo se recupera el grupo sin sobrescribirlo con ese resultado.
  Las guarniciones usan el número de porciones completas; si no alcanza para
  una, no se anuncia una lista para cero personas. El chorizo es opcional.
- **Lista de compras.** El calculador, «Copiar lista» e «Imprimir lista» usan
  el mismo cálculo activo. El pan de hamburguesa se cuenta por comensal, aun
  sin guarniciones; el aceite se ajusta al peso crudo según la receta y el
  sazonador se indica al gusto. Se incluyen solo los acompañamientos activos,
  sin sumar ingredientes opcionales de la receta ni marinados. El modo de peso
  disponible identifica la carne que ya se tiene en vez de pedir comprarla.
  La lista y la ficha personalizada se imprimen por separado desde el mismo cálculo.
- **Fuego.** La vista rápida solo pide preparación y equipo, y ofrece ahumar
  u hornear para el costillar de cerdo. Usa un kettle de 57 cm con briquetas
  por defecto, las referencias Weber cuando corresponden y los rangos
  aproximados de Lumbre en los demás casos. El nivel de combustible es para
  una tanda y no escala automáticamente con el peso. En offset, el estimado
  es únicamente de leña; la carga inicial de carbón depende del equipo y no
  se suma como otra cocción completa. Si el equipo es incompatible, no se
  muestran cantidades: se ofrecen equipos válidos para el método activo
  y se distingue cuáles requieren confirmación. Elegir otro conserva corte,
  método y peso, pero no hereda la confirmación del montaje anterior.
  El horno eléctrico no genera un cálculo de combustible.
- **Recetario.** La búsqueda precede a los filtros; el encabezado indica el
  número de resultados y «Limpiar» conserva la categoría. Fichas 103–116, redactadas para este flujo en
  `portal/data/quick-recipes.ts`: ingrediente principal por peso, método,
  punto de cocción, mini recetas de guarniciones, marinados opcionales en
  tres preparaciones, producto Lumbre y fuentes. Cada receta muestra la
  cocción en un rango separado de preparación y reposo. Las personas iniciales
  son las de la tanda. Sin cálculo personalizado válido se conserva la ficha
  de referencia. Con un grupo o peso disponible, «Imprimir mi receta» reproduce
  las cantidades de la pantalla. Carne, aceite y marinado siguen el peso crudo;
  pan y guarniciones siguen las personas o porciones completas, no el sobrante
  de una pieza entera. Se respetan el recorte del brisket, el método de cocción,
  la porción manual y los acompañamientos elegidos, incluido el chorizo opcional.
  Las indicaciones «al gusto» se mantienen sin dosificar. Son propuestas
  no probadas en cocina y no publican fórmulas ni presentan sus dibujos a tinta
  como resultados de cocina. Cada tarjeta y ficha (incluido el PDF) usa una
  [ilustración técnica propia](RECIPE_ILLUSTRATIONS.md). Las fichas antiguas 001–102 y sus fotos se conservan en el
  repositorio; no se sirven como parte de esta edición estática.

El planificador avanzado (`#planificador-avanzado`) conserva el editor y sus
planes guardados. Cuando se abre desde la estimación rápida, lleva el equipo,
el combustible y el método compatibles para una tanda. Si ya hay un borrador,
se pide confirmar antes de cargar esos ajustes. Elegir un platillo en los calculadores no sustituye la mezcla.
«Personalizar sazonador» en la receta y «Receta de partida» en el Laboratorio
(`#laboratorio`) abren la misma base de práctica, vinculada por `recipeId`
en `static/lab-presets.ts`. La acción protege el borrador y respeta los vetos.
La ficha personal conserva sus gramos y el identificador de la referencia.
«Ver receta original» abre la ficha desde el inicio, con el sazonador comercial,
sin descartar el borrador ni el cálculo de carne. «Usar en mi receta» lleva el
foco a la mezcla en Ingredientes y confirma la aplicación. La mezcla y su dosis,
si se calculó, se incluyen en la impresión; la confirmación solo aparece en
pantalla. No se modifica la receta original ni se guarda una copia de la mezcla
en la biblioteca. El acceso a las hipótesis conserva el ancla `#hipotesis`.

La consulta no cambia los calculadores. Al abrir uno desde la ficha con mezcla
se conserva el plan si coincide y, en otro caso, se pasa el peso de la ficha a
«Ya tengo la carne». La mezcla acompaña a esa preparación en ambos calculadores,
la lista de compras y la impresión. Cambiar de corte o volver al sazonador
original la desvincula. No se guarda en la URL. Si cambia el peso, la dosis
se vuelve a calcular desde la proporción medida o los límites de la primera
prueba, nunca desde una dosis redondeada. El brisket requiere peso recortado.
Los avisos de báscula y lote insuficiente acompañan a la dosis. Si ya hay sal
o marinada, se omite la dosis inicial y el marinado opcional, y se adaptan los
pasos. Las guarniciones se calculan por comensales y el marinado por peso crudo.

El editor usa un único tipo de fuego. Los objetivos de los dos radares son
independientes: barras y ejes redistribuyen automáticamente los 100 g entre los
ingredientes aceptados, sin mover otros objetivos. Dejar un eje libre no es
pedir intensidad cero. La propuesta inicial y los consejos para completar o equilibrar la mezcla requieren una
acción explícita. Los diez indicadores de intensidad corresponden
a la mezcla seca. El fuego cambia los consejos y las propuestas nuevas (sin
azúcar morena sugerida en directo), no el perfil de una fórmula ya aceptada.

Al explorar, «Por ingrediente» destaca la presencia de un rasgo sin colocar
una meta numérica sobre esa escala. Al mover un eje o barra se activa «Por
peso»: resultado y objetivo se comparan en la misma escala de 0 a 5. Cambiar
la vista no cambia los gramos. «Ver mezcla» y «Ver sugerencias» tienen destinos
y focos separados. El guardado queda debajo de la tabla. Si ya hay una dosis,
la sugerencia anticipa su cambio o retirada antes de cambiar el lote; una
proporción de prueba personal no se transfiere a una fórmula diferente.

**Motor sensorial · revisión R037.** La pantalla, la comparación,
la ficha, la impresión y las propuestas con cantidades usan el mismo índice
de [intensidad en seco](../portal/static/lab-intensity.ts). Volver a abrir
un lote anterior conserva las cantidades y las preferencias guardadas; sus
lecturas se recalculan. El perfil cualitativo de una fórmula comercial sin
gramajes no pasa por este motor.

1. Se suma, para cada eje, la fracción de peso de cada ingrediente por su
   potencia en ese eje. En notas principales se usa una referencia editorial
   de intensidad alta (p. ej., 8 g de chile de árbol frente a 35 g de pimienta
   negra por lote de 100 g para el picor). No son dosis recomendadas. Para
   notas de fondo se usa una tabla conservadora del catálogo. Si falta un
   dato del eje, no se inventa el resultado.
2. Solo en amargo, la carga se divide entre
   `1 + 0.10 × carga salada + 0.08 × carga dulce`. Para la carga resultante
   `x`, la intensidad es `min(5, 15x/(2+x))`: media referencia da 3, una da
   5. No se reescala respecto del ingrediente más fuerte ni del objetivo.
   El optimizador usa la inversa `2y/(15-y)` y no penaliza superar la
   referencia de un 5. Si otro rasgo ya está saturado, se revisan traspasos
   de gramos en la escala visible antes de cerrar el reparto. Los intervalos
   se calculan por eje, no como promesa de lograr todos los extremos a la vez.
3. Un objetivo a 0 conserva el aporte residual visible. Al pedir humo sin
   terroso se explica el conflicto y se ofrece aportar humo en la cocción.
   Esto no cambia el veto de ingredientes, las reglas de fuego ni el cálculo
   independiente de dosis por peso de alimento.

**Alcance de la evidencia.** En pruebas humanas se observaron respuestas
no lineales [al dulzor](https://pubmed.ncbi.nlm.nih.gov/24942868/),
[interacciones entre sabores](https://pubmed.ncbi.nlm.nih.gov/20800076/),
[atenuación variable del amargor por sales](https://pubmed.ncbi.nlm.nih.gov/8788095/)
y diferencias entre [capsaicina y piperina](https://pubmed.ncbi.nlm.nih.gov/9218138/).
Estos trabajos motivan el modelo; no miden estos sazonadores. La curva,
las referencias en gramos y los coeficientes son hipótesis de diseño de
Lumbre. Validarlos requiere cata con dosis, alimento y cocción controlados.
Una simulación de navegación prueba el software, no el gusto de una persona.

En un lote completo, una sugerencia debe incorporar al menos 3 g del nuevo
ingrediente. Para acercarse a una meta debe reducir la distancia al menos
0.1 puntos de 5, un paso de la barra. Son filtros de utilidad, no umbrales
de percepción. La dilución de una mezcla concentrada y los contrapuntos
voluntarios tienen fines distintos. Los cambios menores en otros ingredientes
se consultan en «Ver los demás cambios». La precisión de la báscula, las
dosis de aplicación y las cantidades elegidas manualmente no se redondean
para cumplir estos filtros.

**Alternativas del Laboratorio · R039.** Las metas a cero minimizan un
rasgo; no vetan un ingrediente. Para sal y picante, «Excluir fuentes»
enumera y después retira los aportantes del catálogo, igual que el veto en
Restricciones. Permitirlos de nuevo no los repone. «Deshacer» recupera
el lote y la preferencia anteriores. No es un filtro médico de alérgenos.

Al bajar una barra se comparan diluciones y sustituciones con el lote
completo. Se respetan la báscula, los límites por familia, los vetos y las
metas ya en rango. Mover la barra no quita ni añade ingredientes. Solo
«Aplicar cambio» acepta el reparto propuesto. La revisión culinaria penaliza
notas no solicitadas que compiten con la meta, fuego directo con azúcar,
exceso de cáscara y ausencia de una fuente principal de acidez o humo.
La sal y el azúcar por sí solas no se presentan como una mezcla terminada.

Al pedir picor se puede preferir chile o pimienta. La preferencia solo
orienta las propuestas compatibles; no es un veto ni modifica la fórmula
aceptada. En las variaciones de una receta se indican «Más cerca de tus
metas» y «Conserva más el perfil de la receta» cuando hay una disyuntiva
real entre error de los ejes pedidos y distancia en los demás ejes.

Si quedan metas pendientes en una receta, «Comparar desde cero» calcula
otra composición sin heredar sus ingredientes. Muestra gramos, salidas a
0 g, cambios de dosis y los ejes que se alejan. La comparación no cambia
el borrador. «Usar esta reformulación» libera la protección de la base
y conserva el vínculo con la receta, las metas, el fuego y los vetos.
«Solo mis ingredientes» impide ambas vías de incorporar ingredientes
externos. El índice de intensidad de R037 no se recalibra para estas pruebas.

Al empezar desde cero se comparan lotes completos compatibles con el alimento,
el fuego, los vetos y la báscula. La propuesta usa entre tres y seis ingredientes
de al menos tres familias. Las variantes comprueban también límites conjuntos:
por ejemplo, las dos cebollas no multiplican su presupuesto de 35 g. Son
criterios de diseño del lote, no dosis de consumo ni resultados de cata.
La selección manual y los gramos de una ficha recuperada no se sustituyen
por una propuesta. Si dos alternativas empatan en el eje objetivo y otro
rasgo las distingue, se muestra la mayor diferencia estimada.

Al afinar una receta se conserva parte de los ingredientes que le dan carácter.
«Conservar la sazón base» se activa al partir de una receta y la preferencia
se conserva al guardar. Si no hay meta de Salado, la sal queda entre el 70 y
el 120 % de la original (con los topes del lote); nunca se repone una sal
retirada ni se eleva por la fuerza una cantidad ya inferior al mínimo.
Desmarcar la opción recupera el margen anterior, no desactiva los vetos.
La comparación en g de sal/kg usa dos dosis iniciales para el mismo kilo,
corte y báscula. No se presenta como medición ni se extrapola una prueba
personal a otra fórmula. Los cambios de los demás ingredientes son g/lote.
Un refuerzo del mismo rasgo y familia conserva al menos el 60 % del ingrediente
principal si los límites lo permiten. Al reducir una nota a cero, el motor
limita cuánto puede crecer cada soporte. No añade perejil, azúcar ni otra base
solo para diluirla: identifica el aporte y distingue «Evitar» de un veto.
En pescado y mariscos se acotan pimienta y chiles; el fuego directo descarta
el azúcar morena como sugerencia. Estos criterios son heurísticas de diseño,
no equivalencias de sabor ni indicaciones sanitarias.

Las propuestas comparan las fórmulas completas en los ejes activos, contando
también los objetivos cero. No se antepone una variante cuando otra mejora
algún objetivo sin empeorar ninguno. Entre opciones con compensaciones
similares cuentan la afinidad, la técnica y el cambio respecto de la base.
Un contraste opcional no equivale a una mejora de las metas.
Las adiciones se aceptan una a una. Un segundo ajuste vuelve a comprobar
las metas ya alcanzadas (margen de 0.1 sobre 5; un cero exige cero en la
lectura) y muestra las que siguen pendientes. Entre alternativas equivalentes
se prefiere mantener la guía de dosis. Si la primera la pierde, se reserva
otra opción con guía cuando existe una alternativa válida que acerca al objetivo.
Con «Sin picante», la propuesta no optimiza notas tostadas como sustituto
del humo: el humo de cocción no se suma al radar de la mezcla seca.

El reparto automático evita crear restos inferiores a 3 g sin aumentar una
pizca existente ni saltarse el tope de una especia. «Simplificar» permite
revisar y aceptar una retirada cuando el lote sigue sumando 100 g, respeta
las metas y no desplaza notablemente otros rasgos. No elimina ingredientes
al arrastrar ni al recuperar fichas. El radar conserva la transformación
inicial hasta soltar el puntero, incluso si cambia un aviso durante el gesto.

El rendimiento de «Calcular dosis» se calcula exclusivamente con pesos de una
prueba propia: alimento cubierto = peso del lote × alimento de prueba / mezcla
empleada. Para repetirla se escala la mezcla empleada en razón del nuevo peso
del alimento. Se usa el peso previo a la cocción, sin contar la porción de
control. La orientación inicial es independiente: los máximos por ingrediente
solo pueden reducir una dosis estimable. Si falta base, se guía una prueba en
una porción. «Medir con el frasco» resta el peso posterior del inicial y
requiere una diferencia positiva medible y el peso de la porción. No se
extrapolan dosis de productos comerciales.

Los números de ficha identifican entradas del portal, no expedientes de
producción. Las estimaciones de uso no sustituyen pruebas de cocina ni validación
de rendimientos.

## Criterios de porcionado y rendimiento · revisión local 2026-12-16

Los datos por preparación viven en `portal/data/quick-cooks.ts`. El porcentaje
relaciona peso crudo de entrada y carne cocida comestible: no se vuelve a
descontar el hueso, la grasa o la cocción. Cuando solo existe un rendimiento
neto, no se inventa un desglose. «Cómo se calculó» identifica el corte, la
fuente y las aproximaciones. Los valores son de planeación, no garantías.

- Para cortes limpios a la parrilla se usan las [tablas de cocción del USDA](https://www.ars.usda.gov/ARSUserFiles/80400525/Data/retn/USDA_CookingYields_MeatPoultry.pdf).
  Para pollo, pavo, pescado, camarón y espaldilla, la
  [guía de compra del USDA](https://foodbuyingguide.fns.usda.gov/files/Reports/USDA_FBG_Section1_MeatsAndMeatAlternatesYieldTable.pdf).
  La pechuga usa el solomillo como aproximación; las piezas de pollo incluyen
  piel y el pavo no. El camarón se pesa pelado y desvenado, sin hielo.
- La [placa de res ahumada](https://www.nationalbeef.com/wp-content/uploads/2025/10/Project-BBQ_OpportunityGuide_ShortRibs.pdf#page=4)
  usa el rendimiento deshuesado. Para brisket se distingue el [peso entero antes del recorte](https://meat.tamu.edu/texas-bbq/meat-selection/)
  del [peso ya recortado](https://www.iastatedigitalpress.com/mmb/article/18281/galley/16328/view/#page=7).
  En costillar de cerdo ambos métodos son aproximaciones: el ahumado se
  contrasta con [porciones de costillar de lomo de Weber](https://www.weber.com/US/en/blog/grilling-inspiration/best-on-the-block-baby-back-ribs/weber-29701.html);
  el horno usa como referencia las costillas tipo spareribs de la guía de compra,
  no una medición específica de la receta de lomo.
- Las sugerencias por adulto toman como orientación [porciones de servicio BBQ](https://www.harpersbbq.com/catering.html)
  y [eventos con o sin guarniciones](https://www.angrymoosebbq.com/blog/how-much-bbq-per-person-catering/).
  Con acompañamientos se proponen 150–180 g; sin ellos, 225 g. Hamburguesas:
  100 g cocidos (sencilla) o 200 g (doble). La opción abundante de 250 g es
  una preferencia de planeación, no una recomendación nutricional. Cualquier
  porción manual sustituye a la sugerencia, no se multiplica de nuevo.
- Recetario y Fuego comparten el cálculo activo. La receta impresa conserva
  el tiempo orientativo por tanda y la temperatura. Ni las horas de cocción ni el combustible se
  multiplican por persona o por kg.
