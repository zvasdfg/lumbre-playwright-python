import pytest
from playwright.sync_api import expect

from projects.lumbre.components.ingredient_lab import IngredientLab
from projects.lumbre.data.cases import INGREDIENTS

pytestmark = [
    pytest.mark.ui,
    pytest.mark.regression,
    pytest.mark.laboratory,
    pytest.mark.matrix,
    pytest.mark.ingredients_matrix,
    pytest.mark.portal,
]


@pytest.mark.case("UI-016", "Every catalog ingredient can be inspected, selected and removed")
@pytest.mark.parametrize("item", INGREDIENTS, ids=lambda item: item["id"])
def test_each_ingredient(screen, item):
    lab = IngredientLab(screen)
    lab.open()
    key, name = item["id"], item["nombre"]
    card = lab.lookup(key)
    expect(card).to_be_visible()
    inspect = card.get_by_role("button", name=f"Ver ficha de {name}", exact=True)
    inspect.click()
    dialog = screen.get_by_role("dialog", name=name, exact=True)
    expect(dialog).to_contain_text(name)
    dialog.get_by_role("button", name="Cerrar ficha", exact=True).click()
    expect(inspect).to_be_focused()
    add = card.get_by_role("button", name=f"Agregar {name}", exact=True)
    add.click()
    expect(lab.rows).to_have_count(1)
    expect(lab.row(key)).to_contain_text(name)
    expect(lab.editor.get_by_role("button", name="Guardar mezcla", exact=True)).to_have_count(0)
    expect(lab.editor).to_contain_text("Elige otro ingrediente")
    lab.remove(key)
    expect(lab.rows).to_have_count(0)
    lab.lookup(key)
    expect(add).to_be_enabled()
