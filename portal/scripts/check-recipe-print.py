"""Validate all recipe PDFs produced by test-recipe-sheets.py; requires pypdf."""
from collections import Counter
from pathlib import Path
import re
from pypdf import PdfReader

directory = Path("/tmp/lumbre-recipe-qa")
counts = Counter()
recipe_ids = range(103, 117)


def raster_dimensions(resources):
    objects = resources.get("/XObject")
    if objects is None:
        return
    for ref in objects.get_object().values():
        asset = ref.get_object()
        if asset.get("/Subtype") == "/Image":
            yield int(asset["/Width"]), int(asset["/Height"])
        if asset.get("/Subtype") == "/Form" and "/Resources" in asset:
            yield from raster_dimensions(asset["/Resources"].get_object())


for recipe_id in recipe_ids:
    reader = PdfReader(directory / f"recipe-{recipe_id:03}.pdf")
    texts = [(page.extract_text() or "").strip() for page in reader.pages]
    assert 1 <= len(texts) <= 3, (recipe_id, len(texts))
    assert all(len(text) > 80 for text in texts), (recipe_id, "Empty or almost empty page")
    combined = " ".join(" ".join(texts).split())
    assert f"RECETA DE CAMPO · {recipe_id:03}" in combined, (recipe_id, "Wrong recipe sheet")
    assert "Ilustración de referencia" in combined, (recipe_id, "Missing illustration caption")
    rasters = list(raster_dimensions(reader.pages[0]["/Resources"]))
    assert any(width >= 120 and height >= 80 and abs(width / height - 1.5) < 0.03
               for width, height in rasters), (recipe_id, "Recipe drawing missing from PDF", rasters)
    for marker in ("Ingredientes", "Preparación paso a paso", "Cómo saber que está listo", "Manejo seguro", "Notas y fuentes", "todavía no probada en cocina", "CDC"):
        assert marker in combined, (recipe_id, "Missing", marker)
    assert "El fuego nos" not in combined, (recipe_id, "Underlying portal printed")
    assert "sazonadores para cocinar al fuego" not in combined.casefold(), (recipe_id, "Home title printed")
    assert re.search(r"Sazonador .*? Lumbre LMB-F-00[1-4], al gusto", combined), (recipe_id, "Missing blend in ingredients")
    assert "Ver ficha del sazonador" not in combined
    assert "Acompañamientos habituales" in combined
    assert re.search(r"Para \d+ personas", combined), (recipe_id, "Missing separate side yield")
    assert "Tu cálculo de compra" not in combined
    if recipe_id in (105, 107, 108, 110):
        assert "Ensalada de col" in combined and "zanahoria rallada" in combined
    if recipe_id in (103, 109, 113):
        assert "Marinado opcional" in combined and "desecha el líquido" in combined
    counts[len(texts)] += 1
print(f"PASS: all {len(recipe_ids)} printouts complete, no blank pages. Page counts: {dict(counts)}")
