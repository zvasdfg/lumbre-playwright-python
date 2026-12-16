// The ink version is a real, eagerly loaded image: it also prints with
// background graphics disabled. A preview replaces it only on screen.
export default function SheetMark({ preview = false }: { preview?: boolean }) {
  return <>
    {preview && <img className="hide-in-print" src="/brand/lumbre-mark-header.png" width="64" height="65" alt="Lumbre" />}
    <img className="sheet-mark" src="/brand/lumbre-mark-black.png" width="64" height="65" alt="Lumbre" />
  </>;
}
