import { useId, useState, type ReactNode } from "react";
import { LabComparison } from "./lab-radar";
import { tastingLimit, type LabTasting } from "./lab-storage";
import type { LabIntent } from "./lab-formula";
import { tastingQuestion } from "./lab-sensory";
import ModalBackdrop from "./modal-backdrop";

export type LabVersion = { id: string; title: string; heat: string; amounts: Record<string, number>; intent?: LabIntent };

export function LabDialog({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  const label = useId();
  return <ModalBackdrop className="modal-backdrop lab-dialog" labelledBy={label} onClose={onClose}>
    <div className="lab-dialog-paper">
      <header><h2 id={label}>{title}</h2>
        <button type="button" className="action-red action-neutral" aria-label="Cerrar" onClick={onClose}>×</button>
      </header>
      <div className="lab-dialog-content">{children}</div>
      {actions && <div className="lab-tool-actions lab-dialog-actions">{actions}</div>}
    </div>
  </ModalBackdrop>;
}

export function LabReplaceDialog({ current, backup, onClose, onConfirm }: {
  current: string; backup?: string; onClose: () => void; onConfirm: () => void;
}) {
  return <LabDialog title="¿Cambiar de mezcla?" onClose={onClose}>
    <p>«{current || "Sin nombre"}» tiene cambios sin guardar. Podrás retomarla con «Recuperar borrador».</p>
    {backup !== undefined && <p><strong>Se reemplazará el borrador anterior «{backup || "Sin nombre"}».</strong> Las fichas guardadas se conservan.</p>}
    <div className="lab-tool-actions">
      <button type="button" className="action-red action-neutral" onClick={onClose}>Cancelar</button>
      <button type="button" className="action-red action-ink" onClick={onConfirm}>Conservar y continuar</button>
    </div>
  </LabDialog>;
}

export function LabCompareDialog({ versions, initial, onClose }: {
  versions: LabVersion[]; initial: [string, string]; onClose: () => void;
}) {
  const [pair, setPair] = useState(initial);
  const [a,b] = pair.map(id => versions.find(v => v.id === id)!);
  return <LabDialog title="Comparar mezclas" onClose={onClose}>
    <div className="lab-tool-controls">
      {["A", "B"].map((label, index) => <label key={label}>Versión {label}
        <select value={pair[index]} onChange={event => {
          const value = event.target.value;
          if (value === pair[1-index]) setPair([pair[1],pair[0]]);
          else setPair(index === 0 ? [value,b.id] : [a.id,value]);
        }}>
            {versions.map(v => <option key={v.id} value={v.id}>{v.id === "editor" ? "En edición" : v.id} · {v.title}</option>)}
        </select>
      </label>)}
    </div>
    <LabComparison a={a} b={b} />
  </LabDialog>;
}

export function LabJournal({ title, entries, intent, onSave, onClose }: {
  title: string; entries: LabTasting[]; intent?: LabIntent; onSave: (rows: LabTasting[]) => boolean; onClose: () => void;
}) {
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  function save(next: LabTasting[], message: string) {
    const success = onSave(next);
    setFailed(!success);
    setNotice(success ? message : "No se pudo guardar. Revisa el espacio y si otra pestaña actualizó tus mezclas.");
    return success;
  }
  return <LabDialog title="Bitácora de pruebas" onClose={onClose}>
    <h3>{title}</h3>
    {intent?.axis && <p>{tastingQuestion(intent.axis)}</p>}
    {entries.length < tastingLimit ? <form onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const row = { when: new Date().toISOString(), food: String(data.get("food")).trim(),
        notes: String(data.get("notes")).trim(), repeat: data.get("repeat") as LabTasting["repeat"] };
      if (!row.food || !row.notes) {
        setFailed(true); setNotice("Anota qué cocinaste y cómo quedó."); return;
      }
      if (save([row, ...entries], "Prueba guardada.")) form.reset();
    }}>
      <label>¿Qué cocinaste?<input name="food" required maxLength={100} placeholder="Ej. Alitas al carbón" /></label>
      <label>¿Cómo quedó y qué cambiarías?
        <textarea name="notes" required maxLength={600} rows={3} placeholder="Anota cuánto usaste, si ya tenía sal y qué notaste." />
      </label>
      <label>¿La repetirías?
        <select name="repeat" required defaultValue=""><option value="" disabled>Elige una opción</option>
          <option>Sí</option><option>Con ajustes</option><option>No</option>
        </select>
      </label>
      <button type="submit" className="action-red action-ink">Guardar prueba</button>
    </form> : <p>Ya hay {tastingLimit} pruebas. Elimina una para anotar otra.</p>}
    {notice && <p role={failed ? "alert" : "status"}>{notice}</p>}
    {entries.map((row, index) => <article key={row.when} className="lab-tasting">
      <time dateTime={row.when}>{new Date(row.when).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}</time>
      <h4>{row.food}</h4><p>{row.notes}</p><strong>¿Repetir? {row.repeat}</strong>
      <button type="button" className="action-red action-neutral" onClick={() => {
        if (window.confirm("¿Eliminar esta anotación de la bitácora?")) save(entries.filter((_, i) => i !== index), "Anotación eliminada.");
      }}>Eliminar anotación</button>
    </article>)}
  </LabDialog>;
}
