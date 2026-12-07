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

function Bottom({ pos }: { pos: React.ReactNode }) {
  const traders = useApp((s) => s.traders);
  const [tab, setTab] = useState(0);
  return (
    <section className="tp tp-bottom">
      <div className="tp-tabs">
        <button className={tab === 0 ? "on" : ""} onClick={() => setTab(0)}>Your position</button>
        <button className={tab === 1 ? "on" : ""} onClick={() => setTab(1)}>All positions <span className="tp-count">{traders.length}</span></button>
        <span className="tp-tabs-r mono">each checked every 100ms</span>
      </div>
      <div className="tp-body">{tab === 0 ? pos ?? <p className="tp-empty">No open SOL-PERP position.</p> : <Book />}</div>
    </section>
  );
}

/** The crash ladder: every live crash line below spot, its YES odds, and how much
 *  perp long notional is liquidated before SOL gets there. Plays the order book's role. */
function Ladder({ liq, mine }: { liq: number; mine: boolean }) {
  const traders = useApp((s) => s.traders);
  const series = useApp((s) => s.series);
  const live = useLiveSol();
  const now = useNow();
  const lines = series.filter((s) => s.asset === 0 && !s.settled && s.expiry > now && s.barrier < live.price).sort((a, b) => b.barrier - a.barrier);
  type Row = { k: string; px: number; tag: string; odds?: number; liqd?: number; n?: number; me?: boolean };
  const rows: Row[] = lines.map((s) => {
    const hit = traders.filter((t) => t.side === SIDE_LONG && liqPrice(t.side, t.entry, Number(t.size), Number(t.collateral)) >= s.barrier);
    return { k: s.id.toString(), px: s.barrier, tag: `−${s.dropBps / 100}%`, odds: touchFairBps(live.price, s.barrier, s.volBps, s.expiry - now) / 100, liqd: hit.reduce((a, t) => a + Number(t.size), 0) / 1e6, n: hit.length };
  });
  if (liq > 0 && liq < live.price) rows.push({ k: "liq", px: liq, tag: mine ? "your liq" : "liq preview", me: true });
  rows.sort((a, b) => b.px - a.px);
  return (
    <section className="tp tp-ladder">
      <div className="tp-tabs">
        <button className="on">Crash ladder</button>
      </div>
      <div className="ld-head"><span>Line</span><span>YES odds</span><span>Longs liq'd</span></div>
      <div className="ld-mid">
        <b className="mono"><LiveNum value={live.price} digits={3} /></b>
        <span className="muted">SOL now</span>
      </div>
      <div className="ld-rows">
        {rows.map((r) =>
          r.me ? (
            <div key={r.k} className="ld-row ld-me">
              <span className="mono">{r.px.toFixed(2)}</span>
              <span>{r.tag}</span>
              <span className="mono">{(((r.px - live.price) / live.price) * 100).toFixed(1)}%</span>
            </div>
          ) : (
            <a key={r.k} className="ld-row" href="/app/markets" onClick={(e) => link(e, "/app/markets")} title="Trade this crash market">
              <span className="ld-bar" style={{ width: `${Math.min(100, r.odds!)}%` }} />
              <span className="mono"><b className="neg">{r.px.toFixed(2)}</b> <small className="muted">{r.tag}</small></span>
              <span className="mono">{r.odds!.toFixed(1)}%</span>
              <span className="mono muted">{r.n ? usdShort(r.liqd!) : "—"}</span>
            </a>
          ),
        )}
        {!rows.length && <p className="tp-empty">No live crash lines.</p>}
      </div>
      <p className="ld-foot">A long is safe from a crash when a line sits above its liquidation: YES on that line pays the margin back.</p>
    </section>
  );
}

