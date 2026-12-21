import pages from "../data/almanac-pages.json" with { type: "json" };

// Reader vocabulary belongs to the index, not the image's alternative text.
const topics: Record<string, string> = {
  "001": "preparar asador antes de asar",
  "002": "elegir carbon briquetas vegetal combustible",
  "003": "prender encender carbon arrancar fuego chimenea",
  "004": "acomodar poner repartir distribuir brasas carbon zonas calor directo indirecto",
  "005": "regular bajar subir temperatura calor asador ventilas",
  "007": "temperatura interna terminos de carne termino medio",
  "008": "dejar descansar carne despues asar cortar reposar cuanto",
  "009": "limpiar parrilla asador rejilla mantenimiento",
  "010": "controlar evitar apagar llamaradas llamas flamas grasa fuego",
  "012": "poner sal",
  "017": "armar hacer preparar mezcla base rub condimentos",
  "024": "comparar probar dos mezclas sazonadores condimentos rubs prueba a b",
  "028": "comprar elegir parrilla tipos parrillas equipos",
  "029": "elegir ahumador equipos ahumar",
  "039": "grasa infiltrada vetas marmoleado marmoleada",
  "040": "direccion fibra veta cortar contra fibras carne",
  "045": "costillar costillas brisket pecho coccion lenta",
  "048": "costillar costillas de cerdo puerco",
  "049": "pechuga muslos pollo",
  "058": "tabla tablas picar cortar carne higiene",
  "059": "sarten hierro fundido curar limpiar",
  "060": "medir temperatura termometro poner posicion sonda",
  "070": "costo precio por persona porcion",
  "071": "cuanta carne comprar por persona invitados porciones",
  "073": "peso perdido pierde carne merma rendimiento cuanto cocinar",
  "074": "sobras guardar recalentar aprovechar sobro carne refrigerar",
  "076": "estancamiento stall temperatura no sube brisket",
  "077": "reavivar brasas carbon apagado volver prender fuego",
  "078": "sin sabor desabrida falta sazon",
  "079": "carne quemada quemado por fuera cruda por dentro quema quemar",
  "089": "interpretar color humo blanco azul negro",
  "099": "elegir tipo madera leña ahumar humo",
  "105": "asar verduras vegetales hortalizas parrilla",
  "106": "equipo básico empezar asar principiantes pinzas cuchillo espátula guantes atizador chimenea cepillo",
  "107": "elegir comparar sonda instantáneo inalámbrico medir temperatura",
  "108": "ventilas deflector canasta carbón chimenea divisor separar brasas",
  "109": "tabla marinar inyector shaker garras martillo hilo",
  "110": "chef deshuesar filetear hachuela cuchillo trinchador",
  "111": "parrilla rejilla plancha hierro fundido acero sartén piedra",
  "112": "descongelar carne corte congelada refrigerador agua fría microondas rápido",
  "113": "higiene lavar separar usar mismo plato carne cruda cocida crudo cocido utensilios pinzas tablas",
  "114": "temperatura segura comer carne molida res cerdo pescado aves pollo pavo termómetro",
  "115": "asar carbón leña co intoxicación ventilación cochera garaje espacios cerrados",
  "116": "prender parrilla gas válvula tanque fuga",
  "117": "incendio llamaradas apagar flamas ceniza",
  "118": "marinar adobar diferencias marinado salmuera húmeda",
  "119": "cuánto tiempo marinar ácido limón vinagre textura",
  "120": "salar carne anticipación poner sal día antes 24 horas dry brine",
  "121": "cantidad sal por kilo rub gramos dosis",
  "122": "poner sazonador sazonar reposo altura capas",
  "123": "ablandar carne dura yogurt bromelina",
  "124": "costillar cerdo costillas baby back tiempo asador",
  "125": "hamburguesa carne molida res grasa 80 20",
  "126": "embutidos salchicha asar sin reventar evitar revienten",
  "127": "spatchcock pollo abierto aplanado asado espinazo",
  "128": "camarón mariscos asados tiempo cocción minutos por lado",
  "129": "cuándo envoltura papel carnicero aluminio foil pecho res meseta stall",
  "130": "sellado inverso sellar grueso bistec",
  "131": "elotes maíz mazorca hoja aluminio",
  "132": "acompañar acompañamientos guarnición salsa carne asada guacamole pico gallo chimichurri",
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

const fillers = new Set(
  "como que hacer hago el la lo los las de del al a para con un una mi en me puedo se es son si y o entre desde necesito sirve cuantos donde".split(" ")
);

// Connect everyday wording with indexed concepts. Keep unknown words and
// qualifiers (e.g. the protein or cooking method) mandatory in every result.
const variants = new Map([
  ["conviene", "elegir"], ["descongelo", "descongelar"], ["seguro", "segura"],
  ["ponerle", "poner"], ["pongo", "poner"], ["suavizar", "ablandar"],
  ["costillita", "costilla"], ["costillitas", "costillas"], ["puerco", "cerdo"],
  ["prendo", "prender"], ["reparto", "repartir"], ["dejo", "dejar"], ["comparo", "comparar"],
  ["corto", "cortar"], ["estanco", "estancamiento"], ["evito", "evitar"],
  ["ablando", "ablandar"], ["ablandarla", "ablandar"], ["envuelvo", "envolver"], ["acompano", "acompanar"],
]);

export function findPlates(input: string) {
  const normalized = normalize(input);
  // Interpret the printed identifier as an exact reference, not a keyword
  // or a number inside a topic such as the 80/20 burger ratio.
  const reference = /^(?:doc(?:umento)?|lamina|pagina|infografia) *(\d{1,3})(?: (.+))?$/.exec(normalized);
  const candidates = reference ? index.filter(entry => entry.page.document === reference[1].padStart(3, "0")) : index;
  if (reference && !reference[2]) return candidates;
  const query = reference?.[2] ?? normalized;
  if (!query) return [];
  const exact = candidates.filter(entry => entry.title === query);
  if (exact.length) return exact;
  const terms = query.replace(/\bpor que\b/g, "").replace(/\bsale humo\b/g, "humo")
    .split(" ").filter(word => word && !fillers.has(word)).map(word => variants.get(word) ?? word);
  if (!terms.length) return [];
  return candidates.filter(entry => terms.every(term =>
    /^\d+$/.test(term)
      ? entry.page.document === term.padStart(3, "0") || (terms.length > 1 && entry.terms.includes(term))
      : entry.terms.some(word => word.startsWith(term))
  ));
}

// A technique isn't a recipe. Only point to a specific topic when the entire
// query matches its vocabulary, never as a way around a dietary exclusion.
export function recipeTechnique(input: string) {
  const query = normalize(input);
  if (/\b(?:sin|ni|no|libres?|evitar|excepto|alergia|alergic[oa]s?)\b/.test(query)) return;
  if (!/\b(?:chorizos?|salchichas?|elotes?|guarniciones|salsas|reverse sear|sellado inverso|salmuera|descongelar|descongelo|mariposa|spatchcock|lena|maderas?)\b/.test(query)) return;
  return findPlates(query)[0]?.page;
}
