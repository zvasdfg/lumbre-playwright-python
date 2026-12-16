# Simulación de decisiones de primera visita · r001

Segunda evaluación del portal local, posterior a la [auditoría de redundancias](PORTAL_REDUNDANCY_AUDIT.md) y a la mejora en recuperación de búsquedas. Se limita a una evaluación: no cambia la interfaz ni el catálogo, y no despliega nada.

## Diseño y límites

Los 100 perfiles tienen nombre ficticio, edad, ocupación, ciudad, pantalla, una situación concreta, restricciones y una propuesta propia. Los diez escenarios se diseñaron para cubrir comprar desde Tienda o desde una receta, seguir de una receta a combustible, cambiar un evento, adaptarse al equipo disponible, retomar en móvil, reutilizar un plan, elegir entre mezclar y comprar, aplicar una técnica o resolver una búsqueda sin receta exacta.

Chromium inicia un contexto limpio por perfil y ejecuta los pasos con la interfaz real de la vista estática. Las decisiones se rigen por el contexto del perfil y los resultados visibles. Los comentarios, preferencias y peticiones son ficticios y no representan participantes. Las cantidades del portal se registran como **resultados de interfaz**, no como validaciones de cocción ni condiciones de venta.

La compra se prueba con el clic real en el enlace al producto, interceptado antes de enviar ninguna solicitud a Tiendanube. No se generan pedidos, pagos ni registros de cliente. Los borradores de prueba se cierran con sus contextos y las copias de texto no tocan el portapapeles del sistema. Las verificaciones del equipo no se aceptan sin comprobarlas.

## Lectura y próximos pasos

- **Tienda primero:** restituir el producto al regresar desde su receta y mostrar diferencias entre sazonadores en las tarjetas. La comprobación no permite inferir stock, entrega ni conversión.
- **Continuidad del plan:** reanudar el cálculo rápido y enviar explícitamente su contexto al avanzado. El guardado de planes avanzados ya existe y no se debe sustituir por otra biblioteca.
- **Búsqueda:** distinguir una receta del mismo tipo de una alternativa que respete proteína, corte o dieta. Si no hay alternativa compatible, reconocer el límite y ofrecer explorar el catálogo por separado.
- **Nueva herramienta candidata:** un resumen «Mi asado», basado en las herramientas actuales, con ingredientes para la compra de la reunión y combustible identificado por tanda. Conservar las cantidades de referencia y no escalar las variables de cocción por número de personas. Una guía de aplicación del rub requeriría validación culinaria previa, no revelar proporciones comerciales.

Los recuentos del informe corresponden a escenarios diseñados y no se pueden extrapolar. Las observaciones distinguen limitaciones de diseño, protecciones intencionales y rupturas reproducibles de continuidad. El informe preserva las acciones y datos con los que se puede revisar cada conclusión, además de las peticiones individuales.

## Correcciones posteriores en local

- Una receta abierta desde un sazonador ofrece «Volver al sazonador». Tanto ese botón como cerrar la receta restauran la ficha que la abrió, con la posición y el foco en el enlace. Se conserva el regreso en sentido inverso. Si desde la receta se toca el enlace al mismo sazonador, se regresa a su ficha en vez de abrir una copia.
- La búsqueda reconoce restricciones explícitas de proteína, dieta, corte y preparación. Si no hay alternativa compatible, no muestra otras fichas por defecto; ofrece «Explorar todas las recetas» como una acción aparte. «Limpiar búsqueda» sigue manteniendo el filtro de categoría. Los alias y las variantes documentadas conservan sus fichas oficiales.
- Se repitieron veinte recorridos dirigidos (diez de cada estudio): pasaron las cinco vueltas al sazonador, los cuatro menús incompatibles sin sugerencia y la alternativa de pollo en los escenarios dirigidos, además de las diez recuperaciones de búsqueda del primer estudio. Los resultados anteriores permanecen como línea base.

Actualización del 16 de diciembre de 2026: se retiró el prototipo local de «Mi asado». La lista personalizada se copia e imprime desde el calculador individual. Ver el [seguimiento vigente](PORTAL_UX_DESIGN_STUDY.md#seguimiento-vigente).

## Reproducción

Desde la raíz, con Playwright y Chromium instalados y el portal estático corriendo en el puerto 3001:

```sh
PYTHONPATH=test-framework python -m projects.lumbre.studies.run_journey_study \
  --base http://127.0.0.1:3001 --workers 6 --output /tmp/lumbre-sesiones
```

Se generan `index.html` (filtrable por nombre, escenario y resultado) y `visitas.json` (datos y hallazgos). `--only J001,J028,J055,J092` reduce el estudio a cuatro escenarios de referencia sin cambiar el conjunto de perfiles.
