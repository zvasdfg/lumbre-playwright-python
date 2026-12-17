import type { RecipePreparation } from "./recipe-preparations.ts";
import type { RecipeSourceId } from "./recipe-sources.ts";
import { QUICK_COOKS, type QuickCook } from "./quick-cooks.ts";
import { recipeEssentials, type MeatPlan, type ShoppingList } from "../static/meat-portion.ts";

type QuickRecipePreparation = RecipePreparation & { cookTime: string };
type RecipeTime = { total: string; prep: string; cook: string; action?: string; rest?: string; extra?: string };
type RecipeLine = string | ((plan?: MeatPlan, salted?: boolean) => string);
type OptionalIngredient = [grams: number, description: string, basis: "meat" | "servings"];
type RecipeTemplate = (custom?: { plan: MeatPlan; list?: ShoppingList | null }, salted?: boolean) => QuickRecipePreparation;
const directSources = ["grill", "temperatures"] as const;
const smokeSources = ["grill", "smoke", "temperatures"] as const;
const seafoodSources = ["grill", "seafood", "temperatures"] as const;

function weightLabel(grams: number) {
  if (grams < 1) return "menos de 1 g";
  const rounded = Math.round(grams);
  return rounded >= 1000 ? `${rounded / 1000} kg` : `${rounded} g`;
}

// Only scale explicitly measured ingredients. Do not infer quantities from
// free text: it also contains temperatures, durations, thicknesses and SKUs.
function quickRecipe(
  recipeId: number, time: RecipeTime, fire: string,
  protein: RecipeLine, extras: OptionalIngredient[], steps: RecipeLine[],
  doneness: string, sources: readonly RecipeSourceId[] = directSources,
): RecipeTemplate {
  const cook = QUICK_COOKS.find(item => item.recipeId === recipeId);
  if (!cook) throw new Error(`Falta la referencia de la receta ${recipeId}`);
  const { rawGrams, servings, burgerBun, oilGrams } = cook.recipeBatch;
  const phases = [`${time.prep} preparación`, `${time.cook} ${time.action ?? "cocción"}`];
  if (time.rest) phases.push(`${time.rest} reposo`);
  return (custom, salted) => {
    const plan = custom?.plan;
    const line = (text: RecipeLine) => typeof text === "string" ? text : text(plan, salted);
    const required = custom
      ? (custom.list?.ingredients ?? recipeEssentials(cook, custom.plan)).filter(item => item.id === "pan" || item.id === "aceite")
        .map(item => `${item.label}: ${item.quantity}`)
      : [
          ...(burgerBun ? [`${servings} panes para hamburguesa (aprox. ${servings * 70} g)`] : []),
          ...(oilGrams ? [`${oilGrams} g de aceite neutro`] : []),
        ];
    const optional = extras.map(([grams, description, basis]) => {
      const ratio = !plan ? 1 : basis === "meat" || !plan.guests ? plan.rawGrams / rawGrams : plan.guests / servings;
      return `${weightLabel(grams * ratio)} de ${description}`;
    });
    return {
      servings: plan?.guests ?? servings, total: time.total, cookTime: time.cook,
      timing: `${phases.join(" · ")}${time.extra ? `; ${time.extra}` : ""}; encendido y precalentamiento aparte`, fire,
      ingredients: [
        `${plan?.purchaseLabel ?? weightLabel(rawGrams)} de ${line(protein)}`,
        ...required, ...optional, `Sazonador Lumbre ${cook.productCode}, al gusto`,
      ],
      steps: steps.map(line), doneness,
      sources: [...sources, "handling", "outdoor"],
    };
  };
}

