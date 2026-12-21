<p align="center">
  <img src="portal/public/brand/lumbre-logo-primary.png" alt="Lumbre" width="120" />
</p>

# Método Lumbre · portal y framework de pruebas

El portal público es una aplicación **React/Vite estática**, alojada en Cloudflare.
La compra continúa en **Tiendanube**: pedidos, pagos, inventario y envíos pertenecen
a esa tienda. No hay backend, cuentas, carrito interno ni base de datos del portal.

Este README es la fuente canónica para funcionalidades, estructura, instalación
y ejecución. El [catálogo numerado de pruebas](test-framework/projects/lumbre/README.md)
describe los casos; no hay una segunda suite paralela de Lumbre.

Revisión general: **2026-11-02**. Almanaque r030 y conteos de pruebas revisados
el **2026-12-16** mediante `pytest --collect-only`; la colección no demuestra
una ejecución exitosa.
La decisión del propietario de volver público este mismo repositorio acepta
el riesgo de objetos históricos aún recuperables: **la purga no está confirmada**.
Ver [estado y alcance de seguridad](docs/SECURITY.md).
El cambio a público se verificó el 27 de octubre sin autenticación. La entrega
documental d31a863 quedó en main, pero su
[pipeline](https://github.com/zvasdfg/lumbre-playwright-python/actions/runs/40602275948)
se detuvo en npm audit: dos vulnerabilidades altas en Vite/Zod. No ejecutó UI ni
desplegó. Tras los parches del 27 de octubre y del [16 de diciembre](docs/CHANGELOG.md),
los perfiles fijan Vite 8.3.7, Zod 4.6.7 y Wrangler 4.154.0
(Undici 7.30.1), con manifiestos/lockfiles coordinados y bindings Linux conservados.
Las auditorías del registro corporativo configurado y el build limpio pasaron;
las auditorías oficiales y el resultado del despliegue de cada revisión están en
[Actions](https://github.com/zvasdfg/lumbre-playwright-python/actions).

## Funcionalidades actuales

| Módulo | Qué permite |
| --- | --- |
| Inicio y Método | Provisiones primero, navegación con teclado y menú móvil. Los cuatro principios de Método llevan al cálculo de combustible, a la distribución de brasas, al color del humo y al Laboratorio. |
| Calculador de fuego | Método, temperatura, tiempo y combustible para una tanda. Si la preparación no es viable en el equipo elegido, ofrece alternativas sin cambiarlo automáticamente. |
| Planificador avanzado | Opción separada para editar etapas, soportes, horas y unidades °C/°F; conserva tus planes locales y fichas imprimibles. |
| Laboratorio | Dos mapas de sabor con objetivos independientes y sugerencias opcionales para 60 ingredientes. Selección de 2–12 componentes, lote fijo de 100 g, estimación de uso y comparación A/B. |
| Mis mezclas | Hasta 20 fichas SES en este navegador, con variantes, bitácora de pruebas e impresión de gramos. Recomendaciones LMB-F solo desde 80 % de coincidencia de ingredientes, no de proporciones. |
| Recetario | 14 fichas nuevas para las mismas preparaciones de Carne y Fuego. Filtro por proteína, búsqueda, guarniciones, fuentes, sazonadores Lumbre y PDF. El catálogo anterior queda en el repositorio, fuera del portal estático. |
| Calculador de carne | «Voy a comprar» calcula el peso crudo para un grupo. «Ya tengo la carne» convierte el peso disponible en porciones cocidas completas. Ambos distinguen el hueso, permiten ajustar porciones y comparten guarniciones, preparación y método con Recetario y Fuego. |
| Almanaque | Portada y 132 láminas con lectura en texto, búsqueda por número, título o tema, navegación con teclado, zoom, enlaces directos y notas de seguridad. |
| Provisiones | Cuatro rubs LMB-F con ficha, ingredientes declarados, radar orientativo, sugerencias de uso y enlace al producto correspondiente en Tiendanube. La disponibilidad final se consulta en la tienda. |
| Resiliencia | Módulos diferidos con recuperación explícita, diálogos con foco contenido y restaurado, manejo de almacenamiento corrupto/denegado y PDF autocontenido. |

**Laboratorio:** el diseñador permite crear desde cero, elegir un ejemplo para
uno de siete alimentos o tomar como base una de las 14 recetas. Desde el
Recetario, «Personalizar sazonador» abre la misma base. Cada receta tiene
un lote experimental propio de 100 g, no la fórmula del producto. Con una mezcla,
«Por ingrediente» usa los mismos tres niveles que las fichas comerciales:
centro, aporte secundario y aporte destacado. Varios rasgos pueden llegar al
borde a la vez; eso solo indica que al menos un ingrediente destaca en cada rasgo.

«Por peso» y las fichas personales muestran en rojo la intensidad estimada de
la mezcla seca y, si hay receta, la base original en línea discontinua. Los aros
marcan tus objetivos. Cambiar de lectura conserva los gramos y las metas.
La [estimación sensorial](portal/data/ingredientes/METHODOLOGY.md#sensory-model)
combina la proporción de cada ingrediente con su potencia en cada rasgo. La
escala de 0 a 5 es fija: el rasgo más fuerte del frasco no recibe un 5
automáticamente. Varios pueden llegar a 5 a la vez. Al acercarse al límite,
añadir más de un ingrediente tiene cada vez menos efecto. Si una meta es 5,
se prioriza alcanzar el borde sin forzar los demás rasgos ni inflar la lectura.
Si un rasgo se mantiene en 5/5, el resumen indica qué ingredientes cambiaron
en el lote y, si las dos dosis son comparables, los gramos por kilo. El modelo también
atenúa ligeramente el amargor cuando hay salado o dulce. Es una orientación
para diseñar la mezcla, no una cata ni una dosis. Las restricciones y la
cantidad que se aplica al alimento se calculan aparte.

Para afinar un perfil sin desarmar el rub, el cálculo de preferencias positivas
también pondera la distancia a las proporciones de partida. El control explícito
de sal y los objetivos en cero tienen prioridad sobre esa conservación.
«Restaurar original» respeta los vetos.
«Ver receta original» muestra el sazonador comercial sin perder el borrador.
«Usar en mi receta» abre los ingredientes con la mezcla aplicada y permite
imprimirla con el platillo. El lote de 100 g no es la dosis del platillo.
Si después abres un calculador desde esa ficha, la mezcla acompaña al corte
y a su lista de compras. Puedes volver al sazonador original sin borrar la mezcla.
Si el peso disponible no alcanza para una porción completa, la ficha y su
impresión conservan ese peso para los ingredientes, el marinado y la dosis.
Se omiten las guarniciones y se identifican los tiempos de la receta base:
no se reducen en proporción al peso.

En «Sabores» y «Picor y aromas», arrastrar una
barra o un eje fija un objetivo independiente entre 0 y 5. «Fijar» toma el nivel
de la mezcla, «Quitar» libera la meta y «Mínimo» intenta llevarla a cero sin
vetar ingredientes. Para sal o picante, «Excluir fuentes» sí bloquea los
ingredientes y anticipa el efecto sobre otras metas. Si otra base mejora la
exclusión directa, se puede comparar antes de aceptar. Sin mezcla solo se
dibujan los objetivos que se han fijado.
El triángulo y «Máx.» indican el máximo estimado para cada eje con la selección
actual. La columna Mezcla siempre usa los gramos. Un 5 no implica que el catálogo
permita alcanzar ese valor. Ahumado 5 con Terroso 0 conserva ambos objetivos:
se muestran los aportes residuales y la alternativa de ahumar durante la cocción.

Antes de elegir ingredientes se puede aceptar una propuesta completa de 100 g.
La selección de bases considera el alimento y el tipo de fuego.
Después, el diseñador redistribuye automáticamente el peso entre los componentes
aceptados. Estima el intervalo de cada eje por separado: los extremos no
siempre se pueden alcanzar juntos. Si se pide más picor, la pimienta negra
puede ocupar hasta 50 g del lote, sin ampliar el límite de los chiles.
Para reforzar o equilibrar el
perfil se anticipan los gramos y la lectura antes → después (diferencia);
«Aplicar cambio» confirma la propuesta completa. Una preferencia de chile o
pimienta orienta las sugerencias sin cambiar la fórmula ni actuar como veto.
Con una meta de aroma cítrico también se puede elegir limón, naranja o
mandarina. La preferencia de cáscara no equivale a fijar la acidez.
Cumplir la intensidad no implica haber usado la fuente elegida. Si se alcanza
el picor con pimienta cuando se pidió chile, el Laboratorio lo indica y permite
revisar una alternativa antes de modificar la mezcla.
Cuando una incorporación deja otra meta pendiente, se evalúa un segundo
ingrediente compatible. La propuesta conjunta muestra ambos cambios antes
de aceptarlos. Las tarjetas, barras y confirmación usan el mismo margen
(±0.1 sobre 5; para un cero se exige 0.00). El ajuste de varias metas
busca conservar los rasgos libres de la receta dentro de los límites del lote.
Los avisos distinguen una nota ya dominante de una que sube con el cambio. Para
acidez se priorizan sumac y limón negro sobre el aroma de la cáscara.
Si no queda una sugerencia viable se puede volver a la barra pendiente.
«Comparar desde cero» conserva el vínculo y los límites de la receta al
liberar la base y también está disponible sin receta. Si un cambio individual
no cubre las metas y otra fórmula sí, se ofrece junto a las barras y se
anticipan su composición y el efecto sobre la dosis. Solo se reemplaza el
lote al confirmar; se puede deshacer.
También se puede buscar un ingrediente por nombre o familia.
La selección de un solo componente es provisional. Con 2–12, los gramos se
reparten en un lote de **100 g** (1 g = 1 %). El selector de báscula usa pasos
de 1, 0.1 y 0.01 g. Las fórmulas comerciales no se usan como ejemplos.
El nombre va antes de la lista de ingredientes y «Guardar mezcla» justo
debajo del total, antes de calcular la dosis o ver más sugerencias.

«Solo mis ingredientes» desactiva las sugerencias. «Sin sal» y «Sin picante»
filtran por el perfil del catálogo. También se puede vetar un ingrediente concreto
antes de diseñar: al aplicar un veto a un componente presente, se retira y se
reparten los pesos restantes. Si al excluir sal o picante se necesitan nuevas
bases compatibles, se anticipan sus nombres y gramos antes de aceptar.
Si la exclusión deja otras metas pendientes, «Comparar otra base sin…»
permite contrastar una reformulación con el veto aplicado. La comparación
no modifica la mezcla: aceptar el cambio de base es una acción separada.
«Solo mis ingredientes» impide añadirlas. Se puede deshacer el cambio.
Una base incompatible con los vetos no sustituye el borrador; un lote
concentrado o sin aromáticos se puede editar pero no aplicar a la receta.
Los objetivos,
restricciones, alimento y precisión se conservan en borradores y fichas personales.
Si cambian las preferencias sin cambiar los gramos, «Actualizar perfil guardado»
las registra sin duplicar la fórmula, renombrarla ni eliminar notas. Los lotes
anteriores se conservan sin convertir; una variante permite adaptarlos a 100 g.

«Calcular dosis» separa lote y aplicación: por alimento y peso crudo sin hueso
ofrece una orientación inicial o una prueba en una porción cuando falta base
para estimar. Para filete fresco sin espinas se parte de un máximo de 10 g de
mezcla y 5 g de sal incluida por kilo; para camarón crudo pelado, 5 y 2.5 g
respectivamente. Son límites de prueba de Lumbre, no dosis validadas: se toma
el menor límite entre mezcla total, sal y cada ingrediente con referencia aplicable
y se redondea hacia abajo a la división de la báscula. Fuentes
y criterios en `portal/static/lab-kitchen.ts` y en «¿Cómo se calculó?».
Al comparar variantes, la dosis aplicada se evalúa sobre el mismo peso del
alimento o sobre 1 kg de referencia si no se indicó peso. Se advierte si la
cantidad de una fuente de picor cambia de sentido al aplicarla o si, sin
pedirlo, la sal por peso se reduce a la mitad o se duplica. Los límites y
guías para probar una porción siguen teniendo prioridad sobre el objetivo.
Para otros mariscos, cocidos o salmueras no se extrapola esa proporción.
«Repetir mi prueba» extrapola una proporción ya probada sin
redimensionar la mezcla. Cambiar la fórmula invalida los pesos de la prueba
aunque estén ocultos, pero conserva el peso objetivo y el estado del alimento.
Cambiar el fuego o el alimento o recargar la página reinicia la prueba.
La condición de pescado o marisco ya salado, marinado o cocido se respeta en
ambos modos, sin recomendar otra dosis. El peso disponible acepta coma o punto
decimal y conserva centésimas de gramo al cambiar entre gramos y kilos.
El comparador muestra deltas B − A por ingrediente y rasgo (0–5);
no compara áreas del radar. Picante, ahumado, herbal, cítrico y terroso se
agrupan aparte de los cinco sabores. El perfil personal usa la misma estimación
que «Por peso». Las fichas públicas y los registros sin pesos presentan dos
gráficas cualitativas por ingredientes, sin deducir cantidades ni inventar una
cata. La coincidencia comercial usa ingredientes compartidos divididos
entre la unión de ingredientes (Jaccard), no gramos ni equivalencia sensorial.

La biblioteca, las notas (hasta 20 por mezcla), el borrador y un respaldo
se conservan en el navegador, sin sincronización con un servidor. Se recuperan
registros previos de sesión si no existe una copia local. Si el almacenamiento
local está bloqueado se intenta usar la pestaña y se avisa del límite. Una
pestaña desactualizada no sobrescribe cambios más recientes de otra.

El planificador contempla parrilla abierta, kettle, kamado, ahumador vertical,
offset, gas y pellets. Exige confirmar capacidades cuando corresponda; no todos
los equipos admiten todos los objetivos. Weber aporta referencias, mientras que
extrapolaciones y márgenes son supuestos explícitos de Lumbre, no mediciones del
equipo del usuario. Ver [modelo de combustible](docs/PLANNER_MODEL.md).
Si la preparación o el equipo del cálculo difieren del borrador avanzado, elige
qué plan conservar antes de imprimir. La ficha identifica el plan utilizado.
Al comprar piezas, manda el peso total crudo; el peso medio por pieza se
redondea hacia arriba a decenas de gramos para no perder porciones.

En el Recetario, las exclusiones se revisan también contra el sazonador
declarado antes de ofrecer resultados o sugerencias. Esto no certifica la
ausencia de alérgenos. Si una categoría oculta una coincidencia, se ofrece
cambiarla. Una técnica del Almanaque se muestra como tal, no como receta.

**Almanaque de Fuego · r030.** Las 27 láminas DOC. 106–132 se suman a las
105 de [r023](docs/almanac-normalization-r023.md) sin sustituir ni renumerar
las anteriores. La 059 sigue siendo el sartén; el cepillo con número duplicado
queda fuera. La portada no cuenta como lámina.

El [catálogo](portal/data/almanac-pages.json) fija el orden, los títulos y los
textos alternativos; el [manifiesto](portal/data/almanac-release.json) registra
las revisiones y los hashes de imagen. Cada número debe tener una
[versión de lectura](portal/static/almanac-reading-text.ts) y ser localizable
en el [buscador](portal/static/almanac-search.ts). Para revisar la ampliación,
busca `DOC. 106`, `132` o «¿Puedo asar en la cochera?». Escape en el
buscador o sus resultados cierra solo la búsqueda. Alterna «Leer como texto»
y «Ver lámina» y comprueba que `/?lamina=132#metodo` abra la última lámina.
Si entras por un enlace compartido, avanzar actualiza `lamina` sin añadir un
paso al historial; recargar conserva la página actual. Cerrar el lector quita
ese parámetro. Al abrirlo desde el portal, la lectura se recuerda en la pestaña
sin cambiar la dirección. Atrás entre secciones cierra el lector y devuelve
el foco a la sección de destino.

## Portada orientada a compra — decisión UX del 2 de noviembre de 2026

**Recorridos conectados:** conserva Tienda primero y agrega accesos directos a
Recetario, Calculador de carne, Calculador de combustible y Laboratorio.
Ver [alcance y criterios](docs/CONNECTED_COOKING.md).

Inicio (`/` y `/#inicio`) abre con una bienvenida breve: «Sazonadores para cocinar
al fuego.» y «Cuatro mezclas. Encuentra la tuya.». Provisiones (`#tienda`) es el
primer bloque y el primer enlace de ambos menús. No hay fotografía de portada
antes del catálogo. En móvil, los cuatro accesos de «Herramientas» están en dos
columnas junto a la bienvenida; en escritorio se usa el menú principal. Los
accesos del pie y las anclas anteriores se conservan.

Cada tarjeta muestra una foto cuadrada, nombre, precio, enlace de compra y un
botón explícito de ficha. Las descripciones completas e ingredientes siguen en
la ficha, sin repetirse en la tarjeta. No hay una capa de botón invisible sobre
todo el artículo. La primera imagen carga con prioridad al abrir Tienda. Las
tarjetas usan miniaturas adaptadas al ancho y la densidad de pantalla; las
fichas conservan los originales. Entrar directamente por `#recetas` no descarga
los frascos hasta visitar Tienda o abrir una ficha de producto. Hay cuatro columnas en
escritorio ancho y dos entre 670 y 1100 px. Por debajo de 670 px, o en móvil
horizontal de hasta 850 px de ancho y 500 px de alto, se usa una columna.
El primer producto y Comprar deben caber sin desplazar, incluidos 320×568,
390×844, 520×700, 521×700, 568×320 y 1280×720.
Esto se comprueba por coordenadas, centro y esquinas libres de overlays,
no sólo con `to_be_visible()`. No es garantía para todo dispositivo/zoom.

El símbolo de Lumbre vuelve a `#inicio` con el nombre accesible «Lumbre, inicio».
Se usa el símbolo solo, sin texto: rojo en el encabezado y el Almanaque,
blanco sobre el pie oscuro y negro en fichas, listas y planes impresos.
Los PNG web corresponden a los originales de marca 11, 10 y 8, respectivamente.
Las rutas `#tienda`, `#metodo`, `#planificador`, `#recetas` y
`#laboratorio` se conservan. Compra e inventario siguen en Tiendanube. La
disponibilidad no se deduce del botón del portal. No se alteran dependencias,
perfiles aislados ni pasos de despliegue por este cambio de presentación.

Contratos: `npm test` cubre estructura y destinos; UI-001 cubre bienvenida,
productos y accesos; UI-028 cubre la primera pantalla móvil; UI-063 comprueba
navegación al primer clic. La aceptación estática serial también valida el nuevo
título. UI-105 cubre cinco tamaños, fotos, acciones explícitas, Escape, deferral y
contraste del resultado. El Almanaque vive en el encabezado, no flotando sobre
las herramientas; los encabezados móviles se compactan sin ocultar controles.
Abrir `#tienda` no debe descargar el módulo del Laboratorio, que ahora se carga
únicamente por sus destinos o proximidad real. Ver [auditoría UX/UI](docs/UX_UI_AUDIT.md)
y [hallazgos resueltos y pendientes](docs/PORTAL_UX_DESIGN_STUDY.md#seguimiento-vigente).
La navegación por anclas y la alineación al cargar el Laboratorio son inmediatas:
no deben seguir moviendo un control mientras el usuario intenta pulsarlo. Las
acciones explícitas de resultado/variante conservan su desplazamiento suave.
Los cambios de categoría y de gráfica usan un fundido local cuando el navegador
lo permite. El título acompaña la apertura de la ficha, el fondo se desenfoca
y los accesos responden al puntero. Con movimiento reducido se omiten esas
animaciones. Para comprobarlo en Chromium, Firefox y WebKit, ejecuta
`BASE_URL=http://127.0.0.1:3001 python3 scripts/test-portal-motion.py` desde
`portal/` con Playwright y el portal local en ese puerto.

Las cuatro portadas comerciales usan JPEG versionados en
`portal/public/editorial/products/r015/` (001–003) y `r016/` (004), con etiquetas blancas de **150 g**, referenciados desde el catálogo canónico
`portal/data/production-products.ts`. Tarjetas, archivo del laboratorio y fichas
comparten esas rutas. Los archivos anteriores se conservan para rollback.
El contrato de imágenes comprueba las cuatro rutas, bytes JPEG y respaldo previo;
actualizar fotos de Tiendanube no equivale a desplegar el portal.

Declaración de LMB-F-004 corregida por el propietario el 2 de diciembre de 2026:
incluye sal de mar, pimienta negra molida, ajo granulado, comino, sumac y chile
pasilla molido. El catálogo comparte la lista con fichas, archivo público y
recomendaciones del Laboratorio; las ocho notas de recetas también lo declaran.
La similitud sigue siendo por ingredientes (umbral 80 %), no por proporciones.

Precio unitario vigente solicitado por el propietario el **2 de diciembre de 2026**:
**$99 MXN** para LMB-F-001, LMB-F-002, LMB-F-003 y LMB-F-004 (150 g).
`portal/data/production-products.ts` es la fuente de tarjetas, fichas e impresión;
Tiendanube debe mantener el mismo precio de venta. $109 MXN ya no es una oferta
vigente: sus apariciones en evidencias históricas no fijan el precio actual.
No se cambia inventario ni se aplica un precio promocional por esta actualización.
El producto comercial sigue en 150 g; el Laboratorio trabaja con lotes de 100 g.
Las mezclas guardadas conservan sus cantidades, incluidas las anteriores de hasta 200 g:
se pueden consultar sin borrarlas ni reescalarlas; para guardar una variante nueva
deben ajustarse a 100 g. No se modifica el peso empacado usado para calcular envíos.
Los enlaces de compra en `portal/static/store-links.ts` usan las URL canónicas
de 150 g de Tiendanube. Las cuatro URL anteriores de 200 g tienen redirecciones
301 hacia las de 150 g, verificadas en Tiendanube el 2 de diciembre de 2026.

## Dónde está cada cosa

~~~text
.
├── portal/
│   ├── static/                     Componentes React, modelos, CSS y _headers
│   ├── data/                       Recetas, ingredientes y declaraciones públicas de producto
│   ├── public/{brand,editorial}/    Assets aprobados para publicación
│   ├── scripts/                    Modelos, integridad de datos y controles de publicación
│   └── profiles/
│       ├── static/                 Dependencias mínimas de desarrollo/release
│       ├── deploy/                 Wrangler aislado; no se mezcla con el navegador
│       └── browser/                Versiones de Python/Playwright utilizadas en CI
├── test-framework/
│   ├── automation/                 Core reutilizable: configuración, adapters y evidencia
│   ├── tests/framework/            Pruebas del core sin portal
│   └── projects/lumbre/
│       ├── pages/                  Navegación y composición
│       ├── components/             Acciones de widgets, sin oráculos de negocio
│       ├── data/                   Entradas independientes de las funciones bajo prueba
│       ├── support/                Adaptadores de los ocho grupos seriales
│       ├── conftest.py             Contextos limpios y protección del destino
│       └── tests/
│           ├── test_architecture.py Numeración, separación y selección segura
│           └── ui/
│               ├── home/           Navegación, almacenamiento, accesibilidad y PDF
│               ├── fire_planner/   Combustible, equipos, etapas y planes guardados
│               ├── ingredient_lab/ Ingredientes, gramos, radar y blends locales
│               ├── recipes/        Catálogo, fichas, enlaces y regreso
│               ├── almanac/        Documentos, zoom, teclado y recuperación
│               └── commerce/       Productos y Tiendanube de solo lectura
├── scripts/                        Runners locales y auditoría del repositorio público
├── .github/workflows/              Validación/deploy y tienda manual
└── docs/                           Guías canónicas, procedencia e historial resumido
~~~

Cada archivo UI conserva un ID como test_ui_021_*.py y un comportamiento.
Los parámetros son variantes de ese mismo ID. Las carpetas separan funcionalidades;
las **etiquetas de Pytest** separan tipo de ejecución, no frameworks distintos.
Tests usan datos y POMs; POMs usan Playwright; el core nunca importa el proyecto.
El [README del core](test-framework/README.md) explica esa separación.

## Instalación

Desde la raíz del repositorio: Node >=22.13, npm 11.17 y Python >=3.11.
CI fija npm 11.17.0 y Playwright 1.63.0; las restricciones del comando siguiente
alinean Python con la imagen de navegadores. No actualizar lockfiles por separado.
No se necesitan Cloudflare ni credenciales de tienda para probar el portal local.

~~~bash
npm ci --prefix portal
python3 -m venv test-framework/.venv
test-framework/.venv/bin/python -m pip install -e './test-framework[dev,lumbre]' -c portal/profiles/browser/requirements.txt
test-framework/.venv/bin/playwright install chromium firefox webkit
cp test-framework/.env.example test-framework/.env
~~~

En Linux, instalar las dependencias del navegador con playwright install --with-deps
o usar la imagen de Playwright fijada en el workflow. El archivo .env local se ignora.
No ejecutar npm audit fix --force sin revisar su cambio de dependencias.
Para desarrollo interactivo: npm run dev --prefix portal (Vite, normalmente
5173). Para UI de release usar el build/preview en 3001, no el servidor de
desarrollo. El core genérico usa 3000 si no recibe BASE_URL; los runners y la
configuración de ejemplo de Lumbre lo fijan en 3001.

## Ejecutar las pruebas en local

Todos los comandos siguientes se ejecutan **desde la raíz del repositorio**.

### A. Suite completa con servidor administrado

~~~bash
bash scripts/test-local.sh
# Ver los navegadores:
bash scripts/test-local.sh --headed --slowmo=150
# Seleccionar un módulo:
bash scripts/test-local.sh -m 'portal and laboratory'
~~~

El runner construye el artefacto, levanta su servidor Python en 127.0.0.1:3001,
ejecuta framework + portal y detiene solo su propio servidor al salir. Si el puerto
está ocupado **falla**, no mata otro proceso. El servidor HTTP sirve archivos:
la línea que realmente ejecuta Playwright es la llamada posterior a **pytest**.
La suite completa es serial porque algunos scripts comparten archivos PDF.
No pasar -n a este runner.

### B. Ya tengo el portal abierto en 3001

Para preparar una vista estática, en otra terminal:

~~~bash
npm run build:static --prefix portal
npm run preview:static --prefix portal
~~~

Luego ejecutar sin crear otro servidor:

~~~bash
bash scripts/test-static-ui.sh
bash scripts/test-static-ui.sh --headed -m 'portal and smoke'
bash scripts/test-static-ui.sh -m 'portal and planner'
bash scripts/test-static-ui.sh -m 'portal and almanac'
bash scripts/test-static-ui.sh -m 'portal and print_pdf'
bash scripts/test-static-cross-browser.sh
~~~

No reconstruir dist-static mientras se ejecuta una suite: cambiarían los hashes
de los módulos que los navegadores aún necesitan descargar.

### C. Pytest directo y VS Code

~~~bash
# Solo infraestructura, sin servidor:
test-framework/.venv/bin/pytest -c test-framework/pyproject.toml -m framework_unit
# Listar lo que se seleccionaría, sin ejecutar:
test-framework/.venv/bin/pytest -c test-framework/pyproject.toml --collect-only -q
# Con un preview existente:
BASE_URL=http://127.0.0.1:3001 test-framework/.venv/bin/pytest -c test-framework/pyproject.toml -m 'portal and recipes' --headed
~~~

VS Code usa test-framework/.venv, descubre tests/framework y projects/lumbre/tests,
y su configuración de debug apunta a 3001. Para Test Explorer debe existir el
preview y configurarse BASE_URL en test-framework/.env. Por defecto se selecciona
framework_unit or portal; store no se ejecuta por accidente.

### D. Tiendanube, explícita y de solo lectura

~~~bash
bash scripts/test-store-ui.sh
~~~

Este runner visita el portal público y sus enlaces de compra en Tiendanube.
Comprueba fichas, galerías y navegación de retorno. **No** agrega al carrito,
compra, paga, crea pedidos ni cambia inventario. Necesita red y destinos HTTPS.
No bloquea el build local y no es una segunda suite de regresión del portal remoto.

### Etiquetas y evidencia

| Etiqueta | Selección |
| --- | --- |
| framework_unit | Core y arquitectura, sin app |
| portal / store | Preview local / integración externa explícita |
| planner, laboratory, recipes, almanac, navigation, commerce | Funcionalidad |
| smoke / regression | Recorrido crítico / regresión extendida |
| matrix y *_matrix | Configuraciones o catálogos finitos |
| cross_browser | Compatibilidad enfocada en tres motores |
| accessibility / print_pdf | Teclado/DOM y contenido de impresión |
| specialized | Ocho grupos seriales de scripts retenidos |

El runner administrado guarda HTML, JUnit, logs, screenshots y traces en
test-framework/reports/runs/; el último HTML es reports/lumbre-report.html dentro
del framework. Los otros runners imprimen sus rutas temporales. Los informes,
traces y capturas **no se versionan**. En CI los diagnósticos duran siete días;
el artifact de build lumbre-static usa la retención configurada en GitHub.
Ambos deben contener solo datos sintéticos; no iniciar sesión en una tienda real para
generarlos. Las imágenes pueden revelar datos aunque el log esté redactado.

## Cómo se ejecuta en GitHub Actions

Workflow: [.github/workflows/deploy.yml](.github/workflows/deploy.yml).
Se activa en push a main, PR contra main y ejecución manual. En PR se valida;
el deploy solo ocurre en main y nunca desde una PR.

| Job | Qué ejecuta | Dónde / destino |
| --- | --- | --- |
| static-build | Auditoría del árbol público, workspace aislado, npm ci, tipos, recetas, modelos, auditorías npm y build | Ubuntu 24.04; sin publicar |
| Isolated browser validation | framework_unit or (portal and not matrix and not specialized), 342 ejecuciones, -n 2 | Contenedor Playwright, Chromium; servidor local 3001 |
| Serial browser and PDF validation | portal and specialized, ocho grupos, sin xdist | Otro contenedor/servidor local, archivos PDF seriales |
| Component configuration matrix | portal and matrix más planner_matrix, ingredients_matrix, recipes_matrix o almanac_matrix; 373 ejecuciones | Cuatro jobs separados, mismo artefacto; Chromium local |
| Keyboard and recovery | portal and cross_browser | Dos jobs: Firefox y WebKit, mismo artefacto local |
| Deploy static production | Instalación/auditoría del perfil deploy; Wrangler publica el artefacto probado | Solo tras aprobar todos los jobs anteriores |
| Verify published static bundle | HTML referencia el JS esperado y SHA-256 coincide | HTTPS de producción, sin repetir la suite UI |

El build se produce **una sola vez**. Todos los jobs descargan ese mismo artifact;
no validan versiones reconstruidas distintas. El grupo general, el serial y las
matrices suman 723 ejecuciones sin solaparse. Compatibilidad repite un subconjunto
en otros motores; no son más funcionalidades independientes.

Workflow separado: [.github/workflows/store-ui.yml](.github/workflows/store-ui.yml),
solo workflow_dispatch, ejecuta 24 comprobaciones públicas de tienda. No corre
automáticamente en cada deploy ni habilita transacciones.

## Cobertura y límites

La [colección de pruebas](test-framework/projects/lumbre/README.md) contiene
723 casos local/framework y 24 store opcionales. Incluye 48 combinaciones de
planificador, 60 ingredientes, 14 recetas, 132 láminas del almanaque a dos tamaños y ocho
escenarios de fichas PDF, además de las listas y recetas personalizadas.
Modelos puros incluyen 8,640 configuraciones y 1,770 pares.
No implica todos los subconjuntos de ingredientes, gramos o secuencias posibles.
UI-077 combina móvil/escritorio y aborto/HTTP 503: compara el espacio reservado
antes/después del fallo, verifica documentos nuevos en ambas recargas y conserva
datos locales/de sesión. El subconjunto de compatibilidad tiene 35 ejecuciones
por motor; no son funcionalidades distintas al repetirlo en cada motor.

Base funcional desplegada confirmada al iniciar esta revisión: commit 7971085,
[pipeline exitoso del 13 de octubre](https://github.com/zvasdfg/lumbre-playwright-python/actions/runs/38457776095).
Incluye la corrección de UI-077; todos sus jobs y auditorías npm pasaron.
La evidencia conservada de ese despliegue verifica los SHA-256 del bundle principal
y laboratorio contra CI y dos URLs anteriores con respuesta 404. Su ejecución
local fue 431 + 84 de compatibilidad; no son ejecuciones realizadas hoy ni
funcionalidades independientes. Para el resultado de la publicación documental
posterior, consultar [Actions](https://github.com/zvasdfg/lumbre-playwright-python/actions)
y [cambios verificados](docs/CHANGELOG.md), sin trasladar un PASS a otra revisión.

Pendientes reales: pruebas físicas en teléfono, baselines visuales aprobados,
auditoría WCAG completa y checkout/envío/pago/emails en un sandbox autorizado.
Los PDFs se revisan por contenido/tamaño/orígenes; eso no detecta todo solapamiento.
Los modelos de sabor y combustible no sustituyen validación sensorial o mediciones.

## Seguridad y documentación

~~~bash
node scripts/audit-public-repo.mjs
npm run test:profile --prefix portal
npm run build:static --prefix portal
~~~

El repositorio y el navegador no deben contener credenciales, cookies, datos de
clientes ni proporciones de fabricación. Solo se publican assets compilados,
imágenes aprobadas y headers; no docs, backups, source maps o informes. La limpieza
del árbol actual **no elimina lo ya expuesto en Git, caches o artifacts remotos**.
Los secretos del deploy viven en GitHub Environments, no en el JavaScript.
package.json contiene private: true para impedir publicar el paquete en npm;
no determina la visibilidad del repositorio GitHub.

### Mantenimiento y reversión

Para una entrega: revisar diff, ejecutar los contratos/tipos/build y la selección
UI afectada; publicar un commit normal a main y esperar todos los gates de CI.
Nunca reconstruir el artifact entre validación y deploy. Ante una regresión,
revertir un commit de la historia limpia y pasar los mismos gates. No volver a
mezclar ramas anteriores a la limpieza ni publicar el backup privado.
Las guías de recetas conservan evidencia histórica fechada; los HTML de diseño/QA
en docs son archivos de referencia, no especificaciones operativas vigentes.
Los doce Markdown enlazados aquí tienen responsabilidades distintas; no existen
copias de estas instrucciones en otra suite activa.

- [Seguridad, límites del escaneo y pendientes](docs/SECURITY.md)
- [Casos por ID y dominios de entrada](test-framework/projects/lumbre/README.md)
- [Core reutilizable](test-framework/README.md)
- [Agregar otro proyecto](docs/ADDING_A_PROJECT.md)
- [Crear una prueba guiada](docs/GUIDED_UI_TEST_PROTOCOL.md)
- [Snippets de Playwright](docs/PLAYWRIGHT_PYTHON_SNIPPETS.md)
- [Modelo del planificador](docs/PLANNER_MODEL.md)
- [Metodología de ingredientes](portal/data/ingredientes/METHODOLOGY.md)
- [Procedencia y revisión de recetas](docs/RECIPE_CONTENT_REVIEW.md)
- [Integración editorial de rubs](docs/RECIPE_BLEND_REVIEW_V3.md)
- [Historial resumido](docs/CHANGELOG.md)
