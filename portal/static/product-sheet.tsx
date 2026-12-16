import { useEffect, useRef, useState } from "react";
import PrintableSheet, { type SheetPosition } from "./printable-sheet";
import SheetAction from "./sheet-action";
import SheetMark from "./sheet-mark";
import { productionProducts } from "../data/production-products";
import { contributionLabels, productProfiles, tasteNames } from "./product-profiles";
import Image from "./image";
import { productSheetUrl, productStoreUrl } from "./store-links";
import { QUICK_COOKS } from "../data/quick-cooks";
import "./product-sheet.css";

type Product = typeof productionProducts[number];
function radarPoint(index: number, radius: number) {
  const angle = -Math.PI / 2 + index * 2 * Math.PI / 5;
  return { x: 200 + Math.cos(angle) * radius, y: 180 + Math.sin(angle) * radius };
}
function radarPolygon(values: readonly number[]) {
  return values.map((value, index) => {
    const point = radarPoint(index, value * 60);
    return `${point.x},${point.y}`;
  }).join(" ");
}
export default function ProductSheet({ product, onClose, onBack, backLabel = "Volver a la receta", onOpenRecipe, restore, returnFocus }: {
  product: Product;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  onOpenRecipe: (id: number, scrollTop: number) => void;
  restore?: SheetPosition;
  returnFocus?: HTMLElement | null;
}) {
  const profile = productProfiles[product.details.productCode];
  const recipesWithProduct = QUICK_COOKS.filter(cook => cook.productCode === product.details.productCode);
  const [share, setShare] = useState<"copied" | "select" | undefined>();
  const shareField = useRef<HTMLInputElement>(null);
  const link = productSheetUrl(product.details.productCode, window.location.href);
  useEffect(() => {
    if (share === "select") {
      shareField.current?.focus();
      shareField.current?.select();
    }
  }, [share]);
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setShare("copied"); }
    catch { setShare("select"); }
  }
  return (
    <PrintableSheet titleId="product-sheet-title" closeLabel="Cerrar ficha de producto" onClose={onClose}
      back={onBack && { label: backLabel, onClick: onBack }} restore={restore} returnFocus={returnFocus}>
      <div className="product-sheet-intro">
        <Image src={product.details.image} alt={product.details.imageAlt} width={480} height={400} />
        <div>
          <SheetMark />
          <p className="section-index">{product.details.productCode} · {product.details.netContent}</p>
          <h2 id="product-sheet-title">{product.name}</h2>
          <strong>{new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(product.price)} MXN</strong>
          <p className="product-store-action"><a className="button button-primary action-red" href={productStoreUrl(product.details.productCode)}>Comprar en la tienda ↗</a><small>Consulta precio, disponibilidad y envío en Tiendanube.</small></p>
          <p><strong>Ingredientes:</strong> {product.details.components.map(component => component.nombre).join(", ")}.</p>
          <div className="product-share hide-in-print">
            <button type="button" className="product-share-button" onClick={() => void copyLink()}>Copiar enlace a esta ficha</button>
            <p role="status">{share === "copied" ? "Enlace copiado." : share === "select" ? "Selecciona el enlace y cópialo." : ""}</p>
            {share === "select" && <label>Enlace de la ficha<input ref={shareField} value={link} readOnly /></label>}
          </div>
        </div>
      </div>
      <div className="product-sheet-body">
        {recipesWithProduct.length > 0 && <section className="connected-context hide-in-print" aria-label="Recetas con este sazonador">
          <h3>Recetas con este sazonador</h3>
          <div className="connected-actions">
            {recipesWithProduct.map(cook => <SheetAction key={cook.id} className="action-neutral"
              data-product-recipe={cook.recipeId} onClick={event => onOpenRecipe(cook.recipeId, event.currentTarget.closest("dialog")?.scrollTop ?? 0)}>{cook.label}</SheetAction>)}
          </div>
        </section>}
        <section className="taste-chart" aria-labelledby="taste-chart-title">
          <h3 id="taste-chart-title">¿Qué sabores esperar?</h3>
          <p>{profile.expected}</p>
          <p>Balance cualitativo de los cinco sabores, no una medición del producto ni una escala de porcentajes.</p>
          <svg className="taste-radar" viewBox="0 0 400 360" aria-hidden="true" focusable="false">
            {[.5, 1, 1.5, 2].map(level => <polygon key={level} points={radarPolygon(Array(5).fill(level))} className="radar-grid" />)}
            {tasteNames.map((taste, index) => {
              const edge = radarPoint(index, 120);
              const label = radarPoint(index, 152);
              return <g key={taste}>
                <line x1="200" y1="180" x2={edge.x} y2={edge.y} className="radar-grid" />
                <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle">{taste}</text>
              </g>;
            })}
            <polygon points={radarPolygon(profile.tastes)} className="radar-profile" />
            {profile.tastes.map((value, index) => {
              const point = radarPoint(index, value * 60);
              return <circle key={tasteNames[index]} cx={point.x} cy={point.y} r="4" className="radar-point" />;
            })}
          </svg>
          <ul role="list" aria-label="Aportes de sabor estimados">
            {tasteNames.map((taste, index) => <li key={taste}>
              <strong>{taste}</strong>
              <span>{contributionLabels[profile.tastes[index]]}</span>
            </li>)}
          </ul>
          <small>Picor, aroma tostado y astringencia no son ejes de la gráfica. Un aporte menor no implica ausencia química.</small>
        </section>
        <section><h3>¿Con qué combinarlo?</h3>
          <ul className="product-pairings">{profile.pairings.map(pairing => <li key={pairing.food}><strong>{pairing.food}</strong><p>{pairing.reason}</p></li>)}</ul>
        </section>
        <section><h3>Al llevarlo al fuego</h3><p>{profile.cooking}</p>
          <small>El peso neto es el contenido del frasco, no una dosis. El rendimiento por tanda todavía no está medido.</small>
        </section>
        <details><summary>Cómo construimos esta ficha</summary>
          <p>{profile.rationale}</p>
          <p>Interpretación de la etiqueta y de las fichas del laboratorio Lumbre. La dosis, el alimento y la cocción cambian el resultado; la gráfica no fija un rango ideal.</p>
          <p>Referencia complementaria: <a href="https://www.umamiinfo.com/what/tasting/make-use.html" target="_blank" rel="noreferrer">Centro de Información Umami: shiitake y compuestos del sabor umami</a>.</p>
        </details>
      </div>
    </PrintableSheet>
  );
}
