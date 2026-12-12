type IngredientTone = { label: string; ink: string; swatch: string };

const tone = (label: string, ink: string, swatch: string): IngredientTone => ({ label, ink, swatch });
const salt = tone("gris perla", "#454646", "#D5D5D2");
const paprika = tone("rojo pimentón apagado", "#64382F", "#AF7664");
const driedLeaf = tone("oliva grisáceo", "#424733", "#A0A488");
const dryIvory = tone("marfil apagado", "#5A513F", "#D2C7AB");

// Material-inspired shades for subtle tinted ink on the existing technical drawing.
// Ink stays dark to retain the original line hierarchy. A tone is not a way to
// identify an ingredient or infer its origin, processing, quality or variety.
export const ingredientTones: Readonly<Record<string, IngredientTone>> = {
  // Sal
  sal_mar_gruesa: salt,
  sal_colima: salt,
  sal_kosher: salt,
  flor_sal: salt,

  // Pimienta
  pimienta_negra: tone("gris carbón", "#282426", "#777176"),
  pimienta_blanca: tone("marfil cálido", "#564D3E", "#DAD0B8"),
  pimienta_verde: tone("verde oliva", "#3F472B", "#959D70"),
  pimienta_rosa: tone("rosa apagado", "#663D46", "#B5818C"),
  pimienta_larga: tone("pardo tostado", "#4B3B31", "#927E6A"),
  granos_paraiso: tone("cobre apagado", "#623C2E", "#B0795E"),

  // Ajo y cebolla
  ajo_granulado: dryIvory,
  ajo_negro: tone("marrón negruzco", "#382C2B", "#77645E"),
  cebolla_granulada: dryIvory,
  cebolla_tostada: tone("ocre tostado", "#604733", "#BA9A73"),

  // Endulzantes
  azucar_morena: tone("ámbar tostado", "#644731", "#B28D62"),

  // Chiles: los dos tipos de paprika comparten el mismo matiz.
  chile_ancho: tone("burdeos terroso", "#4C3035", "#976B70"),
  chile_arbol: tone("rojo teja", "#622F28", "#B27464"),
  chile_guajillo: tone("rojo ladrillo", "#653630", "#AB685D"),
  chile_morita: tone("ciruela apagado", "#4E313B", "#8C6577"),
  chile_pasilla: tone("ciruela oscuro", "#3D3237", "#756069"),
  chipotle_seco: tone("pardo grisáceo", "#514438", "#9C8873"),
  paprika_dulce: paprika,
  paprika_ahumada: paprika,

  // Hierbas
  albahaca_seca: driedLeaf,
  eneldo_seco: tone("verde musgo claro", "#3E4837", "#97A687"),
  laurel: tone("oliva seco", "#494932", "#A5A27D"),
  mejorana: driedLeaf,
  oregano_mexicano: tone("verde olivo terroso", "#454632", "#999F7F"),
  perejil_seco: tone("verde hoja apagado", "#3E4731", "#90A17F"),
  romero: tone("verde salvia", "#3B4639", "#90A092"),
  salvia_seca: tone("verde ceniza", "#434B42", "#A2AA9A"),
  tomillo: driedLeaf,

  // Aromáticos
  achiote: tone("arcilla rojiza", "#623C2D", "#B67E69"),
  ajonjoli_blanco: dryIvory,
  ajonjoli_negro: tone("gris grafito", "#343237", "#7F7B82"),
  comino: tone("ocre pardo", "#554532", "#A89878"),
  hinojo: tone("verde olivo claro", "#464A31", "#ACAC84"),
  mostaza_polvo: tone("amarillo mostaza mate", "#60512F", "#C2AA72"),
  semilla_apio: tone("pardo oliva", "#4D4733", "#9D9576"),
  semilla_cilantro: tone("ocre claro", "#5A4935", "#B8A280"),
  semilla_mostaza: tone("ocre mostaza", "#5D4D2E", "#BFAA72"),

  // Cítricos
  cascara_limon: tone("amarillo verdoso mate", "#535130", "#BBB27C"),
  cascara_mandarina: tone("naranja suave", "#664631", "#C69A74"),
  cascara_naranja: tone("ámbar claro", "#654731", "#BE946F"),
  limon_negro: tone("pardo oscuro", "#43352F", "#82716A"),
  sumac: tone("vino apagado", "#54343D", "#9A6874"),

  // Canela, clavo y otras especias
  canela_cassia: tone("pardo canela", "#5D4033", "#A98770"),
  anis_estrella: tone("castaño seco", "#503A30", "#97806D"),
  cardamomo: tone("oliva claro", "#484A34", "#A5A488"),
  clavo_olor: tone("castaño oscuro", "#46342F", "#8B7366"),
  curcuma: tone("ocre dorado mate", "#635031", "#C4A274"),
  jengibre_molido: tone("beige ocre", "#5A4E39", "#C1AF8E"),
  macis: tone("terracota suave", "#643F31", "#BA8A72"),
  nuez_moscada: tone("pardo nuez", "#574335", "#A58C75"),
  pimienta_gorda: tone("pardo cálido", "#4C3C35", "#917E72"),

  // Umami
  shiitake_seco: tone("castaño seco", "#503C33", "#A48B77"),
  porcini_seco: tone("beige de hongo seco", "#594737", "#B5A08A"),
  levadura_nutricional: tone("amarillo avena", "#605235", "#C4B185"),

  // Tostados
  cafe_molido: tone("marrón café", "#3D2E2A", "#81695D"),
  cacao_puro: tone("marrón cacao", "#543C34", "#A68371"),
};
