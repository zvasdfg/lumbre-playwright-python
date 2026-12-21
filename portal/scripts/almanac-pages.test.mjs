import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { createHash } from "node:crypto";
import { findPlates, recipeTechnique } from "../static/almanac-search.ts";
import { almanacReadingText } from "../static/almanac-reading-text.ts";
import { almanacNotes } from "../static/almanac-notes.ts";

const pages = JSON.parse(readFileSync(new URL("../data/almanac-pages.json", import.meta.url)));
const release = JSON.parse(readFileSync(new URL("../data/almanac-release.json", import.meta.url)));

test("all published plates have structured reading equivalents, not just safety notes", () => {
  assert.deepEqual(Object.keys(almanacReadingText).sort(), pages.map(page => page.document));
  for (const { document } of pages) {
    const parts = almanacReadingText[document];
    assert.ok(parts.length >= 3, document);
    assert.equal(new Set(parts.map(([title]) => title)).size, parts.length, document);
    for (const pair of parts) {
      assert.equal(pair.length, 2);
      assert.ok(pair.every(value => typeof value === "string" && value.trim()), document);
    }
  }
  for (const document of ["031", "032", "033", "034", "035", "036"]) {
    assert.match(almanacReadingText[document].flat().join(" "), /no (?:son |indica|representa|hay|se limita|existen|delimita)|exclusiv/i);
  }
  assert.match(almanacReadingText["105"].flat().join(" "), /dos grupos/i);
});

test("the reader resolves every number and title; unrelated words never trigger a suggestion", () => {
  for (const { document, title } of pages) {
    for (const query of [title, document, String(Number(document)), `DOC. ${document}`, `DOC. ${document} · ${title}`]) {
      assert.deepEqual(findPlates(query).map(entry => entry.page.document), [document], query);
    }
  }
  for (const query of ["", "¿?", "133", "0", "grasa infiltrada inexistente", "cómo hacer la"]) {
    assert.deepEqual(findPlates(query), [], query);
  }
  for (const [query, expected] of [["termómetro inalámbrico", "107"], ["agua fría", "112"],
    ["sal por kilo", "121"], ["pollo abierto", "127"], ["sellado inverso", "130"], ["chimichurri", "132"]]) {
    assert.deepEqual(findPlates(query).map(entry => entry.page.document), [expected], query);
  }
});

test("ordinary questions find the intended plate without dropping unfamiliar constraints", () => {
  const questions = {
    "106": "¿Qué necesito para empezar a asar?",
    "107": "Qué termómetro me conviene",
    "108": "cómo separar las brasas",
    "109": "para qué sirve un inyector",
    "110": "cuchillo para deshuesar",
    "111": "plancha o parrilla",
    "112": "cómo descongelo la carne rápido",
    "113": "puedo usar el mismo plato para carne cruda y cocida",
    "114": "¿A qué temperatura es seguro comer pollo?",
    "115": "puedo asar en la cochera",
    "116": "cómo prender un asador de gas",
    "117": "cómo apagar un incendio de grasa",
    "118": "diferencia entre adobo y marinada",
    "119": "cuánto tiempo puedo marinar con limón",
    "120": "poner sal desde un día antes",
    "121": "cuánto rub por kilo",
    "122": "cómo ponerle rub a la carne",
    "123": "cómo suavizar la carne con piña",
    "124": "costillitas de cerdo a fuego indirecto",
    "125": "carne para hamburguesas 80/20",
    "126": "cómo asar salchichas sin que revienten",
    "127": "cómo abrir el pollo en mariposa",
    "128": "cuántos minutos por lado los camarones",
    "129": "cuándo envolver el brisket",
    "130": "sellado inverso",
    "131": "elotes con hoja",
    "132": "con qué acompañar la carne asada",
  };
  for (const [document, query] of Object.entries(questions)) {
    assert.deepEqual(findPlates(query).map(entry => entry.page.document), [document], query);
  }
  for (const [query, document] of [
    ["doc004", "004"], ["lámina #4", "004"], ["Documento 80", "080"], ["80/20", "125"],
    ["COSTILLITAS DE PUERCO A FUEGO INDIRECTO", "124"], ["temperatura segura para pavo", "114"],
  ]) {
    assert.deepEqual(findPlates(query).map(entry => entry.page.document), [document], query);
  }
  for (const query of ["DOC. 133", "DOC. 000", "DOC. 106 · tinta", "DOC. 080 hamburguesas",
    "costillitas de res a fuego indirecto", "costillitas de cerdo al microondas", "cómo suavizar con mango"]) {
    assert.deepEqual(findPlates(query), [], query);
  }
});

