# Auditoría de redundancias y primera visita · r001

Alcance: portada y navegación, Tienda y fichas, Recetario, Carne,
Combustible rápido y avanzado, Blend Creator, Almanaque, Método y pie.
Revisión de la aplicación local; no cambia el catálogo, las fórmulas, las
proporciones, las existencias ni el precio. No se desplegó ni se abrió Tiendanube.

## Correcciones aplicadas

| Área | Se quitó o agrupó | Se conservó |
| --- | --- | --- |
| Navegación | El juego de atajos de portada cuando el menú ya está visible en escritorio; el panel de enlaces justo antes del pie | Atajos en móvil, encabezado y pie; el enlace antiguo `#presentacion` abre Método |
| Tienda | Dos botones que abrían la misma ficha, rótulo de producción repetido y cuatro avisos idénticos de precio/disponibilidad | Un botón con foto y rótulo visible «Ver ficha», una salida a la tienda por tarjeta y un aviso común asociado a cada enlace |
| Fichas de producto | Descripción comercial repetida y aviso obsoleto de que la foto de res no mostraba ajo; agrupación de perfil y nota | Declaración canónica de ingredientes, código, precio, peso, destino de compra, aviso de disponibilidad/envío y equivalente textual del radar |
| Recetario y fichas | Selector por platillo que duplicaba la búsqueda; peso crudo y tiempos repetidos; recomendación del sazonador duplicada | Búsqueda, familias, páginas, cantidades base, tiempos desglosados, seguridad alimentaria, fuentes y enlace a la ficha del sazonador |
| Carne | Nombre de la preparación repetido; segundo resumen con las mismas cifras | Compra y peso comestible separados; referencia de la receta cuando difiere |
| Combustible | Segunda entrada al avanzado, peso de tanda repetido cuando coincide con la compra y cálculo preliminar duplicado en el resultado avanzado | Desplegable avanzado, enlace directo, montaje, compatibilidad, tiempos, reserva y datos de la compra cuando aportan contexto |
| Blend Creator | Instrucciones idénticas en inicio/mesa, método repetido en el recibo, avisos duplicados de carácter temporal | Estado y acción siguiente, modo de guardado local, límites, alerta de fórmulas, láminas y fichas |
| Almanaque | Aviso genérico en portada y nombre exacto de la lámina repetido en el pie | Selector, progreso, anuncios accesibles y avisos específicos por lámina |

La foto y su rótulo forman un mismo control nativo; la compra sigue siendo
una acción distinta. En pantallas muy cortas, la tarjeta se compacta sin
quitar los atajos ni reducir el tamaño de toque.

## Estudio posterior

100 perfiles ficticios, cada uno con un contexto de navegador nuevo.
Diez rutas guionadas: receta, carne, combustible, producto, recorrido
conectado, mezcla, Almanaque, Método, avanzado y recuperación de búsqueda.
Los perfiles varían en edad, ocupación, experiencia, tamaño de pantalla,
entrada, ingrediente o platillo y objetivo. La ocupación es solo una
perspectiva de evaluación, no una inferencia de capacidad o preferencia.

La automatización registra qué acciones ejecutó y qué mostró la interfaz.
Las notas basadas en el perfil están explícitamente marcadas como hipotéticas:
no son entrevistas, satisfacción, conversión ni comportamiento espontáneo.
No se contacta ningún sitio externo; se comprueba el destino de Tiendanube
sin abrirlo. Las mezclas de prueba sólo existen dentro de cada sesión aislada.

### Resultados de la vista local antes de mejorar la búsqueda

100 primeras visitas de 18 a 75 años, con 26 ocupaciones: 67 en móvil,
13 en tableta y 20 en escritorio. 75 comenzaron en portada. El guion terminó
en los 100 contextos: 69 sin observaciones y 31 con observaciones; ninguno
interrumpido. No se registraron errores de página, respuestas con error en
recursos locales ni desbordamiento horizontal al finalizar cada recorrido.
Las cifras siguientes son por escenario guionado; no estiman la frecuencia
de cada problema en el público real.

| Prioridad para discutir | Evidencia y propuesta |
| --- | --- |
| Recuperar búsquedas | En los 10 recorridos diseñados para un resultado vacío el aviso no ofreció limpiar ni sugirió una alternativa. Todos llegaron al platillo con una segunda consulta. Probar un botón de limpieza y variantes mexicanas para recetas existentes, como «pecho de res» para brisket. |
| Leer el Almanaque | 8 de 10 recorridos registraron una o ambas observaciones: índice con 106 opciones sin búsqueda temática (5) y lámina mostrada por debajo de 340 px (6). Probar índice por tema y ampliación en móvil sin cambiar el arte. |
| Explicar la condición de combustible | En 7 recorridos (2 rápidos y 5 conectados) se necesitó confirmar el montaje. Es una protección, no un fallo de cálculo. Dar una indicación concreta sobre la comprobación y ofrecer alternativas compatibles. |
| Orientar en el Blend Creator | En 6 de 10 recorridos se expandió al menos una familia antes de encontrar una tarjeta. Probar un acceso a los seleccionados que no obligue a abrir todas las familias. |

Regresión adicional: 13 pruebas de navegación/flujo pasan, incluida la primera
acción de compra a 320 × 568. El portal estático pasó a 390 y 1440 px, con fichas
imprimibles y sin tráfico de API en la prueba. Los enlaces de compra se verificaron
como destino, no como pedidos ni confirmación de precio o stock externo.

### Seguimiento: búsqueda del Recetario

«Limpiar búsqueda» borra el texto, vuelve a la primera página y devuelve
el foco al campo sin quitar la categoría. Se reconocen nombres comunes
como «pecho de res en ahumador», «cerdo deshebrado» y «piernas al carbón».
Si no hay coincidencia, se ofrecen hasta tres fichas del catálogo bajo sus
títulos reales; las coincidencias de otra familia se identifican como tales.
Se repitieron los diez recorridos de recuperación (P091–P100): los diez
abrieron una sugerencia real, limpiaron la búsqueda y llegaron al platillo
original del guion. El informe original se conserva como línea base.

### Reproducción y datos

Reproducción desde la raíz, con Playwright instalado y el build estático servido:

```sh
PYTHONPATH=test-framework python -m projects.lumbre.studies.run_first_visit_study \
  --base http://127.0.0.1:3001 --workers 6 --output /tmp/lumbre-estudio
```

El runner genera `index.html` y `visitas.json` con trazas, evidencia, observaciones
y notas por perfil. `--only P001,P011` ejecuta una comprobación parcial.
`Completado` significa que el guion pasó sin observación; `Con observación`
tiene un recorrido registrado y una condición o dificultad concreta, no
necesariamente un bug. Una respuesta de equipo incompatible o pendiente de
verificación no se cuenta como una cifra de combustible obtenida.

Para los recorridos con decisiones, vuelta a fichas, cambios de contexto y
comentarios de perfiles nombrados, ver la [segunda evaluación](PORTAL_JOURNEY_STUDY.md).
