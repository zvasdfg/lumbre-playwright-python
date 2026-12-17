import pytest
from playwright.sync_api import expect

pytestmark = [pytest.mark.ui, pytest.mark.portal, pytest.mark.regression, pytest.mark.laboratory]


@pytest.mark.case("UI-119", "Lab search aliases, filter recovery, drafts and undo")
def test_lab_recovery_and_draft(lab, test_log):
    page = lab.page
    area = page.get_by_role("region", name="Laboratorio", exact=True)
    lab.find("")
    search = lab.search
    cards = lab.editor.locator(".design-option")
    alias = area.get_by_label("Nombre de tu mezcla", exact=True)
    heat = area.get_by_label("Tipo de fuego", exact=True)
    archived = area.get_by_test_id("session-blends").locator("article")
    save = area.get_by_role("button", name="Guardar mezcla", exact=True)

    with test_log.step("Search with or without accents and recover from unavailable ingredients"):
        get_ids = """items => items.map(card =>
            card.dataset.ingredientId)"""
        for unaccented, accented, ingredient in (
            ("limon", "limón", "cascara_limon"),
            ("oregano", "orégano", "oregano_mexicano"),
        ):
            search.fill(unaccented)
            expect(lab.card(ingredient)).to_have_count(1)
            results = cards.evaluate_all(get_ids)
            search.fill(accented)
            expect(lab.card(ingredient)).to_have_count(1)
            assert cards.evaluate_all(get_ids) == results
        for query, ingredient in (
            ("cáscara de limón", "cascara_limon"),
            ("flor de sal", "flor_sal"),
            ("chile de árbol", "chile_arbol"),
            ("PIMENTON ahumado", "paprika_ahumada"),
            ("ajo en grano", "ajo_granulado"),
            ("pimienta negra molida", "pimienta_negra"),
            ("pimentón dulce", "paprika_dulce"),
            ("hongo shiitake", "shiitake_seco"),
        ):
            search.fill(query)
            expect(cards).to_have_count(1)
            expect(lab.card(ingredient)).to_be_visible()
        search.fill("ajo")
        expect(cards).to_have_count(2)
        expect(lab.card("ajo_granulado")).to_be_visible()
        expect(lab.card("ajo_negro")).to_be_visible()
        search.fill("pimientas")
        expect(cards).to_have_count(6)
        for query in ("piloncillo", "mascabado", "azúcar mascabado"):
            search.fill(query)
            expect(cards).to_have_count(0)
            expect(lab.editor.locator(".design-search")).to_contain_text("azúcar morena")
        search.fill("azúcar morena")
        expect(lab.card("azucar_morena")).to_be_visible()
        expect(lab.rows).to_have_count(0)
        search.fill("ingredientenosucede")
        expect(cards).to_have_count(0)
        search.fill("")
        expect(cards).to_have_count(60)
        expect(search).to_be_focused()

    with test_log.step("Show how to correct an invalid alias; save one reference blend"):
        lab.add("sal_kosher")
        lab.add("pimienta_negra")
        heat.select_option("directo")
        original = lab.weights()
        alias.fill("AB")
        expect(alias).to_have_attribute("aria-invalid", "true")
        expect(alias).to_have_accessible_description("Escribe al menos 3 caracteres.")
        expect(save).to_be_disabled()
        lab.save("Ficha original")
        lab.close_sheet()
        document_id = archived.locator("span").first.inner_text()

    with test_log.step("Preserve a separate draft and its heat setting across reload"):
        alias.fill("Borrador de tarde")
        heat.select_option("indirecto")
        lab.add("ajo_granulado")
        lab.slider("Salado").press("End")
        latest, goals = lab.weights(), lab.goals()
        assert sum(latest.values()) == 100 and len(latest) == 3
        expect(page.get_by_text("Borrador sin guardar.", exact=True)).to_be_visible()
        draft = page.evaluate(
            "JSON.parse(localStorage.getItem('lumbre.ingredient-lab.editor-draft.v1'))"
        )
        assert draft["title"] == "Borrador de tarde"
        assert draft["heat"] == "indirecto"
        assert draft["selection"]["amounts"] == latest
        page.reload()
        lab.open()
        expect(alias).to_have_value("Borrador de tarde")
        expect(heat).to_have_value("indirecto")
        assert lab.weights() == latest and lab.goals() == goals
        expect(archived).to_contain_text("Ficha original")
        expect(archived).not_to_contain_text("ajo granulado")
        for grams in original.values():
            expect(archived).to_contain_text(f"{grams} g")
        expect(archived).not_to_contain_text("Borrador de tarde")

    with test_log.step("Restore the removed ingredient and document with the same identities"):
        lab.remove("pimienta_negra")
        expect(lab.row("pimienta_negra")).to_have_count(0)
        assert sum(lab.weights().values()) == 100
        lab.undo()
        assert lab.weights() == latest and lab.goals() == goals

        page.get_by_role("button", name="Eliminar mezcla Ficha original", exact=True).click()
        undo_document = page.get_by_role("button", name="Deshacer eliminación", exact=True)
        expect(undo_document).to_be_focused()
        expect(archived).to_have_count(0)
        undo_document.click()
        library = page.get_by_role("heading", name="Mis mezclas", exact=True)
        expect(library).to_be_focused()
        expect(archived).to_contain_text(document_id)
        expect(archived).to_contain_text("Ficha original")
        assert lab.weights() == latest and lab.goals() == goals
