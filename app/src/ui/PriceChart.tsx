// SOL chart: Coinbase candles at any timeframe joined to the live oracle feed,
// with horizontal lines for entries, liquidations and crash-market barriers.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLiveAsset, useLiveSol } from "../lib/live";
const ASSET_IDX: Record<string, number> = { "SOL-USD": 0, "BTC-USD": 1, "ETH-USD": 2 };

export interface Level { price: number; label: string; kind: "entry" | "liq" | "barrier" | "cover" }
const KIND_COLOR: Record<Level["kind"], string> = { entry: "var(--text)", liq: "var(--neg)", barrier: "var(--warn)", cover: "var(--pos)" };

let candles: { t: number; p: number }[] = [];
let fetchedAt = 0;
async function loadCandles() {
  if (Date.now() - fetchedAt < 55_000 && candles.length) return candles;
  fetchedAt = Date.now();
  try {
    const r = await fetch("https://api.exchange.coinbase.com/products/SOL-USD/candles?granularity=60");
    const j: number[][] = await r.json();
    candles = j.slice(0, 90).map((c) => ({ t: c[0] * 1000, p: c[4] })).reverse();
  } catch {
    /* live feed alone is fine */
  }
  return candles;
}

/** An hour and a half of SOL: 1-minute closes joined to the live oracle prints. */
export function useSolSeries() {
  const live = useLiveSol();
  const [ctx, setCtx] = useState(candles);
  useEffect(() => {
    loadCandles().then(setCtx);
    const t = setInterval(() => loadCandles().then(setCtx), 60_000);
    return () => clearInterval(t);
  }, []);
  return useMemo(() => {
    const lastCtx = ctx.length ? ctx[ctx.length - 1].t : 0;
    return [...ctx, ...live.history.filter((h) => h.t > lastCtx)];
  }, [ctx, live.history]);
}

/** 1-minute closes for any Coinbase product (SOL also gets the live oracle prints). */
export function useAssetSeries(product: string) {
  const sol = useSolSeries();
  const [bars, setBars] = useState<Bar[]>([]);
  useEffect(() => {
    if (product === "SOL-USD") return;
    let on = true;
    loadBars(60, product).then((b) => on && setBars(b));
    return () => {
      on = false;
    };
  }, [product]);
  const live = useLiveAsset(ASSET_IDX[product] ?? 0);
  return useMemo(() => {
    if (product === "SOL-USD") return sol;
    const last = bars.length ? bars[bars.length - 1].t : 0;
    return [...bars.map((b) => ({ t: b.t, p: b.c })), ...live.history.filter((h) => h.t > last)];
  }, [product, sol, bars, live.history]);
}

