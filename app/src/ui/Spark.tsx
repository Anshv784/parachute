// Minimal SVG sparkline with optional horizontal barrier lines.
export function Spark({ data, w = 320, h = 96, lines = [], pad = 0.002 }: { data: number[]; w?: number; h?: number; lines?: { v: number; label?: string; cls?: string }[]; pad?: number }) {
  if (data.length < 2 || !data.some((v) => v > 0)) return <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} className="spark" />;
  const vals = [...data, ...lines.map((l) => l.v)];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const span = Math.max(hi - lo, Math.abs(hi) * pad, 1e-9);
  lo -= span * 0.08;
  hi += span * 0.08;
  const y = (v: number) => h - ((v - lo) / (hi - lo)) * h;
  const x = (i: number) => (i / (data.length - 1)) * w;
  const d = data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const last = data[data.length - 1];
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="spark">
      <defs>
        <linearGradient id="sparkfill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--canopy)" stopOpacity=".22" />
          <stop offset="1" stopColor="var(--canopy)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {lines.map((l, i) => (
        <line key={i} x1="0" x2={w} y1={y(l.v)} y2={y(l.v)} className={l.cls ?? "spark-line"} vectorEffect="non-scaling-stroke" />
      ))}
      <path d={`${d}L${w},${h}L0,${h}Z`} fill="url(#sparkfill)" />
      <path d={d} fill="none" stroke="var(--canopy)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      <circle cx={w} cy={y(last)} r="3" fill="var(--canopy)" />
    </svg>
  );
}
