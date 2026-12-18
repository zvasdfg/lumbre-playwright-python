import { useId, useRef, useState } from "react";
import { ingredients } from "../data/ingredients";
import { familyLabel } from "./ingredient-family-presentation";
import type { BalanceOptions } from "./lab-adjust";
import type { ExclusionPreview, SourceFilter } from "./lab-exclusion";
import { createLabSearch } from "./lab-formula";
import { labSteps } from "./lab-scale";
import "./lab-scale.css";

const filters = [
  ["onlySelected", "Solo mis ingredientes"],
  ["noSalt", "Sin sal"],
  ["noHeat", "Sin picante"],
] as const;

const search = createLabSearch(ingredients, familyLabel);
const names = new Map(ingredients.map(item => [item.id, item.nombre]));

export default function LabScalePanel({ options, onChange, showFilters, selectedIds = [], previewExclusion }: {
  options: BalanceOptions; onChange: (options: BalanceOptions) => void; showFilters?: boolean;
  previewExclusion: (key: SourceFilter) => ExclusionPreview | undefined;
  selectedIds?: string[];
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(Boolean(showFilters));
  const previews = expanded ? {
    noSalt: !options.noSalt ? previewExclusion("noSalt") : undefined,
    noHeat: !options.noHeat ? previewExclusion("noHeat") : undefined,
    onlySelected: undefined,
  } : undefined;
  const banned = options.banned ?? [];
  const enabled = filters.filter(([key]) => options[key]).length + banned.length;
  const searching = Boolean(query.trim());
  const results = (searching ? search(query).map(item => item.id) : selectedIds)
    .filter(key => !banned.includes(key));

  function changeExclusions(ids: string[], keyboard: boolean) {
    onChange({ ...options, banned: ids.length ? ids : undefined });
    setQuery("");
    if (keyboard) input.current?.focus();
  }

  function exclude(key: string, keyboard: boolean) {
    changeExclusions([...banned, key], keyboard);
  }
  return <div className="mix-preferences">
    <label>Mi báscula
      <select aria-label="Mi báscula" value={options.step}
        onChange={event => onChange({ ...options, step: Number(event.target.value) })}>
        {labSteps.map(unit => <option key={unit} value={unit}>{unit} g</option>)}
      </select>
    </label>
    <details open={showFilters} onToggle={e => setExpanded(e.currentTarget.open)}>
      <summary>Restricciones{enabled ? ` (${enabled})` : ""}</summary>
      <div>
        {filters.map(([key, label]) => <label key={key}>
          <input type="checkbox" checked={!!options[key]}
            aria-describedby={previews?.[key] ? id + "-" + key : undefined}
            onChange={event => {
              const plan = previews?.[key];
              if (plan && event.target.checked) plan.apply();
              else onChange({ ...options, [key]: event.target.checked });
            }} />
          {label}
        </label>)}
      </div>
      {filters.map(([key, label]) => previews?.[key] && <p key={key} id={id + "-" + key}>
        <strong>{label}:</strong> {previews[key].detail}
      </p>)}
      <p>Sin sal excluye sales e ingredientes con sabor salado. Sin picante excluye todo picor del catálogo, incluso ajo y paprika ahumada.</p>
      <section className="mix-exclusions" aria-labelledby={id}>
        <h5 id={id}>Excluir ingredientes</h5>
        <p id={id + "-help"}>Elige un ingrediente de la mezcla o busca otro para evitar que se sugiera.</p>
        <input type="search" ref={input} aria-label="Buscar ingrediente para excluir" aria-describedby={id + "-help"}
          placeholder="Ej. levadura" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && searching && results.length === 1) {
              event.preventDefault();
              exclude(results[0], true);
            } else if (event.key === "Escape" && query) {
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }
          }} />
        <div role="status">
          {searching && !results.length && <p>No hay coincidencias disponibles. Revisa los ingredientes excluidos o busca otro nombre.</p>}
          {searching && results.length > 12 && <p>Se muestran 12 de {results.length}. Escribe más letras para filtrar.</p>}
        </div>
        {results.length > 0 && <ul aria-label={searching ? "Resultados para excluir" : "Ingredientes de la mezcla"}>
          {results.slice(0, 12).map(key => <li key={key}>
            <button type="button" onClick={event => exclude(key, event.detail === 0)}>Excluir {names.get(key)}</button>
          </li>)}
        </ul>}
        <div aria-live="polite">
          {banned.length > 0 && <>
            <strong>Excluidos ({banned.length})</strong>
            <ul className="mix-banned" aria-label="Ingredientes excluidos">
              {banned.map(key => <li key={key}>
                <button type="button" aria-label={"Permitir " + names.get(key)}
                  onClick={event => changeExclusions(banned.filter(item => item !== key), event.detail === 0)}>
                  {names.get(key)} <span aria-hidden="true">×</span>
                </button>
              </li>)}
            </ul>
          </>}
        </div>
      </section>
    </details>
  </div>;
}
