import { QUICK_COOKS } from "../data/quick-cooks";

export default function LabHeading() {
  return <div>
    <p className="section-index">03 — Laboratorio</p>
    <h2 id="lab-title">Diseña tu sazonador.</h2>
    <p className="lab-lead">Elige una de las {QUICK_COOKS.length} recetas o empieza desde cero. Ajusta el sabor y el Laboratorio reparte los 100 g.</p>
  </div>;
}
