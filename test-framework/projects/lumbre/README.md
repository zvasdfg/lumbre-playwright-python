# Lumbre · catálogo numerado de pruebas

Revisión de colección: **2026-12-16**. Una sola suite activa, con la
separación original: core reutilizable, proyecto, POMs/componentes, datos y tests.
Este documento define casos y cobertura; el [README principal](../../../README.md)
define instalación, ejecución local/headed/CI, destinos y evidencia de releases.

~~~text
projects/lumbre/
├── components/                 fire_almanac, fire_planner, ingredient_lab: acciones
├── pages/home_page.py          Navegación y composición, sin oráculos de negocio
├── data/cases.py               Entradas independientes del modelo probado
├── support/specialized.py      Adaptador técnico de ocho grupos seriales
├── conftest.py                 Contextos limpios, viewports y protección de destino
└── tests/
    ├── test_architecture.py    Cuatro contratos estructurales
    └── ui/
        ├── home/              Navegación, accesibilidad, recuperación, impresión
        ├── recipes/           Catálogo, búsqueda, fichas y referencias de producto
        ├── ingredient_lab/    Selección, gramos, perfil sensorial y mezclas locales
        ├── fire_planner/      Configuración, combustible, etapas y planes locales
        ├── almanac/           Documentos, notas, zoom, teclado y recuperación
        └── commerce/          Catálogo local y tienda externa de solo lectura
~~~

## Cómo leer el catálogo

Cada archivo test_ui_NNN_*.py declara su mismo ID mediante @pytest.mark.case.
Un ID es un comportamiento; sus parámetros generan varias ejecuciones. Los
huecos son IDs retirados, no pruebas omitidas. No se reciclan para otros fines.
No hay suite lumbre_static ni pruebas del backend eliminado. Algunas referencias
históricas fueron reescritas por seguridad: no se garantiza recuperar cualquier
antiguo checkpoint por su hash ni se debe mezclar historia previa a la limpieza.

En la tabla, **N** cuenta ejecuciones Chromium de la colección actual. Salvo
STORE, todos son portal. **M** va a la matriz, **S** al grupo serial y **C** se
repite además en Firefox/WebKit. Sin letra: lane general. C no es otro caso.
La colección completa tiene 747 ejecuciones: 723 framework/portal y 24 STORE
opt-in. Descubrir/coleccionar no demuestra PASS.

## Casos UI, en orden de ID

