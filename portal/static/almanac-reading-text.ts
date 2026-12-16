import { readings001 } from "./almanac-text-001-036.ts";
import { readings037 } from "./almanac-text-037-060.ts";
import { readings061 } from "./almanac-text-061-090.ts";
import { readings091 } from "./almanac-text-091-105.ts";
import { readings106 } from "./almanac-text-106-111.ts";
import { readings112 } from "./almanac-text-112-117.ts";
import { readings118 } from "./almanac-text-118-123.ts";
import { readings124 } from "./almanac-text-124-132.ts";

// Reading equivalents for the published plates. The original artwork
// and the separate current editorial notes remain authoritative as displayed.
export const almanacReadingText: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  ...readings001, ...readings037, ...readings061, ...readings091,
  ...readings106, ...readings112, ...readings118, ...readings124,
  "004": [
    ["Fuego directo", "El dibujo sitúa el carbón en el centro, debajo del alimento. El calor se concentra en una zona; la lámina lo asocia con el sellado y los cortes delgados."],
    ["Fuego indirecto", "El dibujo separa el carbón hacia los lados y deja libre el centro. La lámina lo asocia con calor envolvente y cocción más lenta de piezas grandes."],
    ["Fuego mixto", "Toda la brasa queda a un lado. La parte con carbón es la zona directa; la otra, la indirecta. Así puedes mover el alimento entre dos zonas."],
    ["Temperaturas ilustrativas", "La escala compara aproximadamente 200 °C, 250 °C, 300 °C y más de 350 °C. Representa calor del asador, no temperatura interna del alimento. Las ventilas, el tamaño del asador y la cantidad de carbón afectan el resultado."],
  ],
  "024": [
    ["Elige una variable", "Prueba un solo cambio: cantidad o tipo de ingrediente, molienda o tostado. La muestra A conserva la mezcla base y la B incorpora el cambio; etiqueta ambas y usa la misma cantidad."],
    ["Mantén las condiciones", "Usa el mismo corte, grosor, peso, método, temperatura y tiempo de cocción; no introduzcas otros sazonadores que alteren la comparación."],
    ["Cocina, evalúa y registra", "Compara sabor, aroma, textura de la costra, jugosidad, retrogusto e impresión general. Registra cada criterio para A y B en una escala de 1 a 5, con notas sobre lo que percibiste."],
    ["Repite antes de sacar conclusiones", "Revisa si el cambio merece convertirse en la nueva base. La lámina propone 2–3 repeticiones por muestra, documentar cada intento y probar también con otras personas."],
  ],
  "074": [
    ["Enfría y guarda", "Divide la carne cocida en porciones y guárdalas en recipientes cerrados. Puedes refrigerar o congelar; etiqueta las porciones congeladas con la fecha. Para los límites de refrigeración y recalentado, consulta la nota editorial visible arriba."],
    ["Recupera la textura", "La lámina propone recalentar con algo de humedad para evitar resecar la carne: con líquido en sartén, al vapor o con tapa en microondas. El método no sustituye el control de seguridad de la nota editorial."],
    ["Combina según el corte", "Deshebra costilla para guisos, sirve arrachera en tiras o aprovecha brisket y picaña en otras preparaciones. La lámina sugiere tacos, sándwiches, arroz o bowls, quesadillas, ensaladas y huevos con carne."],
    ["Ejemplo de aprovechamiento", "Separa lo que quedó después de la comida, divide según el uso, guarda las porciones y elige después el plato en el que las vas a usar. No uses sólo el aspecto o el olor para decidir si es seguro."],
  ],
};
