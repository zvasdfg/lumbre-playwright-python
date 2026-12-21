import re

import pytest
from playwright.sync_api import expect


pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.planner]

TRANSFER_TEXT = "ajusta la duración en el planificador avanzado"
STORAGE_KEY = "lumbre.fire-planner.presets.v1"


def large_rib_batch(page, app_url):
    page.goto(app_url.rstrip("/") + "/#carne")
    meat = page.locator("#carne .meat-calculator")
    meat.get_by_label("Preparación", exact=True).select_option("costilla-cerdo")
    meat.get_by_label("Personas", exact=True).fill("30")
    meat.get_by_role("button", name="Calcular combustible", exact=True).click()
    quick = page.get_by_test_id("quick-fire-planner")
    expect(quick.get_by_label("Cómo preparar el costillar", exact=True)).to_have_value("ahumar")
    return quick


@pytest.mark.case("UI-133", "An incoming setup never replaces a manual draft or saved plan without consent")
def test_handoff_asks_before_replacing_draft(page, app_url):
    quick = large_rib_batch(page, app_url)
    quick.get_by_label("Equipo", exact=True).select_option("offset")
    advanced = page.locator("#planificador-avanzado")
    advanced.locator(":scope > summary").click()
    editor = page.get_by_test_id("fire-planner")
    hours = editor.get_by_label("Horas de cocción", exact=True)
    # Both entry points now start with the same equipment. Deliberately change
    # it before saving to exercise the conflict instead of relying on a stale default.
    expect(editor.get_by_label("Equipo", exact=True)).to_have_value("offset")
    editor.get_by_label("Equipo", exact=True).select_option("kettle")
    editor.get_by_label("Combustible principal", exact=True).select_option("briquetas")
    hours.fill("3")
    editor.get_by_label("Nombre del plan", exact=True).fill("Mi plan de prueba")
    editor.get_by_role("button", name="Guardar plan", exact=True).click()
    expect(editor.get_by_text("Plan Mi plan de prueba guardado en este navegador.", exact=True)).to_be_visible()
    saved = page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY)

    hours.fill("7")
    handoff = quick.get_by_role("link", name=TRANSFER_TEXT, exact=True)
    handoff.click()
    choice = editor.get_by_role("group", name="Ajustes del calculador de combustible")
    expect(choice).to_contain_text("Ahumador offset · Leña seca")
    expect(hours).to_have_value("7")
    choice.get_by_role("button", name="Conservar borrador", exact=True).click()
    expect(choice).to_have_count(0)
    expect(editor.get_by_text("Se conservó tu borrador.", exact=False)).to_be_visible()
    expect(hours).to_have_value("7")
    expect(editor.get_by_label("Equipo", exact=True)).to_have_value("kettle")

    handoff.click()
    choice.get_by_role("button", name="Cargar ajustes del calculador", exact=True).click()
    expect(choice).to_have_count(0)
    expect(hours).to_have_value("5")
    expect(editor.get_by_label("Equipo", exact=True)).to_have_value("offset")
    expect(editor.get_by_label("Nombre del plan", exact=True)).to_have_value("")
    assert page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY) == saved

    # Reproduce the stale print case: build a brisket plan, collapse it, then
    # switch both dish and equipment without using the contextual link.
    quick.get_by_label("Preparación", exact=True).select_option("brisket")
    build = editor.get_by_role("button", name="Construir plan de fuego", exact=True)
    build.click()
    status = editor.get_by_role("status", name="Plan de fuego listo")
    expect(status).to_contain_text("Brisket · Ahumador offset")
    toggle = advanced.locator(":scope > summary")
    toggle.click()
    quick.get_by_label("Preparación", exact=True).select_option("ribeye")
    quick.get_by_label("Equipo", exact=True).select_option("abierta")
    toggle.click()
    expect(choice).to_contain_text("Brisket · Ahumador offset")
    expect(choice).to_contain_text("Ribeye sin hueso · Parrilla abierta")
    expect(editor.locator(".planner-result")).to_have_count(0)
    preview = editor.get_by_role("button", name="Imprimir / PDF", exact=True)
    expect(preview).to_have_count(0)
    choice.get_by_role("button", name="Conservar borrador", exact=True).click()
    expect(status).to_contain_text("Brisket · Ahumador offset")
    preview.click()
    printed = page.locator(".fire-plan-print header")
    expect(printed).to_contain_text("Brisket · Ahumador offset")
    page.get_by_role("button", name="Cerrar plan imprimible", exact=True).click()
    handoff.click()
    choice.get_by_role("button", name="Cargar ajustes del calculador", exact=True).click()
    expect(editor.get_by_label("Equipo", exact=True)).to_have_value("abierta")
    expect(status).to_have_count(0)
    build.click()
    preview.click()
    expect(printed).to_contain_text("Ribeye sin hueso · Parrilla abierta")
    expect(printed).not_to_contain_text("Brisket")
    assert page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY) == saved
