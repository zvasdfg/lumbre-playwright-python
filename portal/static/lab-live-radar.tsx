import { useId, useLayoutEffect, useRef, useState } from "react";
import type { sensoryProfile } from "./lab-sensory";
import { contributionLabels, type ingredientContributions } from "./ingredient-contributions";
import "./lab-live-radar.css";

type Profile = ReturnType<typeof sensoryProfile>;
type Scores = Profile[number]["score"][];
type DragEvent = React.PointerEvent<SVGLineElement | SVGCircleElement>;
type Props = {
  contributions?: ReturnType<typeof ingredientContributions>[number]["rows"];
  baseline?: Profile;
  onAdjust?: (axis: string, value: number) => void;
  blocked?: (axis: string) => boolean;
  rows: Profile; original: Profile; activeAxis?: string; group: string; relative?: boolean; goals?: boolean };

const cx = 162, cy = 126, radius = 95;
const levels = [1, 2, 3, 4, 5];
const spokes = levels.map((_, i) => {
  const angle = i * 2 * Math.PI / levels.length;
  return { x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius };
});
function point(i: number, fraction: number) {
  return [cx + spokes[i].x * fraction, cy + spokes[i].y * fraction];
}
const rings = levels.map(level => spokes.map((_, i) => point(i, level / levels.length).join(",")).join(" "));
const contributionRings = [spokes.map((_, i) => point(i, .5).join(",")).join(" "), rings[4]];
// Place the long side labels above the two shoulders instead of squeezing the
// chart horizontally. The reserved margin also fits “Ahumado” and “Terroso”.
const labels = [[cx, 12], [282, 72], [220, 220], [104, 220], [42, 72]];

// A new drag retargets the animation already in flight.
function useLiveScores(target: Scores) {
  const [scores, setScores] = useState(target);
  const motion = useRef({ current: scores, target: scores, frame: 0, time: 0 });
  useLayoutEffect(() => {
    const state = motion.current;
    return () => { cancelAnimationFrame(state.frame); state.frame = 0; };
  }, []);
  useLayoutEffect(() => {
    const state = motion.current;
    state.target = target;
    if (state.frame || state.target.every((score, i) => score === state.current[i])) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function tick(now: number) {
      const progress = reduced.matches ? 1 : 1 - Math.exp(-Math.max(0, now - state.time) / 32);
      state.time = now;
      let moving = false;
      state.current = state.target.map((to, i) => {
        const from = state.current[i];
        if (from === null || to === null || progress === 1 || Math.abs(to - from) < .001) return to;
        moving = true;
        return from + (to - from) * progress;
      });
      setScores(state.current);
      state.frame = moving ? requestAnimationFrame(tick) : 0;
    }
    state.time = performance.now();
    if (reduced.matches) tick(state.time);
    else state.frame = requestAnimationFrame(tick);
  }, [target]);
  return scores;
}

function Trace({ scores, active, reference = false }: { scores: Scores; active: number; reference?: boolean }) {
  const points = scores.map((score, i) => score === null ? null : point(i, score));
  const selected = points[active];
  return <g className={reference ? "live-reference" : "live-proposal"}>
    {points.every(p => p !== null)
      ? <polygon data-proposal={reference ? undefined : "true"} points={points.map(p => p.join(",")).join(" ")} />
      : points.map((p, i) => {
        // Unknown is not zero: only join adjacent measured points.
        const next = points[(i + 1) % points.length];
        if (!p) return null;
        if (next) return <line key={i} x1={p[0]} y1={p[1]} x2={next[0]} y2={next[1]} />;
        return !reference && !points[(i + points.length - 1) % points.length]
          ? <line key={i} x1={cx} y1={cy} x2={p[0]} y2={p[1]} /> : null;
      })}
    {!reference && points.map((p, i) => p && i !== active &&
      <circle key={i} cx={p[0]} cy={p[1]} r="2.7" />)}
    {selected && <circle className="live-selected" cx={selected[0]} cy={selected[1]} r={reference ? 5.8 : 4.5} />}
  </g>;
}

