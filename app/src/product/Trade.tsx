// SOL-PERP, traded in the same Ephemeral Rollup as the crash markets, off the same 100ms oracle,
// against the same LP pool. Longs can pack a parachute: YES on a crash market whose barrier sits
// above their liquidation price, bought in the same rollup transaction.
import { useEffect, useMemo, useState } from "react";
import { PERP, SIDE_LONG, SIDE_SHORT, fundingRates, liqPrice, traderFunding, traderPnl, type Series, type Trader } from "../chain/client";
import { SALES_CLOSE_SECS } from "../chain/config";
import { premiumFor, quoteBps, touchFairBps } from "../lib/math";
import { countdown, toUnits, usd, usdc, usdShort } from "../lib/format";
import { useLiveSol } from "../lib/live";
import { link } from "../lib/router";
import { ChartBox, type Level } from "../ui/PriceChart";
import { changeMargin, closePerp, msg, openPerp, setOrders, type Step } from "./actions";
import { get, openConnect, setPrefill, spendable, toast, useApp } from "./store";
import { useNow } from "./hooks";
import { LiveNum } from "../ui/Live";
import { Steps } from "./Steps";

const LEVS = [2, 3, 5, 10, 20];

export default function Trade() {
  const live = useLiveSol();
  const trader = useApp((s) => s.trader);
  const series = useApp((s) => s.series);
  const watchers = useApp((s) => s.watchers);
  const now = useNow();
  const [side, setSide] = useState(SIDE_LONG);
  const [coll, setColl] = useState("100");
  const [lev, setLev] = useState(5);
  useEffect(() => {
    const p = get().prefill;
    if (p) {
      if (p.side) setSide(p.side);
      if (p.collateral) setColl(String(Math.max(1, Math.round(p.collateral))));
      if (p.size && p.collateral) setLev(Math.min(PERP.maxLeverage, Math.max(1, Math.round(p.size / p.collateral))));
      setPrefill(null);
    }
  }, []);

  const open = useMemo(
    () => series.filter((s) => s.asset === 0 && !s.settled && s.expiry - SALES_CLOSE_SECS > now && (watchers[s.id.toString()]?.status ?? 0) === 0 && (watchers[s.id.toString()]?.belowPrints ?? 0) === 0),
    [series, watchers, Math.floor(now / 5)],
  );
  const collateral = +coll || 0;
  const size = collateral * lev;
  const previewLiq = live.price ? liqPrice(side, live.price, size, collateral) : 0;
  const hasPos = trader && trader.side !== 0;

  const levels: Level[] = [];
  if (hasPos) {
    levels.push({ price: trader!.entry, label: `entry · ${trader!.side === SIDE_LONG ? "long" : "short"}`, kind: "entry" });
    levels.push({ price: liqPrice(trader!.side, trader!.entry, Number(trader!.size), Number(trader!.collateral)), label: "your liquidation", kind: "liq" });
    if (trader!.tp) levels.push({ price: trader!.tp, label: "take profit", kind: "cover" });
    if (trader!.sl) levels.push({ price: trader!.sl, label: "stop loss", kind: "liq" });
  } else if (previewLiq && collateral > 0) levels.push({ price: previewLiq, label: `liquidation at ${lev}x (preview)`, kind: "liq" });
  for (const s of open.filter((s) => s.dropBps >= 500 || s.dropBps < 100)) {
    const odds = live.price > s.barrier ? touchFairBps(live.price, s.barrier, s.volBps, s.expiry - now) / 100 : 100;
    levels.push({ price: s.barrier, label: `crash market −${s.dropBps / 100}% · ${odds.toFixed(odds < 10 ? 1 : 0)}% YES`, kind: "barrier" });
  }

  return (
    <div className="term">
      <MarketBar />
      <div className="term-grid">
        <ChartPanel levels={levels} />
        <Ladder liq={hasPos ? liqPrice(trader!.side, trader!.entry, Number(trader!.size), Number(trader!.collateral)) : previewLiq} mine={!!hasPos} />
        <Ticket side={side} setSide={setSide} coll={coll} setColl={setColl} lev={lev} setLev={setLev} open={open} />
        <Bottom pos={hasPos ? <PositionCard t={trader!} /> : null} />
      </div>
    </div>
  );
}

