type Glyph = { outline: string; detail: string };

// Hand-drawn SVG symbols for the ingredient catalog. These are visual cues,
// not a key for identifying ingredients or a claim about particle size.
const glyphs = {
  saltCrystal: {
    outline: "M24 57l13-18 25-3 8 14-9 23-25 6-12-11z M70 62l11-14 22-2 12 15-6 16-22 4-14-7z M62 28l9-9 19 2 7 10-9 9-17 1z",
    detail: "M24 57l23 3 15-24M47 60l-11 19M47 60l14 13M70 62l15 1 18-17M85 63l2 18M85 63l24 14M62 28l16 4 12-11M78 32l10 8",
  },
  saltFlakes: {
    outline: "M24 65l15-14 27 3 5 8-12 8-22 4z M54 44l16-11 25 4 6 9-14 8-24-4z M76 68l15-9 24 7-2 8-20 5z M40 42l-10 2-5-6 10-6 11 3z",
    detail: "M29 64l17-3 13 4M37 74l4-7 17-4M63 42l14-2 10 7M77 45l10 9M84 69l13-3 9 4M98 70l-4 6",
  },
  peppercorn: {
    outline: "M25 57q-3-9 3-15t16-4q12 1 13 12t-6 17q-9 7-18 1-7-3-8-11z M61 45q-3-9 4-16 6-7 16-4t13 12q3 9-5 16-8 7-17 3-8-3-11-11z M66 71q2-10 11-12 10-3 18 5t2 18q-4 8-15 7-16-2-16-18z M103 58q-3-7 3-13t13 1q7 7 2 14t-13 4z",
    detail: "M33 44l2 5-3 5 4 5-1 5M44 42l-4 10 4 2 4 6-1 4M51 45l-1 6 3 4M66 37l7-2 3-6M68 46l6-4 8 3 5-5M78 47l-1 6M87 30l-2 5 5 5M74 66l1 8 6 4-1 5M88 65l-5 4 5 7 6-3M105 53l6-4 3 7 5-2",
  },
  garlic: {
    outline: "M28 69c0-10 9-14 16-23 4-5 7-10 9-17 9 7 16 20 16 29 0 15-8 24-21 24-11 0-20-5-20-13z M74 67c4-9 11-15 20-19 5-2 9-7 11-12 5 9 8 20 5 31-3 11-12 15-23 14-8-1-14-7-13-14z M63 88l4-4 5 3-4 4z M111 80l5-2 3 4-6 4z",
    detail: "M53 39c3 13 6 26-7 36M33 68c5 5 10 8 18 7M102 47c-1 14-8 23-16 27M24 82l5 1M100 87l5 2M78 41l4-2",
  },
  onion: {
    outline: "M28 66c1-13 12-19 20-28 5-5 7-10 7-17 3 8 8 12 13 16 10 8 18 19 16 31-2 11-12 17-26 17-18 0-31-7-30-19z M90 68c8-7 22-7 31 0-5 8-11 13-19 13-6-2-10-6-12-13z M86 88l5-3 4 2-3 4z",
    detail: "M55 30c0 16-19 24-20 36-1 9 11 14 22 14M59 31c0 15 18 26 18 37 0 9-8 11-17 12M57 39c6 15 10 22 9 32-2 6-5 6-9 8M58 45c-6 15-13 23-4 31M97 69q10-4 18 1l-4 4q-6 6-14-5z",
  },
  paprika: {
    outline: "M28 75c7-1 13-10 24-14 10-4 13-15 23-14 10 1 12 9 20 14 8 5 15 10 19 15-17 8-68 11-86-1z M55 33l12-2 5-9 5 6 13-4 8 3 1 6-4 5-9 2-7-2-13 2-8-2z",
    detail: "M42 73c13 0 20-9 31-11 15-2 14 5 29 9M53 74l4 1m7-5h2m8 1h2m5 2h2m-11-16h1m10 1h1m10 10h1M60 37l7-4 12 2 9-4M38 83l4 1m11 3h3m40-2l5-1m12-3 3-1",
  },
  pasilla: {
    outline: "M38 32c4-7 10-9 14-5 6 5 1 13 9 20 11 10 28 9 42 16 11 6 18 15 21 25-11-9-20-9-28-8-18 2-35-3-46-14-8-9-13-22-12-34z M39 35c-7 0-13-8-11-15 1-4 4-6 8-6-2 4-1 7 1 10l6 2",
    detail: "M43 39c4 14 11 23 24 29 16 8 32 2 48 13M48 37c-2 8 5 14 11 16 5 2 9 1 14 4M52 50c0 6 6 6 8 12M69 58c8 12 25 4 36 13M71 69c11 5 21 2 27 4M46 33l6 4-4 4",
  },
  chile: {
    outline: "M34 33c9-5 25-5 32 2 12 10 18 24 28 34 10 11 17 13 25 14-7 7-20 8-34 4-12-3-23-12-32-20-9-8-20-13-24-22-2-5 0-10 5-12z M39 31c0-9-4-12-14-15l-4 4c7 1 11 6 12 13",
    detail: "M35 41c8 4 18-2 29 7 6 5 10 14 17 20 10 10 19 16 32 16M47 51c16 6 14 14 27 19M76 74l9 6M47 36l-1 6",
  },
  rosemary: {
    outline: "M32 87c20-11 40-27 65-61M50 75c-11 0-18-5-24-12 12 1 21 3 28 8M55 71c-6-9-8-17-6-25 5 4 9 11 11 20M60 68c8-4 17-4 26-2-7 6-14 8-22 6M65 64c-6-10-7-18-3-28 4 6 6 14 7 23M70 60c10-4 21-6 31-2-7 5-16 7-26 6M76 53c-3-10-2-18 2-25 3 7 4 14 2 20M83 48c7-6 15-9 25-7-6 6-13 9-21 10M88 43c-1-9 2-15 8-23 1 5 1 12-2 17M95 31c6-7 12-10 21-12-2 6-9 11-15 13",
    detail: "M38 82c21-12 38-24 54-45M32 66l16 6M69 69h9M94 45l8-2",
  },
  leaf: {
    outline: "M28 84c12-8 21-17 31-28M54 64c-4-17 7-36 38-38 11-1 18-5 24-11-4 31-18 51-40 54-8 1-15 0-22-5z M45 71c-14-1-22-10-24-27 14 3 24 9 24 27z",
    detail: "M58 62C78 53 96 40 109 25M71 55l4-16M83 48l13 1M93 39l4-10M28 51l13 14M57 72l7-5",
  },
  coriander: {
    outline: "M30 62c-2-10 6-19 17-20 10-1 17 5 19 15 1 9-5 20-14 23-12 4-20-4-22-18z M68 40c4-9 14-14 23-10 9 5 12 15 8 24-4 10-14 12-23 8-10-4-11-15-8-22z M82 76c3-8 11-12 19-10 10 2 14 12 10 19-4 9-10 11-18 8-9-2-14-11-11-17z",
    detail: "M43 45c-7 8-9 24 2 34M49 43c-5 8-6 25 2 37M54 45c0 12 4 20 1 31M74 35c-2 8 5 20 14 26M81 31c-1 11 10 18 14 24M91 32c-2 6 1 12 7 17M89 70c-3 7 1 17 7 21M98 68c-5 7 1 17 5 22",
  },
  seed: {
    outline: "M29 72c0-8 10-15 16-18l10 1c-1 10-10 21-23 23z M68 44c-1-11 7-19 16-24 3 13-1 26-12 30z M76 74c9-10 22-13 33-7-6 11-18 18-30 14z M97 52c2-7 10-13 16-11 0 7-8 14-15 14z",
    detail: "M33 74l17-17M37 74l12-9M72 45l9-20M80 78l23-10M89 77l12-6M100 52l11-9",
  },
  citrusPeel: {
    outline: "M26 65c7 8 18 12 28 8 17-7 18-33 31-43 7-5 16-6 23 0 7 6 6 15 1 21-4 4-9 6-14 5 8-4 12-11 8-15-4-4-9-2-12 2-7 8-8 20-16 31-12 17-34 21-49 9-5-4-7-13 0-18z M31 55c4-7 16-12 24-11 6 1 10 4 10 8-9-3-18 3-22 10z",
    detail: "M25 69c8 10 22 15 33 9 12-6 16-21 22-35M39 83l4 1m8 1h3m21-12 3-6m2-5 3-6m4-9 2-3M33 56c7-6 21-9 29-6M50 57l3-2",
  },
  citrus: {
    outline: "M29 71c-1-7 36-23 82-43 12 26-2 48-27 58-20 9-43 5-55-15z M38 73c16 15 58 13 73-30",
    detail: "M39 69l33 2 31-37M75 71l-12 12M76 72l11 5M73 68l4-18M82 67l22-7M50 66l15 4M65 86l4 1m19-4 5-3m7-7 3-2",
  },
  cinnamon: {
    outline: "M27 63l57-31c6-3 14-1 17 4s0 12-6 16L44 83c-9 5-21-1-21-9 0-5 1-8 4-11z M52 67l54-30c6-3 14-1 16 5 2 6-1 11-7 14L63 89c-8 4-17-1-18-8-1-6 2-11 7-14z",
    detail: "M29 65c7-5 16-1 18 4 3 5-3 10-9 10-7 0-11-8-6-12 4-3 9 0 8 3-1 2-5 4-7 2M52 69c5-5 15-4 19 2 3 5-1 13-8 14-8 1-13-7-8-12 5-4 11 0 9 4l-5 2M47 57l36-21M71 63l31-19M77 72l30-17M55 55l11-6",
  },
  spice: {
    outline: "M66 44l6-18 10-10 1 18-4 12 18-6 18 4-11 11-16 5 16 8 9 15-18-2-15-9 2 17-8 12-7-15-1-15-16 10-19-2 10-14 17-7-16-7-8-14 18 2z",
    detail: "M73 57l5-24M76 58l22-13M78 62l22 11M73 64l3 22M69 63L50 75M67 59L48 45M66 57q6-9 14 4-6 9-14 2z",
  },
  shiitake: {
    outline: "M22 53c4-18 24-29 46-28 24 2 37 14 42 29-4 10-22 16-43 16-21 0-41-7-45-17z M60 69c0 6-5 11-7 15-3 5 4 8 13 7 10 0 15-4 12-9-3-4-5-8-6-13M27 52c18-10 59-9 79 2-18 14-66 16-79-2z",
    detail: "M32 55l17 3 12 6M42 51l13 5 9 8M56 49l11 13M73 49l-2 14M90 51L76 64M99 54L81 64M40 39l9-4 4 2M60 35l12 1 5 3M86 42l7 4M59 85l5-5 2-6M72 88l2-4",
  },
  umamiFlakes: {
    outline: "M25 67l13-13 24-2 5 6-5 11-25 7z M54 49l10-15 23-2 9 7-6 8-23 8z M73 70l12-12 17 2 13 10-5 9-20 4z M53 84l9-8 13 6-3 7-15 2z",
    detail: "M33 64l17-5 10 1M40 71l12-4M62 46l17-9 7 5M78 71l13-7 14 6M87 76l13-1M59 85l9 2",
  },
  sugar: {
    outline: "M24 72l7-10 9 2 5 7-7 8-11-1z M42 54l7-10 12 1 4 10-7 8-15-2z M56 74l7-11 12-1 5 9-4 11-13 1z M72 51l5-12 13-3 9 8-1 11-17 5z M87 72l8-10 12 3 7 10-11 9-13-1z",
    detail: "M33 68l4 4 3-3M48 51l7-3 2 7M64 74l6-5 5 4M77 48l9-5 8 3M92 73l7-4 5 5M35 84h2m19 5h2m25 0h2m7-5h2m18-20h2m-74-8h2m25-18h2",
  },
  toasted: {
    outline: "M30 65c-2-9 5-18 14-22 10-4 20-1 24 7 4 9-3 20-13 25-10 4-21 0-25-10z M67 37c5-7 14-10 23-8 8 2 13 8 10 14-3 8-12 14-21 14-10-1-17-11-12-20z M71 74c4-9 13-15 25-14 11 0 19 7 17 14-1 9-11 16-22 16-10 0-24-7-20-16z",
    detail: "M36 68c7 0 13-3 15-8 2-6 6-10 12-11M72 49c8-2 9-6 13-11 4-4 7-5 12-4M76 80c6 2 14 2 19-2 5-6 4-9 14-13",
  },
} satisfies Record<string, Glyph>;