| ID | Componente | N / lane | Resultado observable |
| --- | --- | --- | --- |
| UI-001 | home | 2 | Bienvenida compacta, catálogo primero, compra externa y accesos a herramientas |
| UI-002 | recipes | 8 | Filtros, búsqueda, vacío y recuperación |
| UI-003 | recipes | 2 | Consulta sin coincidencias y limpieza |
| UI-006 | recipes | 2 | Búsqueda por título real |
| UI-012 | fire_planner | 6 | Defaults por método, persistencia e impresión vigente |
| UI-015 | ingredient_lab | 2 | Editor único, búsqueda, dos gráficas, reparto de gramos, alias y eliminación |
| UI-016 | ingredient_lab | 60 M | Buscar, abrir y cerrar la ficha, seleccionar y retirar cada ingrediente |
| UI-017 | ingredient_lab | 2 | Doce ingredientes como máximo; retirar uno libera lugar y conserva 100 g |
| UI-018 | ingredient_lab | 2 | Duplicados: abrir o renombrar la ficha; crear una variante sin modificar el original |
| UI-019 | ingredient_lab | 2 | Mezcla local sin mutación remota |
| UI-020 | ingredient_lab | 2 | De la selección provisional a dos ingredientes y 100 g; deshacer vuelve a impedir el guardado |
| UI-021 | ingredient_lab | 2 | Al retirar un ingrediente se reparten los gramos entre los restantes sin cambiar objetivos; deshacer restaura la fórmula |
| UI-022 | ingredient_lab | 2 | Ficha local con documento, alias, gramos y dos gráficas de intensidad |
| UI-026 | recipes | 2 | Abrir la receta seleccionada |
| UI-028 | home | 3 | Nombre y compra del primer producto sin scroll en 320×640, 390×667 y 390×844; sin overlays ni desbordamiento |
| UI-029 | recipes | 2 | Escape cierra ficha y devuelve foco al disparador |
| UI-030 | commerce | 2 | Cuatro productos de producción en catálogo local |
| UI-031 | ingredient_lab | 2 | Sesenta ilustraciones bajo demanda, recorte del buscador, pigmento, lámina A/B y retorno del foco |
| UI-032 | commerce | 2 | Cuatro fotos de producto distintas y cargadas |
| UI-033 | fire_planner | 2 | Eliminar/deshacer, recargar, duplicar y cancelar |
| UI-034 | recipes | 1 M | Las 14 fichas del recetario rápido a 390 px, contenido y foco |
| UI-052 | home | 2 | Privacidad local y compra externa en footer |
| UI-053 | recipes | 2 | Paginación, producto vinculado y retorno al contexto |
| UI-054 | ingredient_lab | 2 | Cerrar y reabrir la búsqueda de comino y agregarlo desde su ficha |
| UI-055 | almanac | 2 | Límites del lector e imágenes |
| UI-060 | ingredient_lab | 2 | Vista A4 guardada y llamada a imprimir |
| UI-063 | home | 12 | Primera navegación a seis anclas en dos tamaños |
| UI-064 | fire_planner | 48 M | Equipos, objetivos y combustible válido con presupuesto |
| UI-065 | fire_planner | 10 | Soportes, unidades y etapas ordenadas |
| UI-066 | fire_planner | 1 | Máximo de 12 etapas y retiro |
| UI-067 | ingredient_lab | 2 | Cambiar de fuego mantiene los gramos y objetivos, pero genera una ficha independiente |
| UI-068 | ingredient_lab | 2 | Peso de cuatro pimientas en los diez ejes: contraste entre objetivo e intensidad al mover una barra y retirar un ingrediente |
| UI-069 | ingredient_lab | 6 | Coincidencia de ingredientes de LMB-F-004: por debajo del umbral del 80 %, 83 % y 100 % |
| UI-070 | ingredient_lab | 7 | Borradores anteriores con cantidades inválidas, adaptación explícita a 100 g, deshacer y validación del alias |
| UI-071 | fire_planner | 8 | Cambiar configuración invalida impresión anterior |
| UI-072 | fire_planner | 4 | Reemplazar/copiar un plan y recargar |
| UI-073 | fire_planner | 2 | Protección frente a otra pestaña |
| UI-074 | fire_planner | 3 C | Límites de duración y recuperación |
| UI-075 | fire_planner | 1 C | Transición a preset rápido |
| UI-076 | commerce | 2 C | Ficha modal aísla fondo y restaura foco |
| UI-077 | ingredient_lab | 4 C | Chunk abortado/503, espacio reservado y dos recuperaciones |
| UI-078 | home | 1 S | Aceptación estática y PDFs representativos |
| UI-079 | home | 1 S | Almacenamiento corrupto, denegado y sin cuota |
| UI-080 | fire_planner | 1 S | Objetivos, incompatibilidades y ficha imprimible |
| UI-081 | fire_planner | 1 S | Controles primarios, defaults, unidades y planes |
| UI-082 | fire_planner | 1 S | Estimaciones de cada combustible |
| UI-083 | fire_planner | 1 S | Tamaño kettle y combustible |
| UI-084 | fire_planner | 1 S | Referencias/defaults Weber y sus límites |
| UI-085 | recipes | 1 S | Ir al producto y volver a receta |
| UI-086 | commerce | 16 STORE | Cuatro destinos de compra × dos tamaños × tarjeta/ficha |
| UI-087 | commerce | 8 STORE | Galerías de cuatro productos × dos tamaños |
| UI-092 | almanac | 264 M | 132 láminas × dos tamaños: imagen cuadrada, ordinal, 059 único, lectura en texto, nota editorial, desborde y vuelta a la imagen |
| UI-093 | almanac | 16 | Ocho láminas × dos tamaños, incluidas 105, 106 y 132: zoom, ajuste y reinicio del desplazamiento |
| UI-094 | almanac | 2 C | Flechas, límites, Escape y foco en disparador |
| UI-095 | almanac | 2 C | Cerrar/reabrir, scroll, Atrás/Adelante, foco de destino y lectura al cruzar el umbral de 850 px |
| UI-096 | home | 6 C | Chunks de almanaque/receta/producto abortados/503 y recarga |
| UI-097 | almanac | 4 | Imagen abortada/503 y recuperación al revisitar |
| UI-098 | almanac | 34 | Diecisiete láminas × dos tamaños: nota editorial y destino de la fuente |
| UI-099 | ingredient_lab | 12 | Tres, seis o doce ingredientes × dos tipos de fuego × dos tamaños: persistencia, variante y deshacer |
| UI-100 | fire_planner | 4 | Cocción/horneado/reposo, °C/°F y ficha tras recargar |
| UI-101 | home | 8 C | Teclado/foco/Escape en cuatro diálogos × dos tamaños |
| UI-102 | home | 2 | IDs únicos, alt, nombres de controles y referencias ARIA |
| UI-103 | home | 8 | PDF: cuatro productos, receta, dos blends y plan |
| UI-104 | almanac | 2 | Chunk lento: busy explícito y planificador aún usable |
| UI-105 | home | 15 | Retícula en 320/390/768/1024/1440 px, atajos visibles, Almanaque sin superposición, Escape, ficha explícita y contraste del resultado |
| UI-106 | ingredient_lab | 4 | Lotes anteriores de 150 y 200 g sin reescalar y conversión voluntaria de variantes a 100 g |
| UI-107 | recipes | 2 | De la ficha de cerdo a costillar, compra para 8 y estimación de fuego sin elegir de nuevo |
| UI-108 | ingredient_lab | 2 | Un solo editor: búsqueda y teclado, arrastre, deshacer, precisión de 0.01 g y ficha recuperada sin perder los objetivos |
| UI-109 | fire_planner | 2 | Mismas 14 preparaciones, porción y personas en Carne, Fuego y Recetario; acompaña sin cambiar el peso de res |
| UI-110 | fire_planner | 2 | Fuego rápido por equipo, confirmación de kamado, offset, horneado, incompatibilidades y etiquetas del editor avanzado a 320 px |
| UI-111 | home | 4 | Orden de menú y secciones, compra sin scroll, accesos de Método, teclado, foco e historial |
| UI-112 | recipes | 2 | Tandas de costillas, brisket y pulled pork, grupo explícito frente al sugerido, porción cocida frente a compra cruda, guarniciones y marinados |
| UI-119 | ingredient_lab | 2 | Búsqueda por alias y tildes, alternativas, borrador independiente y recuperación de ingredientes y fichas |
| UI-120 | almanac | 2 | Diez consultas cotidianas, búsquedas por número (106 y 132) y título, resultado vacío y desplazamiento con zoom |
| UI-122 | home | 4 por motor | Primer toque o clic en 320 y 390 px, sin desborde en los calculadores ni al cargar el Laboratorio |
| UI-123 | recipes | 2 | Búsqueda de costillar de cerdo: horno en tarjeta, ficha y sugerencias; método explícito incompatible no se ofrece |
| UI-124 | recipes | 2 por motor | Horno → ahumado → horno en la misma sesión, directo y vía Carne, sin sustituir el equipo |
| UI-125 | fire_planner | 4 | Equipo y combustible en salto a avanzado para cuatro equipos |
| UI-126 | home | 4 | Atajos en dos columnas y primera compra sin scroll |
| UI-129 | almanac | 2 | Lectura en texto, copia manual si falla el portapapeles, reanudación al recargar, portada y cierre de enlace directo |
| UI-132 | home | 1 por motor | Cierre del menú móvil al actuar fuera o pulsar Escape |
| UI-133–135 | fire_planner | 3 | Protección del borrador, equipos alternativos sin perder el peso ni cambiar el método y confirmación del montaje |
| UI-136 | recipes | 2 | «Ya tengo la carne» en 390 y 1440 px: kg/g, porciones y guarniciones, peso inválido o insuficiente, receta, combustible y borradores por corte |
| UI-137 | recipes | 2 | Buscador visible antes de los filtros, teclado, limpieza y conservación de categoría en 320 y 390 px |
| UI-138 | recipes | 2 | Lista personalizada en pantalla, copia e impresión de una hoja, con pan, guarniciones y peso disponible |
| UI-139 | home | 1 | Entrada móvil directa al Recetario sin descargar frascos; Tienda usa miniaturas y la ficha, el original |
| UI-140 | recipes | 2 | Receta y PDF por grupo o peso disponible: hamburguesas, costillar, carne asada, selección de guarniciones y símbolo en tinta |
| UI-141 | ingredient_lab | 12 | Seis recorridos en dos tamaños: diez objetivos independientes, siete ejemplos y recuperación, Ahumado 5 / Terroso 0 e impresión, contrapunto opcional, báscula y vetos, actualización de perfil sin duplicar ni perder la bitácora |
| UI-142 | ingredient_lab | 2 | Dosis por peso, pescado, camarón, otros mariscos, salmuera, repetición y lote insuficiente |

