import { QUICK_COOKS, type QuickCook } from "../data/quick-cooks.ts";
import { productionProducts } from "../data/production-products.ts";

type RecipeGroup = QuickCook["group"] | "todas";
export type RecipeVariant = "horno";

// Search vocabulary, not alternate recipe titles. Don't claim an untested
// preparation (like pollo a la naranja) is equivalent to the one in the catalog.
const ribNames = "costilla costillas costillita costillitas costillares ribs ahumado ahumada ahumados ahumadas";
const aliases: Readonly<Record<string, string>> = {
  "res-sin-hueso": "carne asada mexicana arrachera bisteces bistek",
  ribeye: "rib eye ojo de bife",
  "res-molida": "hamburguesa burger burgers carne molida de res",
  "costilla-res": `${ribNames} beef short`,
  brisket: "pecho de res en ahumador brisket entero pecho de res ahumado",
  "costilla-cerdo": `${ribNames} puerco baby back bbq horno`,
  "cerdo-sin-hueso": "lomo de cerdo puerco bistec bisteces de cerdo",
  "espaldilla-cerdo": "cerdo deshebrado puerco deshebrado cerdo desmenuzado espaldilla de cerdo paleta de cerdo",
  "pollo-entero": "pollo asado pollo a la parrilla",
  "pollo-hueso": "pierna piernas muslo muslos de pollo al carbón pollo con hueso",
  "pollo-sin-hueso": "pechugas de pollo filetes de pechuga",
  "pavo-entero": "pavo navideño pavo de navidad",
  "filete-pescado": "pescado asado filetes de pescado pescado a la parrilla",
  "camaron-limpio": "camarón asado camarones asados camarón a la parrilla brocheta brochetas",
};

const glueWords = new Set(["a", "al", "con", "de", "del", "el", "en", "la", "las", "los", "o", "para", "un", "una", "y"]);
const genericWord = /^(?:asad[oa]s?|asador(?:es)?|ahum(?:ar|ad[oa]s?|ador(?:es)?)|parrillas?|fuego|carne|receta|como|hacer|enter[oa]s?|directo|indirecto|carbon|bbq|hueso|sin|humo|horno|hornear)$/;
const relatedWords: Readonly<Record<string, string>> = { "filete-pescado": "huachinango tilapia mojarra" };

type QueryRule = readonly [pattern: RegExp, accepts: (cook: QuickCook) => boolean];
const only = (pattern: RegExp, ...cookIds: string[]): QueryRule =>
  [pattern, cook => cookIds.includes(cook.id)];

const smokedMethod = /\b(?:ahumar|ahumad[oa]s?|ahumador(?:es)?|smoked)\b/;
const ovenMethod = /\b(?:horno|hornear|hornead[oa]s?)\b/;
const smokeFreeMethod = /\bsin humo\b/;
const excludedOven = /\b(?:sin (?:usar )?(?:el )?horno|no (?:usar (?:el )?horno|hornear)|sin hornear|no hornead[oa]s?)\b/;

