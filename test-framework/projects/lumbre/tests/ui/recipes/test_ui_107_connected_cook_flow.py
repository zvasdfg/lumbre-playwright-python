import re

import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression,
              pytest.mark.navigation, pytest.mark.recipes]


@pytest.mark.case("UI-107", "A product opens a matching recipe, meat purchase and fire preset")
def test_connected_cook_flow(portal):
    page = portal
    if page.viewport_size["width"] < 520:
        page.set_viewport_size({"width": 320, "height": 640})
    page.get_by_role(
        "button", name="Ver ficha de Sazonador para carne de cerdo", exact=True
    ).click()
    product = page.get_by_role("dialog", name="Sazonador para carne de cerdo", exact=True)
    expect(product.get_by_role("link", name="Comprar en la tienda ↗", exact=True)).to_be_visible()
    expect(product.locator(".product-store-action")).to_contain_text(
        "disponibilidad y envío en Tiendanube"
    )
    expect(product.get_by_text("Ingredientes:", exact=True)).to_have_count(1)
    for group, label in (("Sabores", "sabor"), ("Picor y aromas", "picor y aromas")):
        expect(product.locator(f'svg.taste-radar[data-group="{group}"]')).to_be_visible()
        estimates = product.get_by_role("list", name=f"Aportes de {label} estimados", exact=True)
        expect(estimates.locator("li")).to_have_count(5)
    product.get_by_role("button", name="Costillar de cerdo", exact=True).click()
    recipe = page.get_by_role("dialog", name="Costillar de cerdo", exact=True)
    expect(recipe).to_contain_text("LMB-F-003")
    expect(recipe).to_contain_text("Ensalada de col")
    recipe.get_by_role("button", name="Calcular carne para esta receta", exact=True).click()
    expect(recipe).to_have_count(0)
    expect(page).to_have_url(re.compile(r"#carne$"))
    meat = page.locator("#carne")
    expect(meat.get_by_label("Preparación", exact=True)).to_have_value("costilla-cerdo")
    guests = meat.get_by_label("Personas", exact=True)
    guests.fill("8")
    expect(meat.locator(".meat-weight-facts")).to_contain_text("1.44 kg cocidos")
    expect(meat.locator(".meat-amount")).to_contain_text("5.4 kg")
    expect(meat.locator(".meat-purchase-cut")).to_contain_text("4 costillares")
    expect(meat.locator(".meat-sides")).to_contain_text("Ensalada de col")
    expect(meat.locator(".meat-sides")).to_contain_text("Elotes")
    meat.get_by_role("button", name="Calcular combustible", exact=True).click()
    expect(page).to_have_url(re.compile(r"#planificador$"))
    quick = page.get_by_test_id("quick-fire-planner")
    expect(quick.get_by_label("Preparación", exact=True)).to_have_value("costilla-cerdo")
    expect(quick).to_contain_text("125 °C")
    expect(quick).to_contain_text("5 h")
    expect(quick).to_contain_text("Compra para 8 personas: 5.4 kg en crudo con hueso")
    quick.get_by_role("button", name="Ver receta", exact=True).click()
    expect(recipe).to_contain_text("8 personas · 1.44 kg de carne cocida para servir")
    expect(recipe).to_contain_text("Compra sugerida: 5.4 kg en crudo con hueso")
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("8 personas")
    expect(recipe.locator(".recipe-ingredients li").first).to_contain_text("5.4 kg")
    expect(recipe.locator(".recipe-sheet-meta")).to_contain_text("4–5 h")
    expect(recipe.get_by_role("button", name="Imprimir mi receta", exact=True)).to_be_visible()
    expect(recipe.get_by_role("button", name=re.compile(r"^Abrir (?:el )?Laboratorio$", re.I))).to_have_count(0)