// New editorial recipes, not kitchen-tested. Weights are raw purchase inputs;
// the calculator models a reference batch and is not a clock for doneness.
const templates: Record<number, RecipeTemplate> = {
  103: quickRecipe(103, { total: "27–35 min", prep: "10 min", cook: "12–20 min", action: "asado", rest: "5 min" }, "Fuego directo, alrededor de 220 °C. Conserva un espacio sin brasas para retirar la carne si hay llamaradas.",
    "arrachera o bistec de res sin hueso, natural y de grosor similar", [], [
      (_, salted) => salted
        ? "Seca la carne y úntala con el aceite, sin añadir más sal ni mezcla."
        : "Seca la carne. Úntala con el aceite y una capa ligera de LMB-F-002 antes de asar; no añadas sal ni pimienta por separado.",
      "Con el asador caliente, coloca las piezas en una sola capa. Dora por ambos lados; para bisteces delgados, empieza a medir desde los primeros minutos.",
      "Mide por el costado hasta llegar al centro de la pieza más gruesa. Retira cada pieza al alcanzar la temperatura mínima; si no caben todas, asa por tandas.",
      "Deja reposar 5 minutos y rebana contra la fibra. Usa un plato limpio para servir.",
    ], "Res en corte entero: mínimo 63 °C y al menos 3 minutos de reposo. Si está inyectada o ablandada mecánicamente, respeta también las indicaciones del envase."),
  104: quickRecipe(104, { total: "35–40 min", prep: "12 min", cook: "15–20 min", rest: "8 min" }, "Dos zonas: alrededor de 220 °C en el asador; directo para dorar, indirecto para terminar.",
    plan => plan ? "ribeye sin hueso (2.5–3 cm de grosor)" : "ribeye sin hueso (2 piezas de 400 g y 2.5–3 cm de grosor)", [], [
      (_, salted) => salted
        ? "Seca los ribeyes y úntalos con aceite, sin añadir más sal ni mezcla."
        : "Seca los ribeyes, aceita y aplica una capa ligera de LMB-F-002 antes de cocinarlos. No agregues sal ni pimienta aparte.",
      "Dora en la zona directa por ambos lados. Si sube una llama, mueve el corte a la zona indirecta; no lo dejes sobre la llama.",
      "Termina en indirecto con la tapa puesta. Mide por el costado al centro, sin dejar la punta del termómetro en la grasa.",
      "Reposa 8 minutos en un plato limpio y corta para compartir.",
    ], "Res en corte entero: mínimo 63 °C y al menos 3 minutos de reposo. El grosor y la temperatura del asador modifican el tiempo."),
  105: quickRecipe(105, { total: "25–30 min", prep: "10 min", cook: "15–20 min", action: "cocción por tandas" }, "Directo medio-alto, alrededor de 220 °C; parrilla limpia y ligeramente aceitada.",
    plan => plan ? "carne molida de res refrigerada" : "carne molida de res refrigerada (4 porciones de 150 g)",
    [[120, "jitomate lavado en rebanadas (opcional)", "servings"], [40, "lechuga lavada (opcional)", "servings"]], [
      plan => `Tuesta las caras cortadas del pan en la rejilla limpia y reserva ${plan && plan.guests <= 1 ? "el pan" : "los panes"} en un plato limpio. Mantén el pan y los vegetales separados de la carne cruda.`,
      (plan, salted) => {
        const patties = !plan ? "cuatro hamburguesas de grosor similar" : !plan.guests ? "una hamburguesa de prueba" : plan.guests === 1
          ? "una hamburguesa" : `${plan.guests} hamburguesas de grosor similar`;
        const seasoning = salted ? "sin añadir más sal ni mezcla" : "y aplica LMB-F-002 justo antes de asar sin añadir sal ni pimienta extra";
        return `Forma ${patties} sin apretar de más. Pincela con aceite ${seasoning}. Asa por ambos lados sin presionar${plan && plan.guests <= 1 ? "la" : "las"}.`;
      },
      "Mide cada hamburguesa por el costado hasta el centro. Si se dora demasiado pronto, termina más lejos de las brasas.",
      plan => {
        const single = plan && plan.guests <= 1;
        const remove = single ? "Retírala solo cuando llegue a temperatura" : "Retira solo las que ya estén a temperatura";
        return `${remove}, con utensilios limpios. Arma en ${single ? "el pan tostado" : "los panes tostados"} con el jitomate y la lechuga si los usas. No reutilices el plato ni los utensilios de la carne cruda sin lavarlos.`;
      },
    ], "Carne molida de res: mínimo 71 °C (160 °F) en el centro. Que deje de verse rosada no sustituye la medición."),
  106: quickRecipe(106, { total: "8–10 h aprox.", prep: "20 min", cook: "7–9 h", action: "ahumado", rest: "25 min" }, "Ahumado indirecto con tapa a 125 °C como punto de partida. Verifica que la placa quepa fuera del calor directo y que cierre la tapa; usa sólo la fuente de humo admitida por tu equipo.",
    plan => plan ? "costillar de res de la placa (short ribs), crudo con hueso" : "costillar de res de la placa (short ribs), una pieza cruda con hueso",
    [[120, "agua (opcional para envolver)", "meat"]], [
      (_, salted) => salted
        ? "Retira solo la grasa dura superficial que estorbe. Seca la placa sin añadir más sal ni mezcla."
        : "Retira solo la grasa dura superficial que estorbe. Seca la placa y aplica una capa ligera de LMB-F-002 antes de ahumar; no añadas sal ni pimienta aparte.",
      "Acomoda las costillas con los huesos hacia abajo en la zona indirecta. Vigila la temperatura a la altura de la rejilla, no solo en la tapa.",
      "Cuando la corteza esté firme, puedes envolver con un poco de agua si los bordes se resecan. Sigue en indirecto y mide entre huesos, sin tocarlos.",
      "Retira cuando la sonda entre con poca resistencia y la carne cumpla la temperatura mínima. Reposa 25 minutos y corta entre los huesos.",
    ], "63 °C y al menos 3 minutos de reposo son el mínimo sanitario del corte entero; las costillas necesitan más cocción para quedar tiernas. Comprueba con sonda, no solo por horas.", smokeSources),
  107: quickRecipe(107, { total: "9 h 30 min–13 h 30 min", prep: "30 min", cook: "8–12 h", action: "ahumado", rest: "1 h" }, "Ahumado indirecto con tapa a 125 °C. Mide antes de encender: la pieza completa debe caber en la zona indirecta con la tapa cerrada. El encino es opcional si tu equipo admite madera para ahumar.",
    plan => !plan ? "brisket entero crudo antes de recortar (packer: plano y punta unidos; busca una pieza de 4.5–5.5 kg)"
      : plan.mode === "available" && plan.trimmed ? "brisket crudo, ya recortado"
      : !plan.guests ? "brisket crudo antes de recortar" : "brisket entero crudo antes de recortar (plano y punta unidos)",
    [[150, "agua (opcional al envolver)", "meat"]], [
      plan => plan?.mode === "available" && plan.trimmed
        ? "Trabaja con la pieza fría. Como ya está recortada, conserva la capa de grasa que queda y no separes el plano de la punta."
        : "Trabaja con la pieza fría. Con un cuchillo afilado retira la membrana plateada y los pegotes de grasa dura. Si la capa exterior es gruesa, rebájala a unos 5–8 mm sin desnudar la carne ni separar el plano de la punta.",
      (_, salted) => salted
        ? "Seca la pieza sin añadir más sal ni mezcla. Colócala lejos de las brasas, cierra la tapa y mantén estable el calor hasta que se forme una corteza firme."
        : "Seca y aplica una capa ligera de LMB-F-002, sin sal ni pimienta extra. Coloca la pieza lejos de las brasas, cierra la tapa y mantén estable el calor hasta que se forme una corteza firme.",
      "Puedes humedecer ligeramente los bordes con agua y envolver cuando la corteza esté firme. Termina en indirecto y comprueba con la sonda en la parte gruesa del plano, evitando la unión de grasa entre los músculos.",
      "Retira cuando la sonda entre con poca resistencia. Reposa cerca de 1 hora, manteniendo la carne caliente. Al servir, separa el plano de la punta y rebana cada músculo contra su propia fibra.",
    ], "El mínimo sanitario de res en pieza entera es 63 °C y al menos 3 minutos de reposo. Para que quede tierno necesita seguir cocinándose. El grosor, el recorte y el equipo cambian el tiempo; no uses este mismo plan para el plano o la punta por separado.", smokeSources),
  108: quickRecipe(108, { total: "4 h 30 min–5 h 30 min", prep: "20 min", cook: "4–5 h", action: "en asador", rest: "10 min" }, "Asador tapado, en indirecto a 125 °C. En horno doméstico, usa 177 °C: calcula 1 h 30 min–2 h como referencia para un costillar de 0.9–1.8 kg, hasta que esté tierno. El tiempo y el cálculo de combustible del asador no aplican al horno.",
    plan => `costillar de lomo de cerdo crudo con hueso (${plan ? "" : "una pieza; "}baby back)`,
    [[70, "salsa BBQ comercial (opcional para barnizar)", "meat"]], [
      (_, salted) => salted
        ? "Retira la membrana del lado de los huesos si está presente. Seca el costillar sin añadir más sal ni mezcla."
        : "Retira la membrana del lado de los huesos si está presente. Seca y aplica una capa ligera de LMB-F-003 antes de cocinar, sin añadir sal, pimienta ni azúcar aparte.",
      "Coloca el costillar con el hueso hacia abajo. En asador, ponlo fuera de la zona de brasas; para humo, usa solo el accesorio o combustible compatible. En horno, usa una charola con borde.",
      "Cuando la carne esté cerca de tierna, puedes barnizar con una capa fina de salsa. Vigila que no se queme; reserva aparte cualquier salsa que vayas a servir.",
      "Mide en la carne sin tocar hueso y comprueba que la sonda entre con poca resistencia. Reposa 10 minutos y corta entre los huesos.",
    ], "Cerdo en corte entero: mínimo 63 °C y al menos 3 minutos de reposo. Para costillas tiernas necesitas cocción adicional; no decidas por un tiempo fijo.", ["ribs", "grill", "smoke", "temperatures"]),
  109: quickRecipe(109, { total: "33–43 min", prep: "10 min", cook: "18–28 min", rest: "5 min" }, "Directo medio, alrededor de 200 °C. El tiempo corresponde a bisteces, no a un lomo entero.",
    plan => `lomo de cerdo sin hueso en ${plan ? "" : "cuatro "}bisteces de 2–2.5 cm`, [], [
      (_, salted) => salted
        ? "Seca los bisteces y unta el aceite, sin añadir más sal ni mezcla."
        : "Seca los bisteces, unta el aceite y aplica una capa ligera de LMB-F-003. No añadas sal, pimienta ni azúcar antes de asar.",
      "Dora de ambos lados a calor medio. Si la superficie se oscurece antes de que el centro esté listo, mueve las piezas a una zona de menor calor.",
      "Mide el centro por el costado; revisa primero los bisteces más delgados y retira conforme estén listos.",
      "Reposa 5 minutos en un plato limpio antes de cortar y servir.",
    ], "Cerdo en bistec entero: mínimo 63 °C y al menos 3 minutos de reposo."),
  110: quickRecipe(110, { total: "7 h 45 min–9 h 45 min", prep: "15 min", cook: "7–9 h", action: "ahumado", rest: "30 min" }, "Ahumado indirecto con tapa a 125 °C. La especie de madera es opcional; si añades madera debe estar autorizada para el equipo y ser apta para cocinar.",
    plan => `espaldilla alta de cerdo (Boston butt) cruda sin hueso${plan ? "" : ", en una pieza"}`,
    [[150, "agua (opcional al tapar)", "meat"]], [
      (_, salted) => salted
        ? "Seca la espaldilla sin añadir más sal ni mezcla."
        : "Seca la espaldilla y sazona con una capa ligera de LMB-F-003 antes de ahumar. No agregues sal, pimienta ni azúcar aparte.",
      "Acomoda en la zona indirecta y tapa el asador. Vigila la temperatura de la rejilla hasta que la corteza se afirme.",
      "Si hace falta proteger bordes secos, pasa la espaldilla a una charola con un poco de agua y cúbrela. Continúa en indirecto hasta que la sonda entre con poca resistencia.",
      "Deja reposar 30 minutos, deshebra y recupera la cantidad de jugos que necesites, sin la grasa sobrante. Sirve caliente.",
    ], "Cerdo en corte entero: mínimo 63 °C y al menos 3 minutos de reposo. Para deshebrar, continúa hasta que la carne ceda con facilidad al separar fibras; no es otro mínimo sanitario.", smokeSources),
  111: quickRecipe(111, { total: "1 h 30 min–1 h 55 min", prep: "15 min", cook: "65–90 min", rest: "10 min" }, "Indirecto con tapa, alrededor de 185 °C; pollo entero sin relleno, sobre rejilla o charola compatible.",
    plan => plan?.guests === 0 ? "pollo crudo con hueso" : "pollo entero crudo, sin menudencias", [], [
      (_, salted) => salted
        ? "No laves el pollo. Seca con papel y úntalo con aceite, sin añadir más sal ni mezcla."
        : "No laves el pollo. Seca con papel, úntalo con aceite y aplica una capa ligera de LMB-F-004 antes de asar; no añadas sal ni pimienta extra.",
      "Acomoda el pollo con la pechuga hacia arriba, apartado de las brasas. Deja la cavidad vacía y cierra la tapa.",
      "Empieza a medir antes del final estimado. Comprueba la parte más gruesa de la pechuga y la parte interna del muslo y del ala, sin tocar hueso.",
      "Si falta temperatura en alguna zona, sigue en indirecto y vuelve a medir. Reposa 10 minutos antes de trinchar sobre una tabla limpia.",
    ], "74 °C en pechuga, parte interna del muslo y del ala. El tamaño del ave y el calor real cambian la duración."),
  112: quickRecipe(112, { total: "1 h 5 min–1 h 20 min", prep: "10 min", cook: "50–65 min", rest: "5 min" }, "Indirecto con tapa, alrededor de 190 °C, sin apilar piezas.",
    "muslos o piernas de pollo crudos con hueso, de tamaños parecidos", [], [
      (_, salted) => salted
        ? "No laves las piezas. Seca y unta con aceite, sin añadir más sal ni mezcla."
        : "No laves las piezas. Seca, unta con aceite y cubre con una capa ligera de LMB-F-004 antes de cocinar; no añadas sal ni pimienta aparte.",
      "Acomoda las piezas separadas en indirecto. Cocina con tapa y cambia de posición las que estén más cerca de la fuente de calor a mitad de cocción.",
      "Mide en la zona más carnosa, lejos del hueso. Retira solo las piezas que hayan alcanzado el mínimo; las grandes pueden necesitar más tiempo.",
      "Deja reposar 5 minutos en una fuente limpia. No uses las pinzas que tocaron pollo crudo sin lavarlas.",
    ], "Pollo en piezas: 74 °C en la parte más gruesa de cada una."),
  113: quickRecipe(113, { total: "33–48 min", prep: "10 min", cook: "18–33 min", rest: "5 min" }, "Dos zonas, alrededor de 190 °C; directo breve para marcar e indirecto para terminar.",
    plan => `pechuga de pollo cruda sin hueso (${plan ? "" : "4 "}filetes de grosor parecido)`, [], [
      (_, salted) => salted
        ? "Iguala el grosor de los filetes para que se cocinen parejo. No los laves: seca y aceita, sin añadir más sal ni mezcla."
        : "Iguala el grosor de los filetes para que se cocinen parejo. No los laves: seca, aceita y aplica una capa ligera de LMB-F-004, sin sal ni pimienta extra.",
      "Dora por ambas caras en directo, sin dejar las piezas sobre llamas. Pasa a indirecto y cierra la tapa.",
      "Mide por el costado hasta el centro del filete más grueso y comprueba también los demás. No dejes los delgados esperando a que se cuezan los gruesos.",
      "Retira cada filete cuando esté listo y reposa 5 minutos en un plato limpio.",
    ], "Pechuga de pollo: 74 °C en la parte más gruesa; las piezas delgadas pueden llegar antes."),
  114: quickRecipe(114, { total: "3 h 35 min–4 h 20 min", prep: "20 min", cook: "2 h 45 min–3 h 30 min", rest: "30 min", extra: "descongelación aparte" }, "Indirecto con tapa, alrededor de 175 °C. Pavo completamente descongelado, sin relleno; confirma que cierre la tapa sin tocar el ave.",
    plan => plan?.guests === 0 ? "pavo crudo con hueso" : "pavo entero crudo y sin relleno, descongelado en refrigeración", [], [
      (_, salted) => salted
        ? "Quita las menudencias y seca la piel sin lavar el ave. Unta aceite sin añadir más sal ni mezcla."
        : "Quita las menudencias y seca la piel sin lavar el ave. Unta aceite y una capa ligera de LMB-F-004. Si el pavo ya viene salado, aplica poco y no añadas sal extra.",
      "Ponlo con la pechuga arriba sobre una rejilla con charola en la zona indirecta. Mantén vacía la cavidad, cierra la tapa y vigila el calor cerca del ave.",
      "Empieza a medir desde las 2 h 30 min. Revisa la pechuga gruesa y la parte interna del muslo y del ala sin tocar hueso. Sigue cocinando si alguna zona no ha alcanzado 74 °C.",
      "Deja reposar 30 minutos antes de trinchar. Cocina hasta la temperatura indicada, no hasta agotar el tiempo presupuestado.",
    ], "74 °C en pechuga, parte interna del muslo y del ala. La estimación no incluye descongelación y no se extrapola directamente a un pavo de otro peso."),
  115: quickRecipe(115, { total: "22–30 min", prep: "10 min", cook: "12–20 min", action: "cocción por tandas" }, "Directo medio, alrededor de 195 °C; rejilla limpia o canastilla apta para pescado.",
    plan => `filete de pescado firme crudo (${plan ? "" : "4 "}filetes de tamaño similar)`, [], [
      (_, salted) => salted
        ? "Solo si están crudos: seca los filetes y retira las espinas sueltas. Unta aceite sin añadir más sal ni mezcla."
        : "Seca los filetes y retira las espinas sueltas. Unta aceite y una capa ligera de LMB-F-001 antes de asar, sin sal ni pimienta extra.",
      "Coloca los filetes en la canastilla o en una rejilla limpia y aceitada. Si tienen piel, empieza con la piel hacia abajo.",
      "Voltea con cuidado cuando la pieza se desprenda. Mide en el centro desde un costado y revisa antes las piezas más delgadas.",
      "Retira a una fuente limpia cuando estén cocidos. Si no caben separados, repite por tandas.",
    ], "Pescado: 63 °C en la parte más gruesa; si no es posible medir un filete fino, la carne debe estar opaca y separarse fácilmente.", seafoodSources),
  116: quickRecipe(116, { total: "17–25 min", prep: "10 min", cook: "7–15 min", action: "cocción por tandas" }, "Directo medio-alto, alrededor de 205 °C, en canastilla o brochetas aptas para asador.",
    "camarón crudo limpio: pelado y desvenado", [], [
      (_, salted) => salted
        ? "Solo si está crudo: seca el camarón con papel. Mézclalo con aceite sin añadir más sal ni mezcla."
        : "Seca el camarón con papel. Mezcla con aceite y una capa fina de LMB-F-001 antes de asar; no añadas sal ni pimienta aparte.",
      "Acomoda en una sola capa. Dora por ambos lados y revisa desde los primeros minutos para no pasarte de cocción.",
      "Retira conforme estén firmes y opacos por completo; revisa los más grandes si hay piezas de varios tamaños.",
      "Sirve en un plato limpio. Repite por tandas si la canastilla queda llena.",
    ], "Camarón listo: carne firme, perlada y opaca en todo su espesor, sin centro translúcido. No te guíes solo por que la superficie se vea rosa.", seafoodSources),
};

