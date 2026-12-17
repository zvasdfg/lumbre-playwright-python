import { useEffect, useRef, useState } from "react";
import PrintableSheet, { type SheetPosition } from "./printable-sheet";
import SheetAction from "./sheet-action";
import SheetMark from "./sheet-mark";
import { productionProducts } from "../data/production-products";
import { productIngredients, productProfiles } from "./product-profiles";
import IngredientBalances from "./ingredient-balances";
import Image from "./image";
import { productSheetUrl, productStoreUrl } from "./store-links";
import { QUICK_COOKS } from "../data/quick-cooks";
import "./product-sheet.css";

type Product = typeof productionProducts[number];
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
          <p>Es una guía de los ingredientes declarados, no una medición del producto. Las proporciones de la fórmula no son públicas.</p>
          <IngredientBalances profiles={product.details.components.map(item => productIngredients.get(item.id))} />
          <small>El borde indica que al menos un ingrediente destaca en ese rasgo. No representa su cantidad en el frasco.</small>
        </section>
        <section><h3>¿Con qué combinarlo?</h3>
          <ul className="product-pairings">{profile.pairings.map(pairing => <li key={pairing.food}><strong>{pairing.food}</strong><p>{pairing.reason}</p></li>)}</ul>
        </section>
        <section><h3>Al llevarlo al fuego</h3><p>{profile.cooking}</p>
          <small>El peso neto es el contenido del frasco, no una dosis. El rendimiento por tanda todavía no está medido.</small>
        </section>
        <details><summary>Cómo construimos esta ficha</summary>
          <p>{profile.rationale}</p>
          <p>Para cada rasgo tomamos la nota más alta de los ingredientes en el catálogo de Lumbre. Desde 4 de 5 la marcamos como destacada. En picor y aromas, una nota de 1 o menos queda en el centro. La dosis, el alimento y la cocción cambian el resultado.</p>
          <p>Referencia complementaria: <a href="https://www.umamiinfo.com/what/tasting/make-use.html" target="_blank" rel="noreferrer">Centro de Información Umami: shiitake y compuestos del sabor umami</a>.</p>
        </details>
      </div>
    </PrintableSheet>
  );
}
