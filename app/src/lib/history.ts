// How often SOL actually crashed: over every rolling window in the last ~300 days of Coinbase
// daily candles, did the low reach open × (1 − drop) within the window?
import { useEffect, useState } from "react";

type Day = { t: number; o: number; l: number };
const DAYS: Record<string, Day[]> = {};
const LOADING: Record<string, Promise<Day[]>> = {};
function load(product: string) {
  if (DAYS[product]) return Promise.resolve(DAYS[product]);
  LOADING[product] ??= fetch(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=86400`)
    .then((r) => r.json())
    .then((j: number[][]) => (DAYS[product] = j.map((c) => ({ t: c[0] * 1000, o: c[3], l: c[1] })).reverse()))
    .catch(() => (DAYS[product] = []));
  return LOADING[product];
}

export interface CrashStat { hits: number; total: number; pct: number; since: number }
export function crashRate(dropBps: number, windowDays = 7, product = "SOL-USD"): CrashStat | null {
  const d = DAYS[product] ?? [];
  if (d.length < windowDays + 10) return null;
  let hits = 0, total = 0;
  for (let i = 0; i + windowDays <= d.length; i++) {
    const line = d[i].o * (1 - dropBps / 10_000);
    let low = Infinity;
    for (let k = i; k < i + windowDays; k++) low = Math.min(low, d[k].l);
    total++;
    if (low <= line) hits++;
  }
  return { hits, total, pct: (hits / total) * 100, since: d[0].t };
}

export function useCrashRate(dropBps: number, windowDays = 7, product = "SOL-USD") {
  const [, setN] = useState(0);
  useEffect(() => {
    load(product).then(() => setN((n) => n + 1));
  }, [product]);
  return crashRate(dropBps, windowDays, product);
}