Fuentes ejecutables: [home](tests/ui/home), [recipes](tests/ui/recipes),
[ingredient_lab](tests/ui/ingredient_lab), [fire_planner](tests/ui/fire_planner),
[almanac](tests/ui/almanac), [commerce](tests/ui/commerce).

## Core y arquitectura

| ID | N | Contrato |
| --- | --- | --- |
| FRAMEWORK-001 | 7 | Settings, normalización y destinos por worker |
| FRAMEWORK-002 | 4 | OpenAPI: documento, request y response sintéticos |
| FRAMEWORK-003 | 1 | Registro de pasos/valores/evidencia |
| FRAMEWORK-004 | 1 | Core no importa proyectos |
| FRAMEWORK-005 | 1 | Templates/POMs respetan separación de responsabilidades |
| ARCH-001 | 1 | Numeración e identidad de casos |
| ARCH-002 | 1 | Imports y separación de proyecto/core |
| ARCH-003 | 1 | Discovery y selección segura de destinos |
| ARCH-004 | 1 | POMs sin oráculos de negocio |

Los cinco IDs del core ocupan cuatro archivos; la regla un archivo/un ID UI
pertenece al proyecto, no describe todos los módulos de infraestructura.

## Selección y partición sin duplicar suites

Los markers funcionales son planner, laboratory, recipes, almanac, navigation y
commerce. portal/store separan el preview del servicio externo. matrix y sus
submarkers seleccionan catálogos finitos; specialized selecciona los ocho grupos
seriales. accessibility/print_pdf seleccionan contratos transversales.

