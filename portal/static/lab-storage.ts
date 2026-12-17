// Keep the original keys so a previously open laboratory can migrate in place.
export const libraryKey = "lumbre.ingredient-lab.session-blends.v1";
export const editorKey = "lumbre.ingredient-lab.editor-draft.v1";
export type LabStorage = {
  scope: "local" | "session" | "unavailable";
  read: (key: string) => string | null;
  write: (key: string, value: string) => void;
};

export function openLabStorage(host: Pick<Window, "localStorage" | "sessionStorage">): LabStorage {
  // Pick one authoritative store. Never resurrect an old session after deletion
  // or replace inaccessible, previously saved data with an empty collection.
  for (const kind of ["localStorage", "sessionStorage"] as const) {
    try {
      const store = host[kind];
      const snapshot = new Map([libraryKey, editorKey].map(key => [key, store.getItem(key)]));
      if (kind === "localStorage") {
        // A fresh browser can expose a readable but unwritable localStorage.
        // Prefer session storage in that case, but don't hide an existing library.
        if ([...snapshot.values()].every(value => value === null)) {
          const probe = editorKey + ".probe";
          store.setItem(probe, "1");
          store.removeItem(probe);
        }
        const copied: string[] = [];
        for (const [key, value] of snapshot) {
          if (value !== null) continue;
          let legacy: string | null;
          try { legacy = host.sessionStorage.getItem(key); } catch { continue; }
          if (legacy !== null) {
            try {
              store.setItem(key, legacy);
            } catch (error) {
              // Don't let a partial local copy shadow edits made in the fallback.
              for (const copiedKey of copied) {
                if (store.getItem(copiedKey) === snapshot.get(copiedKey)) store.removeItem(copiedKey);
              }
              throw error;
            }
            snapshot.set(key, legacy);
            copied.push(key);
          }
        }
        // Never retire half a session if the second write runs out of space.
        for (const key of copied) {
          try { host.sessionStorage.removeItem(key); } catch { /* Only the local copy is used. */ }
        }
      }
      return {
        scope: kind === "localStorage" ? "local" : "session",
        read: key => snapshot.get(key) ?? null,
        write(key, value) {
          const previous = snapshot.get(key) ?? null;
          if (value === previous) return;
          if (store.getItem(key) !== previous) throw new Error("Otra pestaña modificó estos datos.");
          store.setItem(key, value);
          snapshot.set(key, value);
        },
      };
    } catch {
      // Access to storage can be denied independently for either API.
    }
  }
  return { scope: "unavailable", read: () => null, write() { throw new Error("Almacenamiento no disponible."); } };
}

export type LabTasting = { when: string; food: string; notes: string; repeat: "Sí" | "Con ajustes" | "No" };
export const tastingLimit = 20;

export function readTastings(value: unknown): LabTasting[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is LabTasting =>
    !!row && typeof row.when === "string" && Number.isFinite(Date.parse(row.when)) &&
    typeof row.food === "string" && row.food.length <= 100 &&
    typeof row.notes === "string" && row.notes.length <= 600 &&
    ["Sí", "Con ajustes", "No"].includes(row.repeat)
  ).slice(0, tastingLimit);
}