test("conversational queries preserve the topic and keep unknown qualifiers mandatory", () => {
  for (const [id, query] of [
    ["003", "¿Cómo prendo el carbón?"], ["004", "¿Cómo reparto las brasas?"],
    ["008", "¿Cuánto dejo reposar la carne?"], ["012", "¿Cuándo poner sal?"],
    ["024", "¿Cómo comparo dos sazonadores?"], ["024", "comparar dos rubs"],
    ["028", "qué parrilla comprar"], ["039", "¿Qué son las vetas de grasa?"],
    ["040", "¿En qué dirección corto la carne?"], ["060", "¿Dónde pongo el termómetro?"],
    ["060", "posición del termómetro"], ["073", "¿Cuánto se pierde al cocinar?"],
    ["074", "qué hago con lo que sobró"], ["076", "se me estancó el brisket"],
    ["076", "¿Por qué se estancó la temperatura de la carne?"], ["077", "¿Qué hago si se apaga el carbón?"],
    ["089", "¿Por qué sale humo blanco?"], ["112", "cómo descongelo un corte"],
    ["123", "carne dura cómo ablandarla"], ["123", "¿Cómo ablando la carne con piña?"],
    ["126", "¿Cómo evito que revienten las salchichas?"], ["129", "¿Cuándo envuelvo el brisket?"],
    ["132", "¿Con qué acompaño la carne asada?"],
  ]) assert.equal(findPlates(query)[0]?.page.document, id, query);
  for (const query of ["cómo ablando la carne con melón", "qué hago si se apaga el gas butano", "¿cómo prendo carbón ficticio?"]) {
    assert.deepEqual(findPlates(query), [], query);
  }
});

test("empty recipe search can offer an identified technique, never an unverified exclusion", () => {
  for (const [id, query] of [
    ["126", "chorizo"], ["131", "elote asado"], ["132", "guarniciones y salsas"],
    ["130", "reverse sear"], ["120", "salmuera seca"], ["112", "descongelar carne"],
    ["127", "pollo en mariposa"], ["099", "leña para ahumar"],
  ]) assert.equal(recipeTechnique(query)?.document, id, query);
  for (const query of ["pollo que no lleve ajo", "pollo en mariposa sin ajo", "chorizo sin reventar", "chorizo de venado", "descongelar carne ficticia"]) {
    assert.equal(recipeTechnique(query), undefined, query);
  }
});

test("the extended archive keeps the original release and verifies each new web asset", () => {
  assert.equal(release.revision, "r030");
  assert.equal(release.count, pages.length);
  assert.deepEqual(release.entries.map(e => e.document), pages.map(p => p.document));
  assert.equal(new Set(release.entries.map(e => e.contentId)).size, pages.length);
  assert.equal(release.inherited.count, 105);
  assert.equal(release.inherited.revision, "r023");
  assert.deepEqual(release.inherited.correctionsFromPreviousReview, {revision: "r022", corrected: 23, reusedUnchanged: 82});
  assert.equal(release.inherited.reviewedMasterManifestSha256, "91df0b07e7104e992fe68b84fd1258e6194da30c8adc84af2ac1cfe6259c6682");
  assert.equal(release.addition.count, 27);
  assert.equal(release.addition.renderManifestSha256, "aa03a14a43a2435b0e4d9c1bf1f1de240bd099d32dc7e2354d60c6157f37cb76");
  assert.deepEqual(release.entries.filter(e => e.revision === "r030").map(e => e.document),
    pages.slice(release.inherited.count).map(page => page.document));
  const correctedDocuments = ["002", "011", "012", "013", "014", "016", "017", "018", "024", "025", "026", "027", "028", "038", "041", "050", "053", "058", "059", "060", "092", "093", "105"];
  assert.deepEqual(release.entries.filter(e => e.revision === "r023").map(e => e.document), correctedDocuments);
  assert.equal(release.entries.filter(e => e.revision === "r022").length, 82);
  for (const entry of release.entries) {
    const bytes = readFileSync(new URL(`../public${entry.image}`, import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256, entry.document);
    assert.match(entry.masterSha256, /^[a-f0-9]{64}$/);
    assert.equal(bytes.length, entry.bytes, entry.document);
  }
});

function jpegDimensions(bytes) {
  assert.equal(bytes.readUInt16BE(0), 0xffd8, "JPEG signature");
  let offset = 2;
  while (offset < bytes.length) {
    assert.equal(bytes[offset], 0xff, "JPEG marker");
    const marker = bytes[offset + 1];
    const size = bytes.readUInt16BE(offset + 2);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      return [bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5)];
    }
    offset += 2 + size;
  }
  throw new Error("JPEG has no supported frame header");
}

