import { fmtDate, pct } from "@/lib/format";

interface Point {
  date: string;
  value: number;
}

const W = 640;
const H = 210;
const PAD = { l: 44, r: 12, t: 14, b: 30 };

export function TrendChart({ points, baseline }: { points: Point[]; baseline?: number | null }) {
  const maxVal = Math.max(0.05, ...points.map((p) => p.value), baseline ?? 0);
  const top = Math.ceil(maxVal * 1.15 * 20) / 20;
  const innerW = W - PAD.l - PAD.r;
  const x = (i: number) => PAD.l + (points.length === 1 ? innerW / 2 : (i * innerW) / (points.length - 1));
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const ticks = [0, top / 2, top];
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Leftover rate per day from ${fmtDate(first.date)} to ${fmtDate(last.date)}. Latest ${pct(last.value)}.${
        baseline != null ? ` Baseline ${pct(baseline)}.` : ""
      }`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
          <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize={11} className="fill-muted-foreground">
            {pct(t, 0)}
          </text>
        </g>
      ))}

      {baseline != null && (
        <g>
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={y(baseline)}
            y2={y(baseline)}
            className="stroke-muted-foreground"
            strokeWidth={1.5}
            strokeDasharray="5 5"
          />
          <text x={W - PAD.r} y={y(baseline) - 6} textAnchor="end" fontSize={11} className="fill-muted-foreground">
            Baseline {pct(baseline)}
          </text>
        </g>
      )}

      <path d={path} fill="none" className="stroke-primary" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={p.date} cx={x(i)} cy={y(p.value)} r={3.5} className="fill-primary">
          <title>{`${fmtDate(p.date)}: ${pct(p.value)} left over`}</title>
        </circle>
      ))}

      <text x={x(0)} y={H - 8} textAnchor="start" fontSize={11} className="fill-muted-foreground">
        {fmtDate(first.date)}
      </text>
      {points.length > 1 && (
        <text x={x(points.length - 1)} y={H - 8} textAnchor="end" fontSize={11} className="fill-muted-foreground">
          {fmtDate(last.date)}
        </text>
      )}
    </svg>
  );
}