# Carne, Fuego y Recetario · recorridos conectados

Tienda sigue primero. Recetario (`#recetas`), Carne (`#carne`) y Fuego
(`#planificador`) usan 14 entradas de `portal/data/quick-cooks.ts`. El
portal conserva la preparación, personas, inclusión de guarniciones y
porción manual mientras navegas. Cada preparación conserva su porción manual
mientras dura la visita. No se transfieren datos de cálculo a Tiendanube.

- **Carne.** La meta es peso cocido comestible, sin hueso. Se divide entre el
  rendimiento del corte para estimar la compra, redondeando a 50 g o a piezas
  completas. La [guía de compra USDA](https://foodbuyingguide.fns.usda.gov/Appendix/ResourceAppendixB)
  separa esos dos pesos; la [tabla 2 de University of Georgia Extension](https://openscholar.uga.edu/nanna/record/24508/files/B1039.pdf#page=16)
  muestra varios tamaños de porción cocida para parrilladas. El valor inicial
  de Lumbre es 150 g cocidos por persona con guarniciones (110 g para
  hamburguesa), editable. No es una ración oficial ni un rendimiento medido
  en cocina. Los factores y sus fuentes se muestran en «Cómo se calculó».
  El chorizo sigue siendo opcional y no modifica el peso de res.
- **Fuego.** La vista rápida solo pide preparación y equipo, y ofrece ahumar
  u hornear para el costillar de cerdo. Usa un kettle de 57 cm con briquetas
  por defecto, las referencias Weber cuando corresponden y los rangos
  aproximados de Lumbre en los demás casos. El nivel de combustible es para
  una tanda y no escala automáticamente con el peso. En offset, el estimado
  es únicamente de leña; la carga inicial de carbón depende del equipo y no
  se suma como otra cocción completa. Los montajes no compatibles no muestran
  cantidades. El horno eléctrico no genera un cálculo de combustible.
- **Recetario.** Fichas 103–116, redactadas para este flujo en
  `portal/data/quick-recipes.ts`: ingrediente principal por peso, método,
  punto de cocción, mini recetas de guarniciones, marinados opcionales en
  tres preparaciones, producto Lumbre y fuentes. Cada receta muestra la
  cocción en un rango separado de preparación y reposo. Las personas iniciales
  son las de la tanda; el cálculo de un grupo personalizado se distingue en
  pantalla sin reescribir las cantidades de la ficha. Son propuestas
  no probadas en cocina y no publican fórmulas ni presentan sus dibujos a tinta
  como resultados de cocina. Cada tarjeta y ficha (incluido el PDF) usa una
  [ilustración técnica propia](RECIPE_ILLUSTRATIONS.md). Las fichas antiguas 001–102 y sus fotos se conservan en el
  repositorio; no se sirven como parte de esta edición estática.

El planificador avanzado (`#planificador-avanzado`) conserva el editor y sus
planes guardados. Cuando se abre desde la estimación rápida, lleva el equipo,
el combustible y el método compatibles para una tanda. Si ya hay un borrador,
se pide confirmar antes de cargar esos ajustes. Blend Creator queda como
herramienta independiente y no cambia al seleccionar un platillo.

Los números de ficha identifican entradas del portal, no expedientes de
producción. Las estimaciones de uso no sustituyen pruebas de cocina ni validación
de rendimientos.