test("normalized archive has exactly 001–132, excluding the duplicate brush", () => {
  assert.equal(pages.length, 132);
  const expected = Array.from({length: pages.length}, (_, i) => String(i + 1).padStart(3, "0"));
  assert.deepEqual(pages.map(p => p.document), expected);
  assert.equal(new Set(pages.map(p => p.image)).size, pages.length);
  const sharedNumber = pages.filter(p => p.document === "059");
  assert.match(sharedNumber[0].title, /sartén/);
  assert.equal(sharedNumber.length, 1);
  assert.ok(pages.every(p => !p.image.includes("cepillo")));
});

test("every page has a complete, correctly sized, bounded web asset and useful alternative text", () => {
  for (const page of pages) {
    assert.match(page.image, /^\/editorial\/almanac\/page-\d{3}\.jpeg$/);
    assert.deepEqual([page.width, page.height], [1254, 1254], "Uniform square web export");
    assert.ok(page.title.length > 3 && page.alt.length > 15, page.image);
    const bytes = readFileSync(new URL(`../public${page.image}`, import.meta.url));
    assert.deepEqual(jpegDimensions(bytes), [page.width, page.height], page.document);
    assert.ok(bytes.length < 1_500_000, `Oversized page ${page.image}`);
    assert.equal(bytes.subarray(-2).toString("hex"), "ffd9", "Complete JPEG");
  }
  const files = readdirSync(new URL("../public/editorial/almanac/", import.meta.url));
  assert.equal(files.filter(f => /^page-.*\.jpeg$/.test(f)).length, pages.length);
});

test("the new safety annotations have a source and a corresponding text view", () => {
  for (const document of release.addition.annotated) {
    const [note, reference] = almanacNotes[document];
    assert.ok(note.length > 20 && almanacReadingText[document].length >= 3, document);
    assert.equal(new URL(reference).protocol, "https:");
  }
  assert.match(almanacNotes["114"][0], /63 °C.*71 °C.*74 °C/);
  assert.match(almanacNotes["117"][0], /911/);
  assert.match(almanacNotes["123"][0], /No enjuagues/);
});

test("deferred trigger and reader share the catalog and explain the illustrative taste maps", () => {
  for (const file of ["deferred-almanac.tsx", "fire-almanac.tsx"]) {
    const code = readFileSync(new URL(`../static/${file}`, import.meta.url), "utf8");
    assert.match(code, /import almanacPages/);
    assert.ok(code.includes('"../data/almanac-pages.json"'));
    assert.match(code, /almanacPages\.length/);
    assert.doesNotMatch(code, /53 notas de campo/);
  }
  const reader = readFileSync(new URL("../static/fire-almanac.tsx", import.meta.url), "utf8");
  assert.match(reader, /key=\{page\.image\}/);
  assert.match(reader, /Mapa tradicional ilustrativo/);
  assert.match(reader, /no representan zonas anatómicas exclusivas/);
  assert.doesNotMatch(reader, /dos originales distintos|porcentajes de la lámina 036|page-059-cepillo/);
  for (const page of pages.filter(p => +p.document >= 31 && +p.document <= 36)) {
    assert.match(page.alt, /Mapa tradicional ilustrativo/);
  }
});
