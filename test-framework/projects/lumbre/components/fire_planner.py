"""FirePlanner interactions only: assertions and scenario data stay in tests."""


class FirePlanner:
    def __init__(self, page):
        self.page = page
        self.details = page.locator("#planificador-avanzado")
        self.editor = page.get_by_test_id("fire-planner")

    def open(self):
        self.details.wait_for(state="visible")
        if self.details.get_attribute("open") is None:
            self.details.locator(":scope > summary").click()
        self.editor.wait_for(state="visible")

    def configure(self, goal, equipment, fuel):
        self.open()
        self.editor.get_by_label("Objetivo de cocción", exact=True).select_option(goal)
        self.editor.get_by_label("Equipo", exact=True).select_option(equipment)
        field = self.editor.get_by_label("Combustible principal", exact=True)
        if field.is_enabled():
            field.select_option(fuel)
        self.editor.get_by_label("Horas de cocción", exact=True).fill("2")
        for name in ("capabilityVerified", "fuelVerified", "smokeVerified"):
            for control in self.editor.locator(f'[name="{name}"]').all():
                control.check()

    def build(self):
        self.editor.get_by_role("button", name="Construir plan de fuego", exact=True).click()

    def add_stage(
        self,
        index,
        *,
        name,
        kind="coccion",
        goal="asar",
        method="directo",
        temperature="200",
        surface="rejilla",
        duration="30 min",
        notes="",
    ):
        self.editor.get_by_role("button", name="Añadir etapa", exact=True).click()
        self.editor.get_by_label(f"Nombre de etapa {index}", exact=True).fill(name)
        self.editor.get_by_label(f"Tipo de etapa {index}", exact=True).select_option(kind)
        if kind != "pausa":
            self.editor.get_by_label(f"Objetivo de etapa {index}", exact=True).select_option(goal)
            self.editor.get_by_label(f"Método de etapa {index}", exact=True).select_option(method)
            self.editor.locator(".planner-stage-editor fieldset").nth(index - 1).locator("input").nth(
                1
            ).fill(temperature)
            self.editor.get_by_label(f"Soporte de etapa {index}", exact=True).select_option(surface)
        self.editor.get_by_label(f"Duración o señal para cambiar {index}", exact=True).fill(duration)
        self.editor.locator(".planner-stage-editor fieldset").nth(index - 1).locator("textarea").fill(
            notes
        )