function ChartPanel({ levels }: { levels: Level[] }) {
  const [tab, setTab] = useState(0);
  return (
    <section className="tp tp-chart">
      <div className="tp-tabs">
        <button className={tab === 0 ? "on" : ""} onClick={() => setTab(0)}>Chart</button>
        <button className={tab === 1 ? "on" : ""} onClick={() => setTab(1)}>Liquidation map</button>
        <span className="tp-tabs-r mono">SOL / USD · Coinbase + Pyth live</span>
      </div>
      {tab === 0 ? <ChartBox levels={levels} height={360} /> : <LiqMap />}
    </section>
  );
}

/** Where perp leverage dies: liquidation notional by price, longs below spot, shorts above,
 *  with the crash-market lines drawn across. */
function LiqMap() {
  const traders = useApp((s) => s.traders);
  const series = useApp((s) => s.series);
  const live = useLiveSol();
  const now = useNow();
  const spot = live.price;
  if (!spot) return <div className="chart skeleton" style={{ height: 380 }} />;
  const lo = spot * 0.6, hi = spot * 1.4, N = 40, step = (hi - lo) / N;
  const longs = new Array(N).fill(0), shorts = new Array(N).fill(0);
  for (const t of traders) {
    const lp = liqPrice(t.side, t.entry, Number(t.size), Number(t.collateral));
    const i = Math.floor((lp - lo) / step);
    if (i < 0 || i >= N) continue;
    (t.side === SIDE_LONG ? longs : shorts)[i] += Number(t.size) / 1e6;
  }
  const max = Math.max(1, ...longs, ...shorts);
  const lines = series.filter((s) => s.asset === 0 && !s.settled && s.expiry > now);
  const W = 1000, H = 380, pb = 28, X = (p: number) => ((p - lo) / (hi - lo)) * W, Hb = (v: number) => (v / max) * (H - pb - 40);
  const total = (a: number[]) => a.reduce((x, y) => x + y, 0);
  return (
    <div className="liqmap-chart">
      <div className="ohlc mono">
        <span>Longs liquidated below spot <b className="neg">{usdShort(total(longs))}</b></span>
        <span>Shorts liquidated above <b className="pos">{usdShort(total(shorts))}</b></span>
        <span>Positions <b>{traders.length}</b></span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={(H - pb) * f} y2={(H - pb) * f} className="grid" />)}
        {longs.map((v, i) => v > 0 && <rect key={"l" + i} x={i * (W / N) + 2} y={H - pb - Hb(v)} width={W / N - 4} height={Hb(v)} fill="var(--neg)" opacity={0.8} />)}
        {shorts.map((v, i) => v > 0 && <rect key={"s" + i} x={i * (W / N) + 2} y={H - pb - Hb(v)} width={W / N - 4} height={Hb(v)} fill="var(--pos)" opacity={0.8} />)}
        {lines.map((s) => (
          <g key={s.id.toString()}>
            <line x1={X(s.barrier)} x2={X(s.barrier)} y1={14} y2={H - pb} stroke="var(--warn)" strokeDasharray="5 5" />
            <text x={X(s.barrier) + 5} y={24} className="lvl-name" fill="var(--warn)">−{s.dropBps / 100}% line</text>
          </g>
        ))}
        <line x1={X(spot)} x2={X(spot)} y1={0} y2={H - pb} stroke="var(--canopy)" />
        <text x={X(spot) + 5} y={H - pb - 8} className="lvl" fill="var(--canopy)">SOL {spot.toFixed(2)}</text>
        {[0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3].map((f) => <text key={f} x={X(spot * f)} y={H - 8} className="axis" textAnchor="middle">{(spot * f).toFixed(0)}</text>)}
      </svg>
      <p className="ld-foot" style={{ border: 0 }}>Each bar is perp notional that liquidates at that price. A crash line to the right of a red bar pays YES before those longs are wiped.</p>
    </div>
  );
}