| Selección de CI | Ejecuciones |
| --- | --- |
| framework_unit or (portal and not matrix and not specialized) | 342 |
| portal and matrix | 373: planner 48 + ingredientes 60 + recetas 1 + almanaque 264 |
| portal and specialized | 8 |
| portal and cross_browser | 35 por motor; ya incluidas en Chromium general |
| store | 24, ejecución manual de solo lectura |

Los ocho grupos seriales llaman scripts retenidos mediante support/specialized.py;
no son otra suite ni ocho únicas interacciones. UI-034 recorre el recetario
completo en una ejecución. UI-092 sí parametriza cada documento/tamaño.
La selección `portal and almanac` reúne 330 ejecuciones: las 264 de UI-092
y 66 del grupo general. La portada es una opción adicional, no un documento.
Los conteos no deben intercambiarse con el número de comportamientos.

## Contratos y límites actuales

Laboratorio: se parte de cero o de un ejemplo explícito. El cambio de un objetivo
no mueve los otros nueve ni incorpora ingredientes por sí solo. «Por peso»
contrasta los objetivos con las diez intensidades estimadas en seco. El
[modelo sensorial](../../../portal/data/ingredientes/METHODOLOGY.md#sensory-model)
usa la proporción y la potencia de cada ingrediente por rasgo, una curva de
saturación de 0 a 5 y una ligera atenuación del amargor por salado y dulce.
La escala es fija: ni se exige un 5 por mezcla ni se impide que haya varios.
«Por ingrediente» y las fichas sin cantidades conservan dos diagramas
cualitativos. Cambiar de lectura debe conservar los gramos y los objetivos.
Las restricciones y la dosis no se deducen del radar. Estas comprobaciones
verifican el comportamiento del portal, no la percepción en una cata.

El primer ingrediente es provisional. Con 2–12 seleccionados se comprueba
el reparto de exactamente
100 g según la báscula, incluidos retiros, vetos y deshacer. También se prueba
la actualización voluntaria de objetivos sin duplicar los mismos gramos, y la
conservación del alias y la bitácora. Los pesos de prueba no son recomendaciones.

Con el preview local en 3001 (o con `BASE_URL` apuntando al puerto elegido), desde la raíz:
- `python portal/scripts/test-lab-guided.py`: lectura por ingrediente y por peso sin alterar la fórmula, ejemplo, dosis, dos mezclas,
  posición de «Guardar mezcla» bajo el total, comparación de diez rasgos,
  notas, restauración y reapertura en otra pestaña.
- `python portal/scripts/test-lab-mixer.py`: acciones con mouse, pantalla táctil,
  teclado y movimiento reducido, aceptación de sugerencias, aporte terroso
  residual, exclusiones, protección y liberación de la sazón base, conservación
  de 100 g y recarga. La variable opcional
  `LAB_SCREENSHOTS` indica dónde guardar capturas de ambos tamaños.
- `python portal/scripts/test-lab-range-precision.py`: clic junto al tirador,
  décimas, extremos y arrastres táctiles y de escritorio en tres motores.
- `python portal/scripts/test-lab-radar-drag.py`: precisión por eje y estabilidad
  del arrastre al cambiar el contenido del panel.
- `python portal/scripts/test-lab-dose-guide.py`: diferencia de pesos del frasco,
  validaciones, repetición de una prueba y traspaso a receta e impresión.
- `python portal/scripts/test-recipe-continuity.py`: receta con mezcla por carne
  y combustible, equivalencia de dosis, cambio de peso, precisión de la báscula,
  lista imprimible, invalidación de pruebas ocultas y desvinculación de la mezcla.
- `python portal/scripts/test-recipe-decimal-weight.py`: pesos con punto y coma decimal,
  cambio g/kg, transferencia a receta, lista y combustible, muestra de menos de
  una porción en pantalla e impresión y aviso por debajo de 1 g.
- `python portal/scripts/test-recipe-mix-focus.py`: confirmación de la mezcla bajo
  la barra fija al abrir y volver a enfocar la ficha en WebKit, Chromium y Firefox
  a 320 y 390 px.
- `python portal/scripts/test-recipe-seasoning.py`: las 14 fichas originales y
  sus variantes con sal o marinada en 390 px, con porciones, acompañamientos,
  pasos y avisos en pantalla y en estilos de impresión.
- `python portal/scripts/test-sheet-recovery.py`: simula un 404 de la ficha,
  comprueba el cierre por teclado, el foco, el acceso al producto y el borrador.

Salvo la prueba de las 14 fichas, estos scripts cubren 320 y 1280 px.
Se ejecutan por separado y no forman parte del conteo de pytest.

UI-077 mantiene el espacio del panel al fallar; controla la descarga, comprueba
dos documentos nuevos con wait_for_url y una identidad por documento, conserva
almacenamiento y no usa force/sleep para esconder intercepción de puntero.

Los PDF se validan por texto/códigos, páginas, imágenes y límites de origen del
texto; esto no prueba ausencia de todo solapamiento o recorte. DOM/teclado no es
auditoría WCAG completa. Viewports no son teléfonos físicos. No se cubren todos
los subconjuntos de ingredientes ni valores continuos de gramos/temperaturas.
Modelos puros complementan UI con 8,640 configuraciones y 1,770 pares.

STORE visita páginas públicas, nunca carrito/pagos/pedidos/inventario ni sesiones
de administración. Checkout, envíos y correos requieren un sandbox autorizado.
Para resultados realmente ejecutados y fallos históricos, ver
[CHANGELOG](../../../docs/CHANGELOG.md); no inferir PASS de este inventario.
