import pages from "../data/almanac-pages.json" with { type: "json" };

// Reader vocabulary belongs to the index, not the image's alternative text.
const topics: Record<string, string> = {
  "001": "preparar asador antes de asar",
  "002": "elegir carbon briquetas vegetal combustible",
  "003": "prender encender carbon arrancar fuego chimenea",
  "004": "acomodar poner repartir distribuir brasas carbon zonas calor directo indirecto",
  "005": "regular bajar subir temperatura calor asador ventilas",
  "007": "temperatura interna terminos de carne termino medio",
  "008": "dejar descansar carne despues asar cortar reposar",
  "009": "limpiar parrilla asador rejilla mantenimiento",
  "010": "controlar evitar apagar llamaradas llamas flamas grasa fuego",
  "017": "armar hacer preparar mezcla base rub condimentos",
  "024": "comparar probar dos mezclas sazonadores condimentos prueba a b",
  "028": "elegir parrilla tipos parrillas equipos",
  "029": "elegir ahumador equipos ahumar",
  "039": "grasa infiltrada vetas marmoleado marmoleada",
  "040": "direccion fibra veta cortar contra fibras",
  "045": "costillar costillas brisket pecho coccion lenta",
  "048": "costillar costillas de cerdo puerco",
  "049": "pechuga muslos pollo",
  "058": "tabla tablas picar cortar carne higiene",
  "059": "sarten hierro fundido curar limpiar",
  "060": "medir temperatura termometro poner sonda",
  "070": "costo precio por persona porcion",
  "071": "cuanta carne comprar por persona invitados porciones",
  "073": "peso perdido pierde carne merma rendimiento",
  "074": "sobras guardar recalentar aprovechar sobro carne refrigerar",
  "076": "estancamiento stall temperatura no sube",
  "077": "reavivar brasas carbon apagado volver prender fuego",
  "078": "sin sabor desabrida falta sazon",
  "079": "carne quemada quemado por fuera cruda por dentro quema quemar",
  "089": "interpretar color humo blanco azul negro",
  "099": "elegir tipo madera leña ahumar humo",
  "105": "asar verduras vegetales hortalizas parrilla",
};

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, " ").trim();
}

const index = pages.map((page, i) => ({
  page,
  index: i + 1,
  title: normalize(page.title),
  terms: normalize(`${page.title} ${page.alt} ${topics[page.document] ?? ""}`).split(" "),
}));

const fillers = new Set("como que hacer el la los las de del al a para con un una mi en me puedo se".split(" "));

export function findPlates(input: string) {
  const query = normalize(input);
  if (!query) return [];
  const exact = index.filter(entry => entry.title === query);
  if (exact.length) return exact;
  const terms = query.split(" ").filter(word => !fillers.has(word));
  if (!terms.length) return [];
  return index.filter(entry => terms.every(term =>
    /^\d+$/.test(term)
      ? entry.page.document === term.padStart(3, "0") || (terms.length > 1 && entry.terms.includes(term))
      : entry.terms.some(word => word.startsWith(term))
  ));
}