export default function LabLiveRadar({ rows, original, activeAxis, group, relative, goals, onAdjust, blocked, baseline, contributions }: Props) {
  const id = useId();
  const drag = useRef<{ pointerId: number; toLocal: DOMMatrix; startY: number; axis?: number } | null>(null);
  function begin(event: DragEvent, axis?: number) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const matrix = event.currentTarget.ownerSVGElement?.getScreenCTM();
    if (!matrix) return;
    // Live hints and the mix preview can reflow the page. All samples in
    // this gesture must use the same center and scale as the initial hit.
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, toLocal: matrix.inverse(), startY: event.clientY, axis };
    if (axis !== undefined) adjust(event);
  }
  function adjust(event: DragEvent) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId || !onAdjust) return;
    // A mouse reporting whole pixels identifies a cell, not its top-left corner.
    // Fractional scroll can offset every Y sample by the same fraction in Firefox.
    // Center those cells before projecting; preserve subpixel and touch samples.
    const dy = event.clientY - gesture.startY;
    const coarse = event.pointerType === "mouse" && Number.isInteger(event.clientX)
      && Math.abs(dy - Math.round(dy)) < 0.001;
    const cursor = coarse
      ? new DOMPoint(event.clientX + 0.5, Math.round(event.clientY) + 0.5)
      : new DOMPoint(event.clientX, event.clientY);
    const local = cursor.matrixTransform(gesture.toLocal);
    let index = gesture.axis;
    if (index === undefined) {
      // A drag starting at zero has no direction yet. Once it leaves
      // the dead zone, lock to the nearest spoke until pointer release.
      const dx = local.x - cx, dy = local.y - cy;
      if (Math.hypot(dx, dy) < 6) return;
      const dots = spokes.map(s => s.x * dx + s.y * dy);
      index = gesture.axis = dots.indexOf(Math.max(...dots));
    }
    if (blocked?.(rows[index].axis)) return;
    const spoke = spokes[index];
    const fraction = ((local.x - cx) * spoke.x + (local.y - cy) * spoke.y) / (radius * radius);
    onAdjust(rows[index].axis, Math.max(0, Math.min(50, Math.round(fraction * 50))) / 10);
  }
  function cancel(event: DragEvent) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  }
  const handlers = {
    onPointerMove: adjust,
    onPointerUp(event: DragEvent) {
      // A fast touch release may be the only sample at the final position.
      adjust(event);
      cancel(event);
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
  };
  const active = rows.findIndex(row => row.axis === activeAxis);
  // The ingredient tiers are not scores. Keep the animated weight trace
  // separate so switching views never interpolates between unlike scales.
  const levelsByAxis = contributions && new Map(contributions.map(row => [row.axis, row.level]));
  const showMix = !!goals && original.some(row => row.score !== null);
  const mixTrace = showMix || !!baseline;
  const main = mixTrace ? original : rows;
  const reference = baseline ?? original;
  const limit = 5;
  const normalized = (row: Profile[number]) => row.score === null ? null : row.score / limit;
  const weightedScores = useLiveScores(main.map(normalized));
  const scores = levelsByAxis ? main.map(row => {
    const level = levelsByAxis.get(row.axis);
    return level == null ? null : level / 2;
  }) : weightedScores;
  const comparison = useLiveScores(reference.map(normalized));
  const targets = useLiveScores(rows.map(normalized));
  const selection = active >= 0 ? ` · ${rows[active].label} seleccionado` : "";
  const reading = contributions ? "Aporte por ingrediente" : showMix ? "Mezcla por peso y objetivos de 0 a 5"
    : (goals ? "Objetivo" : relative ? "Nivel de ajuste" : "Perfil sensorial") + " de 0 a 5";
  const hasReference = !!baseline || original !== rows && original.some(row => row.score !== null);
  const description = rows.map(({ label, score }, i) => {
    const level = levelsByAxis?.get(rows[i].axis);
    if (goals) return `${label}: ${score === null ? "sin preferencia" : "objetivo " + score}` +
      (baseline ? ", base original " + baseline[i].score : "") +
      (hasReference ? `, mezcla por peso ${original[i].score ?? "sin dato"}` : "") +
      (level == null ? "" : ", " + contributionLabels[level]);
    return original === rows ? `${label}: ${score ?? "sin dato"}` : `${label}: original ${original[i].score ?? "sin dato"}, propuesta ${score ?? "sin dato"}`;
  }).join(". ");
  return <svg className="lab-live-radar" viewBox="0 0 324 234" width="324" height="234"
    data-group={group} data-limit={contributions ? undefined : limit} role="img" aria-describedby={id + "-values"}
    data-view={contributions ? "contributions" : showMix ? "weight" : undefined}
    aria-label={`${group} · ${reading}${selection}`}>
    <desc id={id + "-values"}>{description}</desc>
    {(contributions ? contributionRings : rings).map((points, i) => <polygon key={i} className="live-ring" points={points} />)}
    {rows.map(({ axis, label }, i) => {
      const { x, y } = spokes[i];
      return <g key={axis} className={i === active ? "live-axis is-active" : "live-axis"}>
        <line x1={cx} y1={cy} x2={cx + x} y2={cy + y} />
        <text data-axis={axis} x={labels[i][0]} y={labels[i][1]}
          textAnchor="middle" dominantBaseline="central">{label}</text>
      </g>;
    })}
    {!contributions && <text className="live-scale" x="316" y="13" textAnchor="end" dominantBaseline="central">{goals ? "Escala" : relative ? "Nivel" : "Perfil"} 0–{limit}</text>}
    {hasReference && !mixTrace && <Trace scores={comparison} active={active} reference />}
    <Trace scores={scores} active={active} />
    {baseline && !contributions && <g className="live-baseline">
      <Trace scores={comparison} active={-1} reference />
    </g>}
    {showMix && !contributions && targets.map((target, i) => {
      if (target === null || rows[i].score === null || blocked?.(rows[i].axis)) return null;
      const [x, y] = point(i, target);
      return <circle key={rows[i].axis} className="live-goal" data-target={rows[i].axis} cx={x} cy={y} r="6" />;
    })}
    {onAdjust && <circle className="live-handle" cx={cx} cy={cy} r={21} fill="transparent"
      aria-hidden="true" onPointerDown={event => begin(event)} {...handlers} />}
    {onAdjust && rows.map(({ axis }, i) => {
      if (blocked?.(axis)) return null;
      const { x, y } = spokes[i];
      return <line key={axis} className="live-handle" data-spoke={axis} aria-hidden="true"
        x1={cx + x * .2} y1={cy + y * .2} x2={cx + x} y2={cy + y}
        stroke="transparent" strokeWidth="30" pointerEvents="stroke"
        onPointerDown={event => begin(event, i)} {...handlers} />;
    })}
  </svg>;
}