// Only explicit requirements belong here. Flavors or serving styles we don't
// cover can still get a related recipe, but not with a different main ingredient,
// cut, or requested cooking method. Unknown wording never triggers a random list.
const proteins: readonly QueryRule[] = [
  [/\b(?:res|bovin[oa]|ternera|beef)\b/, cook => cook.group === "Res"],
  [/\b(?:cerdo|puerco|chancho|cochino|porcino|pork)\b/, cook => cook.group === "Cerdo"],
  only(/\b(?:pollos?|chicken)\b/, "pollo-entero", "pollo-hueso", "pollo-sin-hueso"),
  only(/\b(?:pavos?|turkey)\b/, "pavo-entero"),
  only(/\b(?:pescados?|huachinangos?|tilapias?|mojarras?|salmon(?:es)?|atun(?:es)?|robalo|trucha|bacalao)\b/, "filete-pescado"),
  only(/\b(?:camaron(?:es)?|gambas?|langostinos?|mariscos?|shrimp)\b/, "camaron-limpio"),
];
const requirements: readonly QueryRule[] = [
  ...proteins,
  only(/\b(?:hamburguesas?|burgers?|carne molida)\b/, "res-molida"),
  only(/\b(?:rib\s?eye|ojo de bife)\b/, "ribeye"),
  only(/\barrachera\b/, "res-sin-hueso"),
  only(/\b(?:costillar(?:es)?|costill(?:it)?as?|ribs)\b/, "costilla-res", "costilla-cerdo"),
  only(/\bbaby back\b/, "costilla-cerdo"),
  only(/\bshort ribs\b/, "costilla-res"),
  only(/\b(?:brisket|pecho de res)\b/, "brisket"),
  only(/\b(?:pulled pork|espaldillas?|paleta de cerdo|(?:cerdo|puerco) des(?:hebrad[oa]|menuzad[oa]))\b/, "espaldilla-cerdo"),
  only(/\bbiste[ck](?:es)?\b/, "cerdo-sin-hueso", "res-sin-hueso"),
  only(/\blomo\b/, "cerdo-sin-hueso"),
  only(/\bpechugas?\b/, "pollo-sin-hueso"),
  only(/\b(?:muslos?|piernas?)\b/, "pollo-hueso"),
  only(/\b(?:pollo en piezas|piezas de pollo)\b/, "pollo-hueso", "pollo-sin-hueso"),
  only(/\bfiletes?\b/, "filete-pescado", "pollo-sin-hueso", "cerdo-sin-hueso"),
  only(/\bbrochetas?\b/, "camaron-limpio"), // Recipe 116 explicitly offers brochetas.
  [/\benter[oa]s?\b/, cook => Boolean(cook.wholePiece)],
  [/\bsin huesos?\b/, cook => !cook.boneIn],
  [/\bcon huesos?\b/, cook => Boolean(cook.boneIn)],
  [smokedMethod, cook => cook.fire.goal === "ahumar"],
  [ovenMethod, cook => cook.fire.goal === "hornear" || cook.id === "costilla-cerdo"],
  [smokeFreeMethod, cook => cook.fire.goal !== "ahumar" || cook.id === "costilla-cerdo"],
  [/\bindirecto\b/, cook => cook.fire.method !== "directo"],
  [/\bdirecto\b/, cook => cook.fire.method !== "indirecto"],
];

// The current catalogue has no verified matches for these explicit cuts,
// ingredients or methods. Don't infer a safe substitution or allergen claim.
const notCovered = /\b(?:vegan[oa]s?|vegetarian[oa]s?|vegetal|plant based|sin carne|lentejas?|garbanzos?|legumbres?|soya|tofu|seitan|tempeh|alitas?|alas?|chuletas?|higado|cordero|borrego|cabrito|chivo|venado|conejo|pato|codorniz|pulpo|calamar(?:es)?|langosta|jabali(?:es)?|mariposa|spatchcock|sin (?:gluten|lactosa|ajo|cebolla|sal|azucar)|alergia|alergic[oa]|plancha|frit[oa]s?|freir|freidora|vapor|sous vide|ceviche|guisad[oa]s?)\b/;
const omission = /\b(?:sin|ni|libres? de|excepto|evitando|evitar|no (?:como|uso|usar|usen?|consumo|quiero|puedo comer|llev[ae]n?|tienen?|tengan?|incluy[ae]n?|contengan?|contienen?)) (?:(?:usar|utilizar|anadir|agregar|incluir|poner|ponerle|llevar) )?(?:nada de )?(?:(?:el|la|los|las) )?/g;

