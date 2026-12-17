import { useId, useLayoutEffect, useRef, useState } from "react";
import type { sensoryProfile } from "./lab-sensory";
import "./lab-live-radar.css";

type Profile = ReturnType<typeof sensoryProfile>;
type Scores = Profile[number]["score"][];
type Props = { rows: Profile; original: Profile; activeAxis?: string; group: string; relative?: boolean };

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
        return p && next && <line key={i} x1={p[0]} y1={p[1]} x2={next[0]} y2={next[1]} />;
      })}
    {!reference && points.map((p, i) => p && i !== active &&
      <circle key={i} cx={p[0]} cy={p[1]} r="2.7" />)}
    {selected && <circle className="live-selected" cx={selected[0]} cy={selected[1]} r={reference ? 5.8 : 4.5} />}
  </g>;
}

export default function LabLiveRadar({ rows, original, activeAxis, group, relative }: Props) {
  const id = useId();
  const active = rows.findIndex(row => row.axis === activeAxis);
  // The rings always mark whole steps. Only the editor uses the feasible
  // level; printed and stored profiles retain the absolute weighted score.
  const values = [...original, ...rows].map(row => row.score);
  const limit = 5;
  const scores = useLiveScores(values.map(value => value === null ? null : value / limit));
  const selection = active >= 0 ? ` · ${rows[active].label} seleccionado` : "";
  const description = rows.map(({ label, score }, i) =>
    original === rows ? `${label}: ${score ?? "sin dato"}` : `${label}: original ${original[i].score ?? "sin dato"}, propuesta ${score ?? "sin dato"}`).join(". ");
  return <svg className="lab-live-radar" viewBox="0 0 324 234" width="324" height="234"
    data-group={group} data-limit={limit} role="img" aria-describedby={id + "-values"}
    aria-label={`${group} · ${relative ? 'Nivel de ajuste' : 'Perfil sensorial'} de 0 a 5${selection}`}>
    <desc id={id + "-values"}>{description}</desc>
    {rings.map((points, i) => <polygon key={i} className="live-ring" points={points} />)}
    {rows.map(({ axis, label }, i) => {
      const { x, y } = spokes[i];
      return <g key={axis} className={i === active ? "live-axis is-active" : "live-axis"}>
        <line x1={cx} y1={cy} x2={cx + x} y2={cy + y} />
        <text data-axis={axis} x={labels[i][0]} y={labels[i][1]}
          textAnchor="middle" dominantBaseline="central">{label}</text>
      </g>;
    })}
    <text className="live-scale" x="316" y="13" textAnchor="end" dominantBaseline="central">{relative ? "Nivel" : "Perfil"} 0–{limit}</text>
    {original !== rows && <Trace scores={scores.slice(0, rows.length)} active={active} reference />}
    <Trace scores={scores.slice(rows.length)} active={active} />
  </svg>;
}
