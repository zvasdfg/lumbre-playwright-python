# Láminas de observación del Blend Creator · observation-r001

Esta revisión extiende a los 60 ingredientes el piloto local aprobado para
chile ancho, chile pasilla, romero y ajo granulado. El Recetario, la tienda,
los datos de composición y el cálculo de mezclas quedan fuera del alcance.

## Lectura de una lámina

- **A · Vista general:** forma del ingrediente o materia prima de referencia.
  Es la única vista mostrada en las tarjetas, para no encoger dos dibujos
  dentro de una miniatura.
- **B · Detalle:** ampliación de un rasgo observable, otra vista o la
  presentación procesada. Por ejemplo, diente de ajo y gránulos secos son
  dos vistas de referencia, no un corte de la misma pieza.
- En la ficha ambas vistas incluyen su descripción en texto. El rojo
  identifica los señalamientos contrastados del piloto y las letras A/B.
  Las láminas son **esquemas sin escala**, no mediciones ni una guía de
  identificación por origen, variedad o proceso de producción.

El JPG maestro conserva línea negra, un fondo blanco y separación clara entre
vistas. En pantalla el tono orientativo de `portal/data/ingredient-tones.ts`
aparece en el trazo, una capa corta de pigmento junto a las formas y una
muestra pequeña. La capa parte de la tinta y deja sin pintar el papel y las
zonas transparentes: no modifica los archivos, la composición ni el encuadre
de la lámina. Las pimientas tienen tonos distintos que acompañan su nombre; una
tonalidad por sí sola no acredita identidad, origen o ahumado. Las leyendas de
`portal/data/ingredient-observations.ts` describen las dos vistas.

## Entradas, medios y conservación

- Fuente de IDs y nombres: `portal/data/ingredientes/*.json`.
- Fuente de arte: cuatro láminas aprobadas reutilizadas sin modificar los JPG
  y 56 pares nuevos generados como dibujos con ImageGen integrado. Las
  ilustraciones previas en color ayudaron a reconocer la forma; su acabado
  no se reutilizó. Ver el [registro de prompts](INGREDIENT_OBSERVATION_PROMPTS.md).
- Un JPG de 900 × 600 px por ID en
  `portal/public/editorial/ingredient-illustrations/observation-r001/`;
  el mismo archivo se carga de forma diferida y se reutiliza en tarjeta y
  ficha. El navegador encuadra A sin generar un segundo archivo.
- El piloto SVG, los originales PNG de generación y la edición
  [color-r001](INGREDIENT_ILLUSTRATIONS.md) se conservan en el archivo local
  de trabajo. Los JPG a color y las fotos históricas no se sirven en esta edición.
