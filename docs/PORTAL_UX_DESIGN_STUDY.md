# Evaluación UX/UI simulada del portal · r001

**[Lista vigente de hallazgos y pendientes](#seguimiento-vigente)** · actualizada el 16 de diciembre de 2026. Las observaciones originales se conservan como referencia.

Segunda perspectiva sobre [los recorridos de decisión de primera visita](PORTAL_JOURNEY_STUDY.md), después de unificar los botones rojos y corregir sugerencias incompatibles y el regreso a la ficha del sazonador. Se evalúa la compilación local posterior a esos cambios; no se cambió el portal para este estudio.

## Método y alcance

Se ejecutaron 100 escenarios con perfiles ficticios distintos (de 2 a 21 años de experiencia en diseño): 25 de navegación y accesibilidad, 25 de Tienda/Recetario/impresión, 25 de calculadores y 25 de Blend Creator/Almanaque. Cada recorrido tiene un nombre, un encargo distinto, un registro de acciones/evidencia y una propuesta de mejora o conservación. Los perfiles y comentarios no representan entrevistas ni votaciones de diseñadores reales.

Chromium hizo 96 visitas; Firefox y WebKit hicieron dos cada uno. Hubo 50 recorridos en anchos móviles. Se probó con contextos limpios, teclado, cambio de orientación, movimiento reducido, colores forzados, impresión emulada y cambios de estado según el escenario. No es una auditoría completa de WCAG ni una medición de conversión, uso en equipos físicos o representatividad. La red está limitada al portal local; no se hicieron compras ni se contactó Tiendanube.

Resultado: 100 completadas, 556 acciones comprobadas, 100 notas individuales y 41 sesiones con fricción. Los casos se diseñaron para explorar situaciones específicas, por lo que la cifra de fricciones no se puede extrapolar a visitas reales.

## Prioridades y pruebas

- **D069:** cambiar la unidad del editor deja intacta la cifra de un ajuste manual; la guía aceptó `180 °F` tras escribir `180` con °C. El aviso está en los ajustes. Prioridad: conversión física o confirmación explícita y validación junto al campo.
- **D063:** seleccionar costillar al horno muestra un tiempo de horno y la ficha abre con el del asador; la variante deseada sí aparece más abajo. Prioridad: conservar la variante activa al abrir la ficha.
- **D035/D025/D030:** el historial cambia de sección sin necesariamente cerrar la ficha visible, y la URL de una ficha no permite reabrirla. Abordar por separado el comportamiento de Atrás y los enlaces compartibles. Conservar el regreso explícito ya puesto a prueba en D029.
- **D048:** la impresión presenta la receta base, sin el cálculo personalizado visible en pantalla. Identificar ese alcance antes de imprimir; no reescalar los tiempos de la receta.
- **D076/D078/D082/D083:** buscar con y sin tildes no da lo mismo en Blend Creator; filtros, exceso de lote y alias breve podrían explicar mejor cómo recuperarse. D084/D086/D090 añaden pérdida de peso de ingrediente, borrador y fichas sin deshacer.
- **D093/D096:** el zoom del Almanaque sí existe; avanzar lo reinicia y utilizar la flecha de desplazamiento puede cambiar de lámina. Corregir el modo de lectura antes de proponer otro control de zoom.

## Correcciones aprobadas · verificación local

- **Tienda y navegación:** enlace compartible por SKU, cierre en sincronía con Atrás y retorno del foco. Las flechas separan apertura local y salida a Tiendanube. Se diferencia el contenido neto de una dosis; el rendimiento de uso queda pendiente de medición, no estimado.
- **Recetario:** conserva la página anterior al limpiar, da orientación al buscar varios platos y añade saltos internos a Ingredientes, Preparación y Acompañamientos. La ficha de costillar refleja el método de horno cuando se abre desde esa variante. D048: «Imprimir mi receta» conserva el grupo o peso disponible y adapta ingredientes y acompañamientos sin multiplicar los tiempos. Sin personalización sigue disponible la receta base.
- **Carne y combustible:** conservan porción manual por preparación, muestran errores aunque se cierre el ajuste, facilitan copiar cuando se deniega el portapapeles y distinguen una tanda de referencia del cálculo incompleto del grupo. En la guía avanzada, cambiar °C/°F conserva la temperatura física también en etapas, y los avisos indican dónde resolver un error o por qué se descartó un consumo manual.
- **Blend Creator:** búsqueda sin distinción de tildes, filtros recuperables, errores junto al campo, borrador de sesión, opción de abrir o renombrar duplicados y deshacer al retirar un ingrediente o eliminar una ficha.
- **Almanaque:** último punto de lectura en la sesión, búsqueda por número/título/tema, enlaces directos y zoom persistente con desplazamiento mediante teclado. En esta primera revisión, las láminas 004, 024 y 074 dieron inicio a la lectura en texto. La cobertura actual figura en el seguimiento.

La verificación repitió los 100 IDs: 100 visitas completas, 563 acciones y una sola fricción reproducida de las 41 iniciales (D033, la falta de una medida de rendimiento por tanda). Pasaron 86 pruebas unitarias, 10 casos de regresión en los recorridos prioritarios y la comprobación del portal estático a 390 y 1440 px. Los comentarios son perspectivas ficticias; una diferencia en una prueba no es una medición de adopción.

La verificación se guardó por separado del informe original para comparar los mismos IDs sin sobrescribir evidencia. No se desplegó.

### Accesos rápidos de Tienda en móvil

La portada móvil agrupa Recetario, Calculador de carne, Calculador de combustible y Blend Creator en dos columnas bajo «Herramientas». Son enlaces con contorno, flecha de navegación y objetivo táctil de al menos 44 px; Comprar conserva el rojo sólido. En escritorio no se duplica el menú principal. Las regresiones UI-111 y UI-126 comprueban que el primer botón Comprar se vea completo a 320 × 568 px sin desplazar la página.

### Tres correcciones prioritarias del panel de 500 recorridos

- **Menú general móvil (UI-122 y UI-132):** los enlaces reciben el toque antes de cerrar el desplegable en WebKit. Escape, seleccionar un destino y actuar fuera del menú siguen cerrándolo. No cambia la cuadrícula de Herramientas.
- **Combustible → planificador avanzado (UI-125, UI-133–135):** el atajo conserva equipo, combustible y método compatibles para la tanda de referencia. No multiplica el combustible por invitado ni calcula hornos eléctricos. Un formulario que ya tiene cambios ofrece conservarlos o cargar la estimación, sin modificar planes guardados automáticamente.
- **Costillar de cerdo al horno (UI-123 y UI-124):** las búsquedas explícitas conservan la variante y su intervalo de **1 h 30 min–2 h** en tarjeta, sugerencia y ficha. Al volver de la ficha al cálculo rápido se conserva el método, sin sustituir el equipo. La búsqueda genérica mantiene el método de asador.

## Seguimiento vigente

Actualización del 16 de diciembre de 2026. Los paneles de 500 y 640 recorridos son simulaciones, no entrevistas ni métricas de demanda. Los recuentos entre paréntesis corresponden a casos de la matriz de 640 **antes** de las correcciones originales.

### Verificación local de las prioridades altas y del color · r003

Se repitieron 1,403 escenarios distintos frente a r002: 640 recorridos de regresión, 500 primeras visitas, 183 casos específicos y 80 comprobaciones visuales. Terminaron 1,402. Se eliminaron las alertas de 53 casos (33 funcionales y 20 visuales, no 53 defectos independientes). No se contaron los reintentos como usuarios adicionales. P175 sigue interrumpido: al pasar de brisket a pulled pork puede cambiar de 16 a 8 personas.

- **Recetario (UI-114):** 30 consultas sobre ingredientes y 36 sobre proteínas, huesos y método, sin las 21 y 9 alertas anteriores respectivamente. Las exclusiones se verifican también en las sugerencias y se contrastan con los ingredientes declarados del sazonador; esto no certifica aptitud alimentaria ni ausencia de alérgenos.
- **Porción manual (UI-131):** cuatro casos sin alerta, tres corregidos. Una entrada numérica incompleta bloquea la lista y el paso de cantidades al planificador. Vaciar el campo o elegir una porción válida recupera el cálculo.
- **Color en r003 (UI-108/117/126/136):** blanco como base, tinta para estructura y selección con marca, rojo sobre blanco: 9.89:1. Ejemplo de peso disponible: 6.10:1. En la portada de 390 × 844 px, el rojo exacto pasó de 6.99 % a 4.49 % de los píxeles. Es una comparación de capturas, no un objetivo de conversión. En pantallas cortas, Ver ficha ya no cubre el frasco.
- **Ajuste posterior a r003:** [B Ligera en recetas y A Tinta en las demás fichas y formularios](UX_UI_AUDIT.md#seguimiento-jerarquía-de-acciones-en-fichas-y-herramientas). Imprimir y Editar pasan a contorno negro, sin cambiar el tratamiento comercial de Comprar. Las cifras de r003 corresponden a la revisión previa.
- **Siguiente revisión:** conservar el grupo al cambiar de corte (P175), revisar el redondeo a centésimas del Blend Creator, la consulta «costillitas», Escape en resultados del Almanaque y el retorno con Atrás. Las 15 observaciones sobre una supuesta falta de impresión en el panel original no prueban un fallo: la lista personalizada se imprime desde el calculador, no desde la receta base (UI-138).

### Fuera de esta iteración

**Catálogo (prioridad baja):** por decisión del usuario, no recuperar «Alitas de pollo ahumadas» (ficha histórica 102) ni incorporar piloncillo (1). No es un sinónimo de azúcar morena. Siguen activas 14 preparaciones y 60 ingredientes.

### Resuelto en la versión local

- **Combustible:** un equipo incompatible ofrece alternativas para la misma preparación y método. Se distinguen los equipos listos de los que requieren confirmar el montaje. El cambio es explícito y conserva el peso o el grupo (UI-134).
- **Blend Creator · primer uso (10):** con la mesa vacía, el usuario puede cargar una práctica editable de 20 g basada en la lámina pública 017, con ajo y cebolla granulados. En una mezcla propia se puede previsualizar y rellenar solo los campos vacíos con un peso común. No sustituye valores escritos, no se aplica automáticamente y no permite superar 150 g (UI-108).
- **Blend Creator · búsqueda (3):** «chile de árbol», «pimentón ahumado» y «ajo en grano» encuentran su componente. Los alias solo sirven para buscar: no alteran el catálogo ni la comparación de productos (UI-119).
- **Almanaque · búsqueda (9):** el índice reconoce preguntas como «cómo acomodar las brasas» y expresiones como «grasa infiltrada» sin perder número ni título. UI-120 comprueba las diez consultas del estudio y el estado sin resultados.
- **Almanaque · accesibilidad (14):** las 105 láminas tienen versión de lectura. A las tres originales se añaden 102 adaptaciones con apartados, datos, ejemplos y relaciones visibles en los gráficos, no transcripciones literales. Se conservan la imagen y la nota editorial como elementos independientes. UI-092 comprueba el cambio de vista en cada lámina y en ambos tamaños; no equivale a una evaluación con lectores de pantalla reales.
- **Método (20):** Combustible enlaza al cálculo rápido; Geometría y Señales abren las láminas 004 y 089 sin recargar, con retorno del foco; Registro lleva a Blend Creator. UI-111 cubre los cuatro accesos.
- **Descarga móvil:** al entrar por Recetario no se descargan fotos de frascos. Las tarjetas usan miniaturas y las fichas conservan los originales (UI-139). En la comparación local, la mediana de recursos iniciales pasó de 2.63 MB a 217 kB en Tienda y a 396 kB en Recetario. [Medición](../test-framework/projects/lumbre/studies/panel500_performance.py): Chromium, 390 × 844, caché fría, cinco aperturas por ruta y condición. Es una reducción de bytes, no de tiempo garantizado: con 120 ms de demora por solicitud el primer control visible pasó de 316 a 358 ms y de 319 a 353 ms, respectivamente. Conviene medir con ancho de banda limitado antes de atribuir mejoras de velocidad.
- **Recetario:** buscador antes de los filtros, contador de resultados y limpieza que conserva la categoría (UI-137, 320 y 390 px). Las tarjetas se adaptan al espacio disponible.
- **Lista de compras (4):** las 14 preparaciones comparten el cálculo visible, la copia y la impresión. El pan no depende de las guarniciones; el peso disponible no se redondea para comprar. UI-138 verifica una hoja personalizada para hamburguesas y costillar, independiente de la ficha base. [Reglas de cálculo](CONNECTED_COOKING.md).
- **Continuidad y desborde:** alternar horno y ahumado sin arrastrar el método anterior (5) y mantener los controles dentro de la pantalla (2). Ver UI-124 y UI-122. UI-136 cubre también «Ya tengo la carne».

### Decisiones fuera de la lista de implementación

- **Requiere medición:** rendimiento de cada frasco por kg de carne. Validar la aplicación en cocina antes de sugerir cuántos frascos comprar; el contenido neto no es una dosis.
- **Retirado por decisión del usuario:** «Mi asado». El prototipo reconstruía la compra desde porciones y perdía el peso ingresado. Se mantienen los calculadores individuales y la referencia de combustible por tanda.

## Reproducción

Con el portal estático servido localmente y Playwright con los tres motores instalados:

```sh
PYTHONPATH=test-framework python -m projects.lumbre.studies.run_design_study \
  --base http://127.0.0.1:3001 --workers 7 --output /tmp/lumbre-uxui-nueva-corrida
```

La carpeta nueva recibe `index.html`, `visitas.json` y las capturas ligadas a los casos. Se puede ejecutar sólo un área con `--group navigation|commerce|planning|lab` o casos por ID con `--only D035,D063,D069`. Un error del guion se registra como interrupción, no como un fallo confirmado del portal.