function MarketBar() {
  const live = useLiveSol();
  const m = useApp((s) => s.perp);
  const headroom = m ? Number(m.capacity) - Math.max(0, Number(m.netPnl)) - Number(m.reservedProfit) : 0;
  return (
    <div className="mbar">
      <div className="mbar-sym">
        <span className="sol-logo"><img src="/solana.svg" alt="Solana" /></span>
        <div>
          <b>SOL-PERP</b>
          <small className="muted">up to {PERP.maxLeverage}x · vs the Parachute pool</small>
        </div>
      </div>
      <div className="mbar-px mono">
        <LiveNum value={live.price} digits={3} />
      </div>
      <div className="mbar-stats">
        <Stat k="Oracle" v={<span className="mono">Pyth · {live.latencyMs || "—"}ms</span>} />
        <Stat k="Open interest" v={<span className="mono"><span className="pos">{usdc(m?.oiLong ?? 0n, 0)}</span> / <span className="neg">{usdc(m?.oiShort ?? 0n, 0)}</span></span>} />
        <Stat k="Funding / 1h · long / short" v={<span className="mono">{m ? (() => { const r = fundingRates(m); return <><span className={r.long > 0 ? "neg" : "pos"}>{fundPct(r.long)}</span> / <span className={r.short > 0 ? "neg" : "pos"}>{fundPct(r.short)}</span></>; })() : "—"}</span>} />
        <Stat k="Volume" v={<span className="mono">{usdShort(Number(m?.volume ?? 0n) / 1e6)}</span>} />
        <Stat k="Trades · liqs" v={<span className="mono">{m ? `${m.trades} · ${m.liquidations}` : "—"}</span>} />
        <Stat k="Pool headroom" v={<span className="mono">{usdShort(headroom / 1e6)}</span>} />
      </div>
    </div>
  );
}
/** 0.01bp/h → "0.010%/h". */
const fundPct = (cbps: number) => `${cbps >= 0 ? "" : "−"}${(Math.abs(cbps) / 1e4).toFixed(3)}%`;

const Stat = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="mstat">
    <small className="muted">{k}</small>
    {v}
  </div>
);

function pickParachute(open: Series[], liq: number, spot: number) {
  // cheapest floor that still triggers before the liquidation: the lowest barrier above it
  return open.filter((s) => s.barrier > liq && s.barrier < spot).sort((a, b) => a.barrier - b.barrier)[0] ?? null;
}

function Ticket(p: { side: number; setSide: (n: number) => void; coll: string; setColl: (s: string) => void; lev: number; setLev: (n: number) => void; open: Series[] }) {
  const { side, setSide, coll, setColl, lev, setLev, open } = p;
  const wallet = useApp((s) => s.wallet);
  const trader = useApp((s) => s.trader);
  const bal = useApp(spendable);
  const m = useApp((s) => s.perp);
  const live = useLiveSol();
  const now = useNow();
  const [chute, setChute] = useState(true);
  const [pickId, setPickId] = useState<bigint | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const collateral = +coll || 0;
  const size = collateral * lev;
  const spot = live.price;
  const liq = spot ? liqPrice(side, spot, size, collateral) : 0;
  const fee = (size * PERP.feeBps) / 1e4;
  const capPx = spot ? (side === SIDE_LONG ? spot * (1 + (PERP.maxProfitMult * collateral) / size) : spot * (1 - (PERP.maxProfitMult * collateral) / size)) : 0;
  const auto = side === SIDE_LONG ? pickParachute(open, liq, spot) : null;
  const eligible = side === SIDE_LONG ? open.filter((s) => s.barrier > liq && s.barrier < spot) : [];
  const chosen = eligible.find((s) => s.id === pickId) ?? auto;
  const coverUsd = collateral + fee; // make the margin and the fee whole
  const q = chosen && spot > chosen.barrier ? quoteBps(touchFairBps(spot, chosen.barrier, chosen.volBps, chosen.expiry - now), chosen.marginBps) : null;
  const premium = chosen && q != null ? premiumFor(toUnits(coverUsd), q) : 0n;
  const withChute = side === SIDE_LONG && chute && chosen && q != null;
  const headroom = m ? Number(m.capacity) - Math.max(0, Number(m.netPnl)) - Number(m.reservedProfit) : 0;
  const capOk = collateral * PERP.maxProfitMult * 1e6 <= headroom;
  const busyPos = trader && trader.side !== 0;
  const total = collateral + fee + (withChute ? Number(premium) / 1e6 : 0);