// "De ..." names the base, not just a serving idea. A related recipe must
// not silently replace an unfamiliar base (e.g. a portobello patty) with beef.
const unsupportedBurger = /\b(?:hamburguesas?|burgers?) de (?!(?:res|carne(?: molida)?(?: de res)?|ternera|bovino|beef)\b)/;
const unsupportedRibs = /\b(?:costillar(?:es)?|costill(?:it)?as?|ribs) de (?!(?:res|cerdo|puerco|chancho|cochino|ternera|beef|pork)\b)/;
const otherPatty = /\b(?:hamburguesas?|burgers?) (?:hechas? con )?(?:frijol(?:es)?|portobell?os?|quin[ou]a)\b/;

function tokens(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function searchIntention(normalized: string) {
  const forbidden: QueryRule[] = [];
  // A rack from the loin is not a request for loin steaks.
  const request = normalized.replace(/\b(costill(?:ar(?:es)?|(?:it)?as?)) de lomo\b/g, "$1 de cerdo")
    .replace(omission, "sin ");
  // Also check the second ingredient in "sin lechuga y pan". Do not turn
  // positive method words after "y" into exclusions of that method.
  const exclusions = Array.from(request.matchAll(/\bsin [a-z]+ y (?!sin )([a-z]+)\b/g), match => match[1]);
  const original = request
    .replace(/\bsin (?:carne de )?([a-z]+)\b/g, (phrase, word: string) => {
      const protein = proteins.find(([pattern]) => pattern.test(word));
      if (protein) {
        forbidden.push(protein);
        return ""; // An excluded protein is not also a requirement.
      }
      exclusions.push(word);
      return phrase;
    })
    .replace(/\b(?:no|sin) (?:ahumar|ahumad[oa]s?)\b/g, "sin humo");
  const noOven = excludedOven.test(original);
  const intention = original.replace(excludedOven, "");
  const oven = ovenMethod.test(intention);
  const smokeFree = smokeFreeMethod.test(intention);
  const smoked = smokedMethod.test(intention);
  return {
    intention,
    forbidden,
    exclusions,
    noOven,
    wantsRibsOven: (oven || smokeFree) && !noOven && !smoked,
    conflict: ((oven || smokeFree) && smoked) || (oven && noOven),
  };
}

/** Choose the alternate method for a compatible match or suggestion. */
export function recipeVariantForSearch(query: string, cook: QuickCook): RecipeVariant | undefined {
  return cook.id === "costilla-cerdo" && searchIntention(tokens(query).join(" ")).wantsRibsOven ? "horno" : undefined;
}

// Use the same declarations as the product sheet. These terms only veto
// conflicts; a missing term does not establish dietary or allergen suitability.
const blendTerms = new Map(productionProducts.map(({ details }) => [
  details.productCode,
  new Set(details.components.flatMap(({ nombre }) => tokens(nombre)
    .filter(word => !glueWords.has(word))
    .flatMap(word => [word, word + (/[aeiou]$/.test(word) ? "s" : "es")]))),
]));

const index = QUICK_COOKS.map(cook => {
  const names = `${cook.label} ${aliases[cook.id] ?? ""}`;
  // The same batch flags drive the recipe and the shopping list. Never use the
  // description here: it can mention optional toppings or side dishes.
  const requiredIngredients = new Set(blendTerms.get(cook.productCode));
  if (cook.recipeBatch.burgerBun) {
    for (const word of ["pan", "panes", "bollo", "bollos", "bun", "buns"]) requiredIngredients.add(word);
  }
  if (cook.recipeBatch.oilGrams) {
    requiredIngredients.add("aceite");
    requiredIngredients.add("aceites");
  }
  return {
    cook,
    requiredIngredients,
    relatedNames: new Set(tokens(`${names} ${relatedWords[cook.id] ?? ""}`)),
    words: [...new Set(tokens(`${names} ${cook.description}`))],
  };
});

// Don't infer that an unknown exclusion is safe merely because we didn't
// recognize it in a product name. Keep verified optional ingredients and
// the method/bone filters, which are handled separately above.
const knownExclusions = new Set([
  ...index.flatMap(entry => [...entry.requiredIngredients]),
  "agua", "jitomate", "tomate", "lechuga", "hueso", "huesos", "humo", "horno", "hornear",
  "ahumar", "ahumado", "ahumada", "ahumados", "ahumadas",
]);

function oneEditAway(left: string, right: string) {
  if (Math.min(left.length, right.length) < 5 || Math.abs(left.length - right.length) > 1) return false;
  if (left.length > right.length) [left, right] = [right, left];
  let same = 0;
  while (same < left.length && left[same] === right[same]) same++;
  if (left.length < right.length) return left.slice(same) === right.slice(same + 1);
  if (same === left.length) return false;
  return left.slice(same + 1) === right.slice(same + 1) || (
    left[same] === right[same + 1] && left[same + 1] === right[same] && left.slice(same + 2) === right.slice(same + 2)
  );
}

export function searchRecipes(query: string, group: RecipeGroup) {
  const queryWords = tokens(query);
  const normalized = queryWords.join(" ");
  const phrase = normalized.replace(/^(?:como )?(?:hacer|hago|preparo|preparar|asar|cocinar) /, "");
  const terms = [...new Set(tokens(phrase).filter(word => !glueWords.has(word)))];
  const withinGroup = (cook: QuickCook) => group === "todas" || cook.group === group;
  const noResults = { matches: [] as QuickCook[], suggestions: [] as QuickCook[], outsideGroup: false };
  const { intention, forbidden, exclusions, noOven, wantsRibsOven, conflict } = searchIntention(normalized);
  if (conflict || notCovered.test(intention) || unsupportedBurger.test(intention) || unsupportedRibs.test(intention)
    || otherPatty.test(intention) || exclusions.some(word => !knownExclusions.has(word))) return noResults;
  const required = requirements.filter(([pattern]) => pattern.test(intention));
  const compatible = index.filter(({ cook, requiredIngredients }) =>
    !exclusions.some(word => requiredIngredients.has(word)) &&
    required.every(([, accepts]) => accepts(cook)) && !forbidden.some(([, accepts]) => accepts(cook)) &&
    !(noOven && (cook.fire.goal === "hornear" || (cook.id === "costilla-cerdo" && smokeFreeMethod.test(intention)))));
  // Method words are a requirement, not a name, once the verified rib variant applies.
  const ribTerms = [...new Set(tokens(intention.replace(ovenMethod, "").replace(smokeFreeMethod, ""))
    .filter(word => !glueWords.has(word)))];
  const exact = compatible.filter(({ cook, words }) => {
    const names = wantsRibsOven && cook.id === "costilla-cerdo" && ribTerms.length ? ribTerms : terms;
    return names.every((term, i) => words.some(word =>
      word === term || (i === names.length - 1 && term.length >= 3 && word.startsWith(term)),
    ));
  }).map(({ cook }) => cook);
  const matches = exact.filter(withinGroup);
  if (matches.length) return { matches, suggestions: [], outsideGroup: false };

  // If a filter hides a real match, offer it explicitly without silently changing the filter.
  if (exact.length) return { matches, suggestions: exact.slice(0, 3), outsideGroup: true };

  // Apply compatibility first and category second for suggestions as well.
  // Never relax an exclusion or method to escape an empty category.
  const related = compatible.map(({ cook, relatedNames }) => ({
    cook,
    score: terms.reduce((sum, term) => {
      if (genericWord.test(term)) return sum;
      if (relatedNames.has(term)) return sum + 2;
      return sum + ([...relatedNames].some(name => oneEditAway(term, name)) ? 1 : 0);
    }, 0),
  })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
  const inGroup = related.filter(({ cook }) => withinGroup(cook));
  const suggestions = (inGroup.length ? inGroup : related).slice(0, 3).map(({ cook }) => cook);
  return { matches, suggestions, outsideGroup: suggestions.length > 0 && !inGroup.length };
}