export type ChartMode = "candles" | "line" | "area";
export const GRANS: { k: string; s: number }[] = [
  { k: "1m", s: 60 }, { k: "5m", s: 300 }, { k: "15m", s: 900 }, { k: "1H", s: 3600 }, { k: "6H", s: 21600 }, { k: "1D", s: 86400 },
];
type Bar = { t: number; o: number; h: number; l: number; c: number; v: number };
const barCache: Record<string, { at: number; bars: Bar[] }> = {};
async function loadBars(gran: number, product = "SOL-USD"): Promise<Bar[]> {
  const key = `${product}:${gran}`;
  const c = barCache[key];
  if (c && Date.now() - c.at < 55_000) return c.bars;
  try {
    const r = await fetch(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=${gran}`);
    const j: number[][] = await r.json();
    const bars = j.slice(0, 120).map((x) => ({ t: x[0] * 1000, l: x[1], h: x[2], o: x[3], c: x[4], v: x[5] })).reverse();
    barCache[key] = { at: Date.now(), bars };
    return bars;
  } catch {
    return c?.bars ?? [];
  }
}

export function PriceChart({ levels = [], height = 340, mode = "area", gran = 60, product = "SOL-USD" }: { levels?: Level[]; height?: number; mode?: ChartMode; gran?: number; product?: string }) {
  const live = useLiveAsset(ASSET_IDX[product] ?? 0);
  const [bars, setBars] = useState<Bar[]>(barCache[`${product}:${gran}`]?.bars ?? []);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    setBars(barCache[`${product}:${gran}`]?.bars ?? []);
    const go = () => loadBars(gran, product).then((b) => on && setBars(b));
    go();
    const t = setInterval(go, 60_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [gran, product]);
  useLayoutEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  // fold the live oracle prints into the last bars
  const data = useMemo(() => {
    const out = bars.map((b) => ({ ...b }));
    const g = gran * 1000;
    for (const h of live.history) {
      const last = out[out.length - 1];
      if (!last || h.t < last.t) continue;
      if (h.t < last.t + g) (last.c = h.p), (last.h = Math.max(last.h, h.p)), (last.l = Math.min(last.l, h.p));
      else out.push({ t: Math.floor(h.t / g) * g, o: last.c, h: Math.max(last.c, h.p), l: Math.min(last.c, h.p), c: h.p, v: 0 });
    }
    if (!out.length && live.history.length > 1) return live.history.map((h) => ({ t: h.t, o: h.p, h: h.p, l: h.p, c: h.p, v: 0 }));
    return out;
  }, [bars, live.history, gran]);
  if (data.length < 2) return <div ref={box} className="chart skeleton" style={{ height }} />;

  const padR = 92, padT = 16, padB = 26;
  const volH = mode === "candles" ? (height - padT - padB) * 0.16 : 0;
  const plotB = height - padB - volH;
  let lo = Math.min(...data.map((b) => (mode === "candles" ? b.l : b.c))), hi = Math.max(...data.map((b) => (mode === "candles" ? b.h : b.c)));
  const near = levels.filter((l) => l.price > lo * 0.94 && l.price < hi * 1.06);
  for (const l of near) (lo = Math.min(lo, l.price)), (hi = Math.max(hi, l.price));
  const span = Math.max(hi - lo, hi * 0.002);
  lo -= span * 0.08;
  hi += span * 0.08;
  const n = data.length;
  const cw = (w - padR) / n;
  const X = (i: number) => (i + 0.5) * cw;
  const Y = (p: number) => padT + (1 - (p - lo) / (hi - lo)) * (plotB - padT);
  const vmax = Math.max(1, ...data.map((b) => b.v));
  const d = data.map((b, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(b.c).toFixed(1)}`).join("");
  const last = data[n - 1];
  const far = levels.filter((l) => !near.includes(l));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + (hi - lo) * f);
  const hb = hover != null ? data[hover] : last;
  const fmtT = (t: number) => new Date(t).toLocaleString("en-US", gran >= 86400 ? { month: "short", day: "numeric" } : gran >= 3600 ? { month: "short", day: "numeric", hour: "numeric" } : { hour: "2-digit", minute: "2-digit", hour12: false });
  const xt = n > 12 ? [...new Set([0.1, 0.3, 0.5, 0.7, 0.9].map((f) => Math.floor(f * (n - 1))))] : [];
  return (
    <div ref={box} className="chart">
      <div className="ohlc mono">
        <span>O <b>{hb.o.toFixed(3)}</b></span><span>H <b>{hb.h.toFixed(3)}</b></span><span>L <b>{hb.l.toFixed(3)}</b></span><span>C <b className={hb.c >= hb.o ? "pos" : "neg"}>{hb.c.toFixed(3)}</b></span>
        {hb.v > 0 && <span>Vol <b>{hb.v.toLocaleString(undefined, { maximumFractionDigits: 0 })}</b></span>}
      </div>
      <svg width={w} height={height} role="img" aria-label={`SOL price ${last.c.toFixed(3)}`}
        onMouseMove={(e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; const i = Math.floor(x / cw); setHover(i >= 0 && i < n ? i : null); }}
        onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="pcfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ff5b24" stopOpacity="0.2" />
            <stop offset="1" stopColor="#ff5b24" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((p, i) => (
          <g key={i}>
            <line x1={0} x2={w - padR} y1={Y(p)} y2={Y(p)} className="grid" />
            <text x={w - padR + 8} y={Y(p) + 4} className="axis">{p.toFixed(2)}</text>
          </g>
        ))}
        {xt.map((i) => <text key={"x" + data[i].t} x={X(i)} y={height - 8} className="axis" textAnchor="middle">{fmtT(data[i].t)}</text>)}
        {mode === "candles" ? (
          data.map((b, i) => {
            const up = b.c >= b.o;
            const col = up ? "var(--pos)" : "var(--neg)";
            const bw = Math.max(1, cw * 0.62);
            return (
              <g key={i} opacity={hover == null || hover === i ? 1 : 0.75}>
                {b.v > 0 && <rect x={X(i) - bw / 2} y={height - padB - (b.v / vmax) * volH} width={bw} height={(b.v / vmax) * volH} fill={col} opacity={0.25} />}
                <line x1={X(i)} x2={X(i)} y1={Y(b.h)} y2={Y(b.l)} stroke={col} strokeWidth={1} />
                <rect x={X(i) - bw / 2} y={Y(Math.max(b.o, b.c))} width={bw} height={Math.max(1, Math.abs(Y(b.o) - Y(b.c)))} fill={col} />
              </g>
            );
          })
        ) : (
          <>
            {mode === "area" && <path d={`${d}L${X(n - 1)},${plotB}L${X(0)},${plotB}Z`} fill="url(#pcfill)" />}
            <path d={d} className="pline" />
          </>
        )}
        {hover != null && <line x1={X(hover)} x2={X(hover)} y1={padT} y2={height - padB} className="xhair" />}
        {near.map((l, i) => (
          <g key={i}>
            <line x1={0} x2={w - padR} y1={Y(l.price)} y2={Y(l.price)} stroke={KIND_COLOR[l.kind]} strokeDasharray={l.kind === "entry" ? "0" : "5 5"} strokeOpacity={0.75} />
            <rect x={w - padR + 2} y={Y(l.price) - 10} width={padR - 4} height={20} rx={3} fill={KIND_COLOR[l.kind]} opacity={0.16} />
            <text x={w - padR + 8} y={Y(l.price) + 4} className="lvl" fill={KIND_COLOR[l.kind]}>{l.price.toFixed(2)}</text>
            <text x={8} y={Y(l.price) - 6} className="lvl-name" fill={KIND_COLOR[l.kind]}>{l.label}</text>
          </g>
        ))}
        <line x1={0} x2={w - padR} y1={Y(last.c)} y2={Y(last.c)} stroke="var(--canopy)" strokeDasharray="2 4" strokeOpacity={0.6} />
        {mode !== "candles" && <circle cx={X(n - 1)} cy={Y(last.c)} r={4} fill="var(--canopy)" />}
        <rect x={w - padR + 2} y={Y(last.c) - 11} width={padR - 4} height={22} rx={3} fill="var(--canopy)" />
        <text x={w - padR + 8} y={Y(last.c) + 4} className="lvl" fill="#160802">{last.c.toFixed(3)}</text>
      </svg>
      {far.length > 0 && (
        <div className="chart-far">
          {far.map((l, i) => (
            <span key={i} style={{ color: KIND_COLOR[l.kind] }}>
              {l.price < last.c ? "↓" : "↑"} {l.label} {l.price.toFixed(2)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** A toolbar (timeframes + chart type) above a PriceChart. */
export function ChartBox({ levels, height = 380, initial = "candles" as ChartMode, product = "SOL-USD" }: { levels?: Level[]; height?: number; initial?: ChartMode; product?: string }) {
  const [mode, setMode] = useState<ChartMode>(initial);
  const [gran, setGran] = useState(300);
  return (
    <>
      <div className="ctool">
        {GRANS.map((g) => <button key={g.k} className={gran === g.s ? "on" : ""} onClick={() => setGran(g.s)}>{g.k}</button>)}
        <span className="ctool-sep" />
        {(["candles", "line", "area"] as ChartMode[]).map((m) => <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>)}
      </div>
      <PriceChart levels={levels} height={height} mode={mode} gran={gran} product={product} />
    </>
  );
}
