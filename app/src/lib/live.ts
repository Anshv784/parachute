// Live SOL from the MagicBlock pricing oracle inside the ER (the exact account the watcher reads).
import { useEffect, useRef, useState } from "react";
import { Connection } from "@solana/web3.js";
import { ER_RPC, ER_SOL_FEED } from "../chain/config";
import { decodeFeed } from "../chain/client";

const conn = new Connection(ER_RPC, "confirmed");
export interface Live { price: number; publishTime: number; prints: number; history: { t: number; p: number }[]; latencyMs: number }

let shared: Live = { price: 0, publishTime: 0, prints: 0, history: [], latencyMs: 0 };
const subs = new Set<(l: Live) => void>();
let running = false;
async function loop() {
  running = true;
  while (subs.size) {
    const t0 = performance.now();
    try {
      const ai = await conn.getAccountInfo(ER_SOL_FEED, "processed");
      if (ai) {
        const f = decodeFeed(ai.data as any);
        const changed = f.price !== shared.price || f.publishTime !== shared.publishTime;
        const history = changed ? [...shared.history, { t: Date.now(), p: f.price }].slice(-600) : shared.history;
        shared = { price: f.price, publishTime: f.publishTime, prints: shared.prints + (changed ? 1 : 0), history, latencyMs: Math.round(performance.now() - t0) };
        subs.forEach((s) => s(shared));
      }
    } catch {
      /* transient */
    }
    await new Promise((r) => setTimeout(r, Math.max(0, 200 - (performance.now() - t0))));
  }
  running = false;
}
export function useLiveSol(): Live {
  const [l, setL] = useState(shared);
  const ref = useRef(setL);
  useEffect(() => {
    const f = (x: Live) => ref.current(x);
    subs.add(f);
    if (!running) loop();
    return () => {
      subs.delete(f);
    };
  }, []);
  return l;
}

// BTC and ETH from the same pricing oracle, polled every 250ms (only while something listens),
// with the same print history SOL keeps, so their charts move live too.
import { ASSETS } from "../chain/config";
const others: Record<number, Live> = {};
const oSubs = new Set<() => void>();
let oRunning = false;
async function oLoop() {
  oRunning = true;
  while (oSubs.size) {
    const t0 = performance.now();
    try {
      const ais = await conn.getMultipleAccountsInfo([ASSETS[1].erFeed, ASSETS[2].erFeed], "processed");
      ais.forEach((ai, i) => {
        if (!ai) return;
        const f = decodeFeed(ai.data as any);
        const prev = others[i + 1] ?? { price: 0, publishTime: 0, prints: 0, history: [], latencyMs: 0 };
        const changed = f.price !== prev.price || f.publishTime !== prev.publishTime;
        others[i + 1] = {
          price: f.price,
          publishTime: f.publishTime,
          prints: prev.prints + (changed ? 1 : 0),
          history: changed ? [...prev.history, { t: Date.now(), p: f.price }].slice(-600) : prev.history,
          latencyMs: Math.round(performance.now() - t0),
        };
      });
      oSubs.forEach((f) => f());
    } catch {
      /* transient */
    }
    await new Promise((r) => setTimeout(r, Math.max(0, 250 - (performance.now() - t0))));
  }
  oRunning = false;
}
const EMPTY: Live = { price: 0, publishTime: 0, prints: 0, history: [], latencyMs: 0 };
/** Live feed of any crash-market asset (0 SOL, 1 BTC, 2 ETH): price plus print history. */
export function useLiveAsset(asset: number): Live {
  const sol = useLiveSol();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!asset) return;
    const f = () => tick((n) => n + 1);
    oSubs.add(f);
    if (!oRunning) oLoop();
    return () => {
      oSubs.delete(f);
    };
  }, [asset]);
  return asset ? others[asset] ?? EMPTY : sol;
}
export const useLivePrice = (asset: number) => useLiveAsset(asset).price;
export const assetPrice = (asset: number) => (asset ? others[asset]?.price ?? 0 : shared.price);
