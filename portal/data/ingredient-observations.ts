export type IngredientObservation = {
  overview: string;
  detail: string;
  /** Optional callout position for an individually checked drawing, in a 300 × 200 viewBox. */
  anchor?: readonly [number, number];
};

// These labels describe the two drawn views, not a key for identifying an ingredient.
// Positions are only included for the three inspected callouts from the four-card pilot.
export const ingredientObservations: Readonly<Record<string, IngredientObservation>> = {
  // Sal
  sal_mar_gruesa: { overview: "Muestra de cristales gruesos", detail: "Facetas de los cristales" },
  sal_colima: { overview: "Muestra de granos de sal", detail: "Granos ampliados de la muestra" },
  sal_kosher: { overview: "Muestra de cristales de sal", detail: "Perfil aplanado de un cristal" },
  flor_sal: { overview: "Muestra de escamas de sal", detail: "Borde delgado de una escama" },

  // Pimienta
  pimienta_negra: { overview: "Granos secos enteros", detail: "Piel arrugada de un grano" },
  pimienta_blanca: { overview: "Granos sin piel exterior", detail: "Superficie de un grano pelado" },
  pimienta_verde: { overview: "Racimo y granos secos de referencia", detail: "Unión del grano con el tallo" },
  pimienta_rosa: { overview: "Bayas enteras", detail: "Cubierta fina separada de la baya" },
  pimienta_larga: { overview: "Espiga seca alargada", detail: "Frutos pequeños agrupados" },
  granos_paraiso: { overview: "Muestra de semillas enteras", detail: "Contorno irregular de las semillas" },

  // Ajo y cebolla
  ajo_granulado: { overview: "Diente de referencia", detail: "Gránulos secos de forma irregular" },
  ajo_negro: { overview: "Dientes de ajo negro", detail: "Corte de un diente" },
  cebolla_granulada: { overview: "Corte de cebolla de referencia", detail: "Gránulos de cebolla seca" },
  cebolla_tostada: { overview: "Hojuelas de cebolla tostada", detail: "Borde curvado de una hojuela" },

  // Endulzantes
  azucar_morena: { overview: "Cristales y pequeños terrones", detail: "Granos de azúcar adheridos" },

  // Chiles
  chile_ancho: { overview: "Perfil ancho y triangular", detail: "Pliegue irregular de la piel", anchor: [122, 77] },
  chile_arbol: { overview: "Fruto seco delgado y puntiagudo", detail: "Punta estrecha y piel seca" },
  chile_guajillo: { overview: "Fruto seco cónico y alargado", detail: "Pliegues leves de la piel" },
  chile_morita: { overview: "Frutos secos cortos y redondeados", detail: "Pliegues de la piel seca" },
  chile_pasilla: { overview: "Perfil largo y estrecho", detail: "Surcos longitudinales de la piel", anchor: [95, 100] },
  chipotle_seco: { overview: "Jalapeño seco ahumado", detail: "Arrugas de la piel seca" },
  paprika_dulce: { overview: "Pimiento de referencia y polvo", detail: "Detalle de la molienda" },
  paprika_ahumada: { overview: "Pimiento seco de referencia y polvo", detail: "Partículas ampliadas de la molienda" },

  // Hierbas
  albahaca_seca: { overview: "Hojas secas de albahaca", detail: "Borde y nervaduras de la hoja" },
  eneldo_seco: { overview: "Rama con hojas divididas", detail: "Segmentos finos de la hoja" },
  laurel: { overview: "Hojas alargadas de laurel", detail: "Nervadura central y borde" },
  mejorana: { overview: "Rama con hojas redondeadas", detail: "Contorno de una hoja" },
  oregano_mexicano: { overview: "Rama con hojas ovaladas", detail: "Borde dentado y nervaduras" },
  perejil_seco: { overview: "Rama con hojas divididas", detail: "Lóbulos y borde de una hoja" },
  romero: { overview: "Rama con hojas lineales", detail: "Inserción de hojas en el tallo", anchor: [90, 108] },
  salvia_seca: { overview: "Hojas alargadas de salvia", detail: "Red de nervaduras de la hoja" },
  tomillo: { overview: "Rama con hojas pequeñas", detail: "Hojas opuestas en el tallo" },

  // Aromáticos
  achiote: { overview: "Cápsula de achiote abierta", detail: "Semillas de contorno angular" },
  ajonjoli_blanco: { overview: "Grupo de semillas blancas", detail: "Perfil ovalado y aplanado" },
  ajonjoli_negro: { overview: "Grupo de semillas negras", detail: "Perfil ovalado y aplanado" },
  comino: { overview: "Frutos secos estrechos", detail: "Estrías a lo largo de un fruto" },
  hinojo: { overview: "Frutos secos ligeramente curvos", detail: "Relieve longitudinal de un fruto" },
  mostaza_polvo: { overview: "Polvo con semillas de referencia", detail: "Textura de la molienda fina" },
  semilla_apio: { overview: "Frutos secos y rama de referencia", detail: "Contorno ovalado con estrías" },
  semilla_cilantro: { overview: "Frutos secos redondeados", detail: "Estrías en la superficie" },
  semilla_mostaza: { overview: "Semillas enteras agrupadas", detail: "Contorno redondeado de las semillas" },

  // Cítricos
  cascara_limon: { overview: "Cáscara seca de limón", detail: "Superficie y borde de un fragmento" },
  cascara_mandarina: { overview: "Cáscara seca de mandarina", detail: "Superficie y borde de un fragmento" },
  cascara_naranja: { overview: "Cáscara seca de naranja", detail: "Superficie y borde de un fragmento" },
  limon_negro: { overview: "Fruto entero deshidratado", detail: "Gajos secos en el corte transversal" },
  sumac: { overview: "Racimo de frutos de sumac", detail: "Textura de la molienda gruesa" },

  // Canela, clavo y otras especias
  canela_cassia: { overview: "Corteza enrollada", detail: "Grosor de la corteza en el extremo" },
  anis_estrella: { overview: "Fruto seco en forma de estrella", detail: "Una cápsula con su semilla" },
  cardamomo: { overview: "Vainas secas estriadas", detail: "Semillas de la vaina abierta" },
  clavo_olor: { overview: "Botones florales secos", detail: "Cabeza y cáliz de un botón" },
  curcuma: { overview: "Rizoma de referencia", detail: "Polvo fino de cúrcuma" },
  jengibre_molido: { overview: "Rizoma de referencia", detail: "Polvo fino de jengibre" },
  macis: { overview: "Arilo seco de la nuez moscada", detail: "Ramificaciones del arilo" },
  nuez_moscada: { overview: "Semillas secas enteras", detail: "Vetas en el corte de la semilla" },
  pimienta_gorda: { overview: "Bayas secas enteras", detail: "Interior de una baya partida" },

  // Umami
  shiitake_seco: { overview: "Sombrero seco de shiitake", detail: "Láminas bajo el sombrero" },
  porcini_seco: { overview: "Porcini seco en corte", detail: "Poros bajo el sombrero" },
  levadura_nutricional: { overview: "Muestra de levadura en hojuelas", detail: "Bordes irregulares de las hojuelas" },

  // Tostados
  cafe_molido: { overview: "Café molido y granos tostados", detail: "Partículas de café molido" },
  cacao_puro: { overview: "Cacao en polvo y semilla de referencia", detail: "Partículas finas del polvo" },
};
