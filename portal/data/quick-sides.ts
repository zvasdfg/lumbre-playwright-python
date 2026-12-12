export type QuickSideRecipe = {
  label: string;
  servings: number;
  ingredients: readonly string[];
  steps: readonly string[];
  source?: { title: string; url: string };
};

const side = (label: string, ingredients: readonly string[], steps: readonly string[], source?: QuickSideRecipe["source"]): QuickSideRecipe =>
  ({ label, servings: 4, ingredients, steps, ...(source ? { source } : {}) });

// Small kitchen recipes for four. Cooking times are cues; the planner's
// per-person shopping amounts and the recipes' base quantities are separate.
const recipes: Readonly<Record<string, QuickSideRecipe>> = {
  tortillas: side("Tortillas de maíz", ["12 tortillas de maíz"], [
    "Calienta por tandas en comal seco, unos segundos por lado. Apílalas en un paño limpio para que sigan suaves.",
  ]),
  cebollitas: side("Cebollitas cambray", ["12 cebollitas cambray", "1 cucharada de aceite", "1 limón", "Sal al gusto"], [
    "Retira las raíces y deja parte del tallo. Pincela las cebollitas con aceite.",
    "Ásalas a fuego medio de 8 a 12 min, girándolas hasta que doren y se ablanden. Termina con limón y sal.",
  ]),
  nopales: side("Nopales asados", ["400 g de nopales limpios", "1 cucharada de aceite", "1 limón", "Sal al gusto"], [
    "Pincela los nopales y ásalos a fuego medio de 4 a 6 min por lado, hasta que estén tiernos y tengan marcas.",
    "Córtalos en tiras y termina con limón y sal.",
  ]),
  salsa: side("Salsa tatemada", ["150 g de jitomate", "¼ de cebolla chica (unos 25 g)", "1 diente de ajo", "½ chile serrano (o al gusto)", "Sal al gusto"], [
    "Tatema los vegetales en un comal seco; retira el ajo y el chile en cuanto doren. Deja el jitomate hasta que se ablande.",
    "Pela el ajo. Machaca todo en molcajete o licúa a pulsos, con textura. Prueba y ajusta la sal.",
  ]),
  frijoles: side("Frijoles cocidos", ["360 g de frijoles cocidos y escurridos", "80 ml de caldo de frijol o agua", "¼ de cebolla chica picada", "1 cucharadita de aceite", "Sal al gusto"], [
    "Sofríe la cebolla en el aceite hasta que se suavice.",
    "Añade los frijoles y el caldo; deja hervir suavemente 5 min. Machaca una cucharada de frijoles para espesar y ajusta la sal.",
  ]),
  elotes: side("Elotes asados", ["2 elotes sin hojas ni barbas", "1 cucharada de aceite", "1 limón", "Sal al gusto"], [
    "Pincela con aceite y asa a fuego medio. Gira cada pocos minutos hasta que los granos estén tiernos y se doren por partes.",
    "Corta cada elote en dos porciones y sirve con limón y sal.",
  ]),
  col: side("Ensalada de col", ["230 g de col finamente rebanada", "60 g de zanahoria rallada", "2 cucharadas de mayonesa", "1 cucharada de vinagre de manzana", "Sal y pimienta al gusto"], [
    "Mezcla la mayonesa con el vinagre, la sal y la pimienta. Incorpora la col y la zanahoria.",
    "Refrigera al menos 15 min para integrar el aderezo. Sirve fría.",
  ]),
  papas: side("Papas doradas a la parrilla", ["500 g de papas", "1 cucharada de aceite", "Sal o Sazonador Multiuso Lumbre (LMB-F-001), al gusto"], [
    "Corta las papas en cubos de unos 2 cm. Hiérvelas 7–8 min hasta que empiecen a suavizarse y escúrrelas bien.",
    "Mezcla con aceite y dora en una plancha o canastilla de parrilla a fuego medio de 10 a 15 min, volteando hasta que se ablanden por dentro. Sazona al final.",
  ]),
  limon: side("Limones", ["2 limones"], [
    "Lava y corta en gajos. Sírvelos aparte para que cada quien exprima limón sobre el pescado o los camarones al comer.",
  ]),
  arroz: side("Arroz blanco", ["150 g de arroz blanco de grano largo", "300 ml de agua", "1 cucharadita de aceite", "Sal al gusto"], [
    "Enjuaga y escurre el arroz. Ponlo en una olla con el agua, el aceite y la sal; lleva a hervor.",
    "Tapa y cocina a fuego bajo de 15 a 18 min, hasta que absorba el agua. Apaga, reposa tapado 5 min y separa los granos con un tenedor.",
  ]),
  verduras: side("Verduras asadas", ["450 g en total de calabacita, pimiento y cebolla", "1 cucharada de aceite", "Sal o Sazonador Multiuso Lumbre (LMB-F-001), al gusto"], [
    "Corta las verduras en tiras de grosor similar y mezcla con el aceite.",
    "Asa en una plancha o canastilla a fuego medio de 8 a 12 min, moviendo para dorar parejo. Sazona al retirar.",
  ]),
  pure: side("Puré de papa", ["500 g de papas", "80 ml de leche", "25 g de mantequilla", "Sal al gusto"], [
    "Pela y corta las papas. Hierve hasta que un tenedor entre con facilidad y escurre bien.",
    "Machaca en la olla. Añade la mantequilla y la leche tibia poco a poco, hasta la consistencia que prefieras; ajusta la sal.",
  ]),
  chorizo: side("Chorizo fresco", ["200 g de chorizo fresco de cerdo"], [
    "Cocina los chorizos enteros en una plancha o sartén a fuego medio, girándolos. Confirma 71 °C en el centro con un termómetro.",
    "Sírvelos en trozos como guarnición para los tacos; no sustituyen el corte principal.",
  ], { title: "FoodSafety.gov · temperatura interna para salchichas de cerdo", url: "https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures" }),
  pan: side("Panes para servir", ["4 panes para sándwich o teleras chicas"], [
    "Abre y tuesta solo el lado cortado justo antes de rellenar, para conservar suave el exterior.",
  ]),
};

export const getQuickSideRecipe = (id: string): QuickSideRecipe | undefined => Object.hasOwn(recipes, id) ? recipes[id] : undefined;
