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

