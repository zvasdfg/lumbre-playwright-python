"""Interactions with the profile designer; assertions live in the UI tests."""

import re
from decimal import Decimal


class IngredientLab:
    def __init__(self, page):
        self.page = page
        self.editor = page.get_by_role("region", name="Diseñador de sazonadores", exact=True)
        self.search = self.editor.get_by_role("searchbox", name="Buscar ingrediente", exact=True)
        self.rows = self.editor.locator(".design-recipe tr[data-ingredient-id]")
        self.suggestions = self.editor.locator(".design-suggestion[data-ingredient-id]")

    def open(self):
        navigation = (
            "Herramientas de Lumbre"
            if self.page.viewport_size["width"] <= 850
            else "Navegación principal"
        )
        self.page.get_by_role("navigation", name=navigation, exact=True).get_by_role(
            "link", name="Laboratorio", exact=True
        ).click()
        self.editor.wait_for()

    def find(self, query):
        if not self.search.is_visible():
            self.editor.locator("summary").filter(has_text="Buscar ingrediente").click()
        self.search.fill(query)

    def card(self, ingredient_id):
        return self.editor.locator(f'.design-option[data-ingredient-id="{ingredient_id}"]')

    def lookup(self, ingredient_id):
        self.find("")
        card = self.card(ingredient_id)
        name = card.locator(":scope > span").inner_text()
        self.search.fill(name)
        return card

    def row(self, ingredient_id):
        return self.editor.locator(f'.design-recipe tr[data-ingredient-id="{ingredient_id}"]')

    def add(self, ingredient_id):
        self.lookup(ingredient_id).get_by_role("button", name=re.compile("^Agregar ")).click()

    def remove(self, ingredient_id):
        self.row(ingredient_id).get_by_role("button", name=re.compile("^Retirar ")).click()

    def weights(self):
        values = self.rows.evaluate_all(
            """rows => rows.map(row => [
                row.dataset.ingredientId, row.querySelector('td[data-grams]').dataset.grams
            ])"""
        )
        return {key: Decimal(grams) for key, grams in values}

    def slider(self, name):
        return self.editor.locator(f'.mix-row input[type="range"][aria-label="{name}"]')

    def goals(self):
        values = self.editor.locator('.mix-row input[type="range"]').evaluate_all(
            """bars => bars.map(bar => [bar.getAttribute("aria-label"), bar.value])"""
        )
        return {name: Decimal(value) for name, value in values}

    def show_group(self, name):
        switch = self.editor.get_by_role("group", name="Elige una gráfica", exact=True)
        if switch.is_visible():
            switch.get_by_role("button", name=name, exact=True).click()
        return self.editor.locator(f'svg.lab-live-radar[data-group="{name}"]')

    def undo(self):
        self.editor.get_by_role("button", name="Deshacer", exact=True).click()

    def save(self, title):
        self.page.get_by_label("Nombre de tu mezcla", exact=True).fill(title)
        self.page.get_by_role("button", name="Guardar mezcla", exact=True).click()

    def close_sheet(self):
        self.page.get_by_role("button", name="Cerrar ficha técnica", exact=True).click()