export const quickRecipePreparations: Record<number, QuickRecipePreparation> = Object.fromEntries(
  Object.entries(templates).map(([id, prepare]) => [id, prepare()]),
);

export function personalizeRecipe(cook: QuickCook, plan: MeatPlan | undefined, list: ShoppingList | null | undefined, salted = false) {
  if (!plan && !salted) return quickRecipePreparations[cook.recipeId];
  return templates[cook.recipeId](plan ? { plan, list } : undefined, salted);
}

// Technical references support the indicated method, not the exact Lumbre batch or result.
export const quickRecipeTechniqueSources: Partial<Record<number, readonly { title: string; url: string; scope: string }[]>> = {
  106: [{ title: "Traeger · Costillar de res de la placa", url: "https://www.traeger.com/recipes/bbq-beef-ribs", scope: "Tamaño de una placa, cocción prolongada y comprobación con sonda en un asador de pellets. Su ajuste de 135 °C no equivale a la referencia Lumbre de 125 °C." }],
  107: [
    { title: "Weber · Brisket entero", url: "https://www.weber.com/GB/en/recipes/beef/beginner-brisket/weber-175674.html", scope: "Tamaño de un brisket entero de 4.5–5.5 kg; su programa térmico es distinto." },
    { title: "Weber · Preparación y recorte del brisket", url: "https://amer.weber.com/en-us/blogs/recipes/texas-style-smoked-brisket", scope: "Recorte de grasa dura, capa exterior, cocción indirecta y cambio de dirección de la fibra entre músculos." },
  ],
  108: [
    { title: "Weber · Tamaño de un costillar de cerdo", url: "https://amer.weber.com/en-us/blogs/grilling-inspiration/best-on-the-block-baby-back-ribs", scope: "Referencia para un costillar con hueso de 1.1–1.4 kg; sus tiempos y porciones no se trasladan a otra técnica." },
    { title: "FoodSafety.gov · Asar cerdo en horno", url: "https://www.foodsafety.gov/food-safety-charts/meat-poultry-charts", scope: "Referencia de 1 h 30 min a 2 h a 177 °C para costillares de 0.9–1.8 kg; verificar temperatura y ternura." },
  ],
  110: [{ title: "Big Green Egg · Espaldilla para deshebrar", url: "https://biggreenegg.com/blogs/archived-recipes/virginia-willis-pulled-pork", scope: "Cocción indirecta lenta y tamaño de la pieza; el tiempo Lumbre sigue siendo orientativo." }],
  114: [{ title: "FoodSafety.gov · Asar pavo entero", url: "https://www.foodsafety.gov/food-safety-charts/meat-poultry-charts", scope: "Tiempo orientativo para pavo descongelado y sin relleno. Verificar temperatura y no fijar el punto por el reloj." }],
};
