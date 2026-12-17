import { contributionLabels, ingredientContributions, type IngredientProfile } from "./ingredient-contributions";
import "./ingredient-balances.css";

const cx = 162, cy = 126;
const labels = [[cx, 12], [282, 72], [220, 220], [104, 220], [42, 72]];
function point(i: number, level: number) {
  const angle = i * 2 * Math.PI / labels.length;
  return [cx + Math.sin(angle) * 47.5 * level, cy - Math.cos(angle) * 47.5 * level];
}
const rings = [1, 2].map(level => labels.map((_, i) => point(i, level).join(",")).join(" "));

export default function IngredientBalances({ profiles }: { profiles: IngredientProfile[] }) {
  return <div className="product-balances">
    {ingredientContributions(profiles).map(({ title, list, rows }) => {
      const points = rows.map(({ level }, i) => level === null ? null : point(i, level));
      return <div key={title}>
        <h4>{title}</h4>
        <svg className="taste-radar" viewBox="0 0 324 234" data-group={title} aria-hidden="true" focusable="false">
          {rings.map(ring => <polygon key={ring} points={ring} className="radar-grid" />)}
          {rows.map(({ axis, label }, i) => {
            const [x, y] = point(i, 2);
            return <g key={axis}>
              <line x1={cx} y1={cy} x2={x} y2={y} className="radar-grid" />
              <text data-axis={axis} x={labels[i][0]} y={labels[i][1]} textAnchor="middle" dominantBaseline="central">{label}</text>
            </g>;
          })}
          {points.every(p => p !== null) && <polygon points={points.map(p => p.join(",")).join(" ")} className="radar-profile" />}
          {points.map((p, i) => p && <circle key={rows[i].axis} cx={p[0]} cy={p[1]} r="3.7" className="radar-point" />)}
        </svg>
        <ul role="list" aria-label={list}>
          {rows.map(({ axis, label, level }) => <li key={axis}>
            <strong>{label}</strong><span>{level === null ? "Sin dato" : contributionLabels[level]}</span>
          </li>)}
        </ul>
      </div>;
    })}
  </div>;
}
