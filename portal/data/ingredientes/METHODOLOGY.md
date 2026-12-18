# Lumbre ingredient knowledge base methodology

Sensory model documentation review: 2026-12-17. This clarifies current portal
behavior without changing the ingredient research or claiming physical trials.
Installation and execution are in the [root README](../../../README.md).

## Scope

These records support culinary experiments for grilling and live-fire cooking.
They are not nutritional, medical, or food-safety advice. Scientific sources
are used to identify origin, characteristic compounds, and heat or storage
behavior. Culinary ranges and compatibility scores are editorial starting
points that still require controlled kitchen validation.

## Scales

- `perfil_sensorial`: editorial intensity from `0` (not perceptible) to `5`
  (dominant).
- `compatibilidad`: editorial suitability from `0` (poor fit) to `5`
  (excellent fit).
- `aporte`: expected contribution from `0` (none) to `5` (strong).
- `dosificacion`: grams of dry ingredient per kilogram of food unless the
  record explicitly says it is a finishing application.

Scores are comparative within this catalog; they are not laboratory
measurements.

## Sensory model

Both charts separate the five tastes from pungency and aromas. The two views
answer different questions:

- **Por ingrediente:** does any ingredient stand out on this axis? The three
  qualitative levels describe contributions without inferring proportions.
  This is also the view for commercial formulas without published weights.
- **Por peso:** how intense might this trait be in the dry blend? The model
  combines each ingredient's mass fraction with its potency on that axis.
  A saturating curve maps the combined signal to a fixed 0–5 scale: once a
  trait is strong, more of the same ingredient has less effect. Saltiness and
  sweetness slightly attenuate estimated bitterness. These are editorial
  heuristics, not measured response curves or tasting results.

The strongest trait is not rescaled to 5. Several axes can reach 5, or none
may do so. All share one batch, so individually estimated maxima need not
be attainable together. Goals express preferences, not observations. Switching
views changes neither the grams nor the goals. An explicit zero asks the
designer to minimize a trait; it does not exclude ingredients that contribute
to it. Use an ingredient restriction for that.

New designs redistribute a fixed 100 g across 2–12 ingredients. Saved weights
and goals remain the inputs when a blend is reopened; changing the model can
change its estimated profile without reformulating it. Ingredient exclusions
and food-application limits do not use the 0–5 estimate. In particular,
`dosificacion` refers to grams per kilogram of food, not the proportion of
the ingredient in a jar. These estimates do not predict the cooked result.

## Validation status

- `documentado_sin_validar`: literature research is complete, but Lumbre has
  not executed the proposed experiment.
- Every entry in `experimentos` is marked `propuesto`. It describes a test to
  run; it never represents observed evidence.
- `granularidades_probadas` uses `propuesta:` prefixes until a physical trial
  has been completed.

## Experimental baseline

Unless a record specifies otherwise, compare three dosages against an
unseasoned control using equal-size samples, the same fuel, grate position,
surface temperature, internal endpoint, resting time, and evaluator rubric.
Record aroma, bitterness, perceived salt, color, adhesion, and crust/bark.

## Formula-role evidence

Experiment protocols are evaluated against published seasoning structures,
not merely against catalog family names. Ingredient IDs are mapped to culinary
roles such as salinity, pepper, allium, toasted, smoke, sweetener, herb, umami,
and citrus. A formula is `referenced` only when all required roles and the
intended cooking objective match a published structure. A `close` result is
missing one required role; every other result remains `experimental`.

Published commercial ingredient lists demonstrate that a structure is used in
practice; they do not prove Lumbre's selected proportions, thermal behavior, or
sensory result. Those claims still require the controlled kitchen trial above.
Sweet spices such as cinnamon and cardamom are not counted as sweeteners.

These public role/structure references are not commercial-product recommendations.
Production LMB-F matching uses only declared ingredient IDs: intersection divided
by union (Jaccard), recommended at >=80%. It does not compare quantities, establish
equivalent flavor or reveal manufacturing weights. Runtime sources are
[flavor-formulas.ts](../flavor-formulas.ts) and
[ingredient-lab.tsx](../../static/ingredient-lab.tsx).

## Family taxonomy

`familia` answers what an ingredient is in culinary terms; it does not describe
every flavor contribution or processing method. The normalized families are:

- `Sal`, `Allium`, `Pimienta`, and `Chile`;
- `Hierba`, `Semilla_aromatica`, and `Especia_calida`;
- `Citrico`, `Umami`, `Tostado`, and `Endulzante`.

Flavor roles are resolved separately by `data/flavor-formulas.ts`. For
example, smoked paprika belongs to `Chile` but also supplies the `smoke` role;
black garlic belongs to `Allium` but also supplies `umami`; toasted onion is an
`Allium` that supplies `toasted` and `umami`. This prevents preparation methods
or provisional research status from becoming misleading catalog families.

The former `Base`, `Especia`, `Especia_dulce`, `Herbal`, `Terroso`, `Picante`,
`Ahumado`, and `Investigacion` labels are retired.

## Storage convention

Shelf-life values describe expected quality retention for a dry ingredient in
an airtight food-safe container, not a microbiological expiration date. Heat,
light, moisture, oxygen, grinding, and the supplier's original best-before
date can shorten quality life.

## Sourcing convention

Supplier entries identify practical sourcing channels in Mexico. They are
candidates to verify for lot, origin, processing, allergens, and freshness;
they are not endorsements.

## Engineering checks versus culinary validation

UI-016 inspects all 60 ingredients; UI-068 checks the radar for a blend of
peppers; UI-069 checks the commercial matching threshold; UI-099 checks batch
weights and persistence. These contracts establish software behavior, not
sensory accuracy, ingredient safety or approval of an experimental blend. See the
[numbered test catalog](../../../test-framework/projects/lumbre/README.md).