type SymbolName = keyof typeof glyphs;

const symbolsById: Readonly<Record<string, SymbolName>> = {
  flor_sal: "saltFlakes", sal_mar_gruesa: "saltCrystal", pimienta_negra: "peppercorn",
  ajo_granulado: "garlic", cebolla_granulada: "onion", paprika_dulce: "paprika", paprika_ahumada: "paprika",
  chile_pasilla: "pasilla", romero: "rosemary", semilla_cilantro: "coriander",
  cascara_limon: "citrusPeel", cascara_mandarina: "citrusPeel", cascara_naranja: "citrusPeel",
  canela_cassia: "cinnamon", shiitake_seco: "shiitake",
};

const symbolsByFamily: Readonly<Record<string, SymbolName>> = {
  Sal: "saltCrystal", Pimienta: "peppercorn", Allium: "onion", Endulzante: "sugar", Chile: "chile",
  Hierba: "leaf", Semilla_aromatica: "seed", Citrico: "citrus", Especia_calida: "spice", Umami: "umamiFlakes", Tostado: "toasted",
};

export default function IngredientPlate({ id, family }: { id: string; family: string }) {
  const symbol = symbolsById[id] ?? symbolsByFamily[family] ?? "seed";
  const glyph = glyphs[symbol];
  return <svg aria-hidden="true" focusable="false" className="ingredient-plate" data-symbol={symbol} viewBox="0 0 144 108" fill="none">
    <path d="M16 21h12m-6-6v12M117 89h12m-6-6v12" stroke="#b8b8b8" strokeWidth=".7" />
    <g stroke="#161616" strokeLinecap="round" strokeLinejoin="round">
      <path d={glyph.outline} strokeWidth="1.55" />
      <path d={glyph.detail} strokeWidth=".95" />
    </g>
  </svg>;
}
