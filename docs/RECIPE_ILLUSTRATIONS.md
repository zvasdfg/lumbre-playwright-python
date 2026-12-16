# Ilustraciones del Recetario y Blend Creator · ink-r001

**Alcance:** revisión local de la presentación del portal. No cambia recetas, tiempos, ingredientes, fórmulas, productos ni imágenes de la tienda. No constituye publicación ni validación culinaria.

## Recetario

Se usó la lámina 043 del Almanaque (`portal/public/editorial/almanac/page-043.jpeg`) como referencia de trazo, no como fuente de un dato. Se generó un dibujo independiente por receta con ImageGen, con contornos en tinta negra, tramas, retícula de construcción tenue y papel blanco. No se reutilizó la composición de la lámina. Las líneas de cota no indican medidas reales.

Las imágenes de las fichas 103–116 están en `portal/public/editorial/recipe-illustrations/ink-r001/`, con el nombre `recipe-<id>.jpg`. Los originales PNG de 1536 × 1024 quedan preservados en el historial local de generación; las fichas y la impresión conservan los JPEG de 900 × 600 px. Las tarjetas cargan la misma lámina con texto alternativo al acercarse al Recetario y ofrecen una variante `recipe-<id>-450.jpg` de 450 × 300 px. Las fotos de recetas 001–102 se conservan como archivo; no se sirven en esta edición.

Para reproducir las miniaturas de recetas y productos y la copia pequeña del logo desde sus originales, ejecutar en macOS desde la raíz `node --experimental-strip-types portal/scripts/resize-card-images.mjs`. Los derivados se versionan; el build no necesita herramientas de imagen.

### Prompt común

> Use case: scientific-educational. Asset: a single 3:2 landscape illustration for Lumbre's online recipe cards and printable recipe sheets. Image 1 is a STYLE reference only. Do not copy its layout, colors or content. Draw a field-notebook engineering specimen in pure black ink on a bright pure white background, as if by hand with fine nib. Accurate clear silhouette, tapered contour, restrained stippling and short irregular crosshatching, sparse pale dotted construction grid, 2 subtle witness lines with tick marks, generous clean negative space. A single centered main specimen, fully inside the frame with at least 12 percent whitespace on every side, readable on a small phone. Flat scan of a pen drawing: no photo, 3D render, colored ink, beige paper, dark backdrop, dark filled-in background, shadows cast by objects, gradients, border, text, numerals, logo, UI or watermark.

### Especímenes por ficha

- **103:** Carne asada: a thin elongated grilled arrachera/skirt steak, natural uneven taper, with four small oblique slices fanned off one end, visible straight fine muscle fibers and modest parallel grill lines. One unified specimen. No plate, no vegetables, no props.
- **104:** Boneless ribeye: one thick circular-to-oval steak, shown in a low 3/4 perspective with a readable curved seam separating the center eye from the crescent cap and restrained fine marbling. No T-shaped bone, no cutlery or other specimens.
- **105:** Hamburger: one compact classic assembled burger in precise low three-quarter elevation, softly domed bun, a single broad ground beef patty, thin lettuce and tomato layers held in plausible proportions. One burger, no cheese pull, fries or plate.
- **106:** Beef plate short ribs: one broad low slab of three-bone beef plate ribs, dense meat section above three short broad parallel bones only, heavy squared profile and a subtle smoky bark shown as light ink stipple. No pork rack, no tomahawk steak, no extra bones.
- **107:** Smoked brisket: a believable long whole beef packer brisket with a tapered flat adjoining one rounded thicker end, low three-quarter view; three broad adjacent slices cut from the flat show parallel grain and a thin outer bark. No ribs, bones, vegetables, knives or chopping board.
- **108:** Pork baby back ribs: one curved rack of 8–10 slender evenly spaced parallel ribs attached to one shallow narrow loin-rib slab; a few rib ends visible. Shorter and more arched than beef plate, with delicately stippled surface. No detached pieces or garnish.
- **109:** Grilled pork loin steaks: two compact boneless pork loin cutlets, each around the size of a hand, neat oval profiles and one thin outer fat edge, an ordinary slight overlap. Thin parallel grill marks and very little marbling. No bones or plate.
- **110:** Pulled pork: one small low mound of slow-cooked pork shoulder torn into irregular coarse fibers with a couple of larger short bark fragments. Distinct bundles of shredded meat, never noodles, nest, hay or a bowl. Quiet three-quarter technical view.
- **111:** Whole roast chicken: one intact eviscerated dressed bird (not alive), breast facing up, exactly two recognizable tucked wings and two drumsticks naturally attached, very subtle pen strokes for crisp skin. No head, feathers, stuffing or utensils.
- **112:** Roasted chicken pieces: one clearly recognizable bone-in thigh and one clearly recognizable drumstick, detached from one another and arranged side by side. Marked differences in shapes: broad triangular thigh and tapering drumstick with one rounded end. No extra joints or garnish.
- **113:** Boneless chicken breast: two separated skinless breast fillets with tapered pointed ends, one slightly in front of the other. Mild thin diagonal grill marks and a light sketch of muscle fiber; no animal limbs, skin, visible bones or plate.
- **114:** Roasted whole turkey: a single dressed turkey in a three-quarter technical view, broad full breast, proportionally large body, two visible attached legs and small naturally tucked wings. No head, feathers, stuffing, platter, garnish or hands.
- **115:** Grilled fish fillet: a single oblong, slightly tapering firm finfish fillet. Reveal the long white flake structure at one end and restrained thin grill lines over the smooth cut side. A fillet only, not a whole fish; no head, tail, fins, lemons or props.
- **116:** Grilled shrimp: three curled peeled shrimp with accurate segmented prawn anatomy and plausible tight C silhouettes, separate and fully visible, no heads, legs, antennae, skewers or dish. Sparse construction ground lines and delicate stippling.

## Blend Creator

El piloto de vectores en tinta (`portal/static/ingredient-plate.tsx`) quedó como antecedente, sustituido por las [láminas a color por ingrediente](INGREDIENT_ILLUSTRATIONS.md). No afectó las imágenes del Recetario.
