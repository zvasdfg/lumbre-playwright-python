# Evaluación UX/UI simulada del portal · r001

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
- **Recetario:** conserva la página anterior al limpiar, da orientación al buscar varios platos y añade saltos internos a Ingredientes, Preparación y Acompañamientos. La ficha de costillar refleja el método de horno cuando se abre desde esa variante. Al haber cálculo de compra, el botón indica «Imprimir receta base»; la lista personalizada se copia desde Carne.
- **Carne y combustible:** conservan porción manual por preparación, muestran errores aunque se cierre el ajuste, facilitan copiar cuando se deniega el portapapeles y distinguen una tanda de referencia del cálculo incompleto del grupo. En la guía avanzada, cambiar °C/°F conserva la temperatura física también en etapas, y los avisos indican dónde resolver un error o por qué se descartó un consumo manual.
- **Blend Creator:** búsqueda sin distinción de tildes, filtros recuperables, errores junto al campo, borrador de sesión, opción de abrir o renombrar duplicados y deshacer al retirar un ingrediente o eliminar una ficha.
- **Almanaque:** último punto de lectura en la sesión, búsqueda por número/título/tema, enlaces directos y zoom persistente con desplazamiento mediante teclado. Lectura en texto disponible para las láminas 004, 024 y 074; las imágenes originales no cambian y el resto aún no está transcrito.

La verificación repitió los 100 IDs: 100 visitas completas, 563 acciones y una sola fricción reproducida de las 41 iniciales (D033, la falta de una medida de rendimiento por tanda). Pasaron 86 pruebas unitarias, 10 casos de regresión en los recorridos prioritarios y la comprobación del portal estático a 390 y 1440 px. Los comentarios son perspectivas ficticias; una diferencia en una prueba no es una medición de adopción.

La verificación se guardó por separado del informe original para comparar los mismos IDs sin sobrescribir evidencia. No se desplegó.

### Accesos rápidos de Tienda en móvil

La portada móvil agrupa Recetario, Calculador de carne, Calculador de combustible y Blend Creator en dos columnas bajo «Herramientas». Son enlaces con contorno, flecha de navegación y objetivo táctil de al menos 44 px; Comprar conserva el rojo sólido. En escritorio no se duplica el menú principal. Las regresiones UI-111 y UI-126 comprueban que el primer botón Comprar se vea completo a 320 × 568 px sin desplazar la página.

### Tres correcciones prioritarias del panel de 500 recorridos

- **Menú general móvil (UI-122 y UI-132):** los enlaces reciben el toque antes de cerrar el desplegable en WebKit. Escape, seleccionar un destino y actuar fuera del menú siguen cerrándolo. No cambia la cuadrícula de Herramientas.
- **Combustible → planificador avanzado (UI-125, UI-133–135):** el atajo conserva equipo, combustible y método compatibles para la tanda de referencia. No multiplica el combustible por invitado ni calcula hornos eléctricos. Un formulario que ya tiene cambios ofrece conservarlos o cargar la estimación, sin modificar planes guardados automáticamente.
- **Costillar de cerdo al horno (UI-123 y UI-124):** las búsquedas explícitas conservan la variante y su intervalo de **1 h 30 min–2 h** en tarjeta, sugerencia y ficha. Al volver de la ficha al cálculo rápido se conserva el método, sin sustituir el equipo. La búsqueda genérica mantiene el método de asador.

## Reproducción

Con el portal estático servido localmente y Playwright con los tres motores instalados:

```sh
PYTHONPATH=test-framework python -m projects.lumbre.studies.run_design_study \
  --base http://127.0.0.1:3001 --workers 7 --output /tmp/lumbre-uxui-nueva-corrida
```

La carpeta nueva recibe `index.html`, `visitas.json` y las capturas ligadas a los casos. Se puede ejecutar sólo un área con `--group navigation|commerce|planning|lab` o casos por ID con `--only D035,D063,D069`. Un error del guion se registra como interrupción, no como un fallo confirmado del portal.
