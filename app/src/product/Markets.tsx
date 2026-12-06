// The crash markets as prediction markets: YES pays $1 if SOL touches the line before expiry.
// The pool quotes both sides (ask = fair + margin, bid = fair - margin) and is the NO side.
import { useMemo, useState } from "react";
import { SIDE_LONG, liqPrice, type Series } from "../chain/client";
import { SALES_CLOSE_SECS } from "../chain/config";
import { bidBps, premiumFor, quoteBps, refundFor, touchFairBps } from "../lib/math";
import { countdown, toUnits, usd, usdc, usdShort } from "../lib/format";
import { useLiveSol } from "../lib/live";
import { link } from "../lib/router";
import { buyCover, msg, sellCover, type Step } from "./actions";
import { openConnect, toast, useApp } from "./store";
import { useNow } from "./hooks";
import { Steps } from "./Steps";
import { useEffect } from "react";
import { seriesPda, type Trade } from "../chain/client";
import { useAssetSeries, ChartBox } from "../ui/PriceChart";
import { ASSETS } from "../chain/config";
import { useLivePrice } from "../lib/live";
import { useCrashRate } from "../lib/history";
import { Spark } from "../ui/Spark";
import { short, explorer } from "../lib/format";
import { CLUSTER } from "../chain/config";

const when = (t: number) => new Date(t * 1000).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const cents = (bps: number) => `${(bps / 100).toFixed(bps < 100 ? 2 : 1)}¢`;

export default function Markets() {
  const series = useApp((s) => s.series);
  const loaded = useApp((s) => s.loaded);
  const watchers = useApp((s) => s.watchers);
  const now = useNow();
  const spot = useLiveSol().price;
  const live = useMemo(() => series.filter((s) => !s.settled && s.expiry > now).sort((a, b) => Number(b.dropBps >= 500) - Number(a.dropBps >= 500) || a.dropBps - b.dropBps), [series, Math.floor(now / 5)]);
  const done = useMemo(() => series.filter((s) => s.settled).sort((a, b) => b.settledAt - a.settledAt).slice(0, 12), [series]);
  const [pick, setPick] = useState<bigint | null>(null);
  const [tab, setTab] = useState(0);
  const [only, setOnly] = useState(-1);
  const shown = live.filter((s) => only < 0 || s.asset === only);
  const sel = live.find((s) => s.id === pick) ?? shown[0] ?? live[0];
  const selPx = useLivePrice(sel?.asset ?? 0);
  const oi = live.reduce((a, s) => a + Number(watchers[s.id.toString()]?.soldCover ?? s.soldCover), 0) / 1e6;
  const vol = series.reduce((a, s) => a + Number(watchers[s.id.toString()]?.premiums ?? s.premiums), 0) / 1e6;
  const yes = series.filter((s) => s.settled && s.status === 1).length;
  return (
    <div className="term">
      <div className="mbar">
        <div className="mbar-sym">
          <span className="sol-logo"><img src={ASSETS[sel?.asset ?? 0].icon} alt="" /></span>
          <div>
            <b>Crash markets · {ASSETS[sel?.asset ?? 0].sym}</b>
            <small className="muted">SOL · BTC · ETH. YES pays $1 if the price touches the line before expiry</small>
          </div>
        </div>
        <div className="mbar-px mono">{selPx ? selPx.toLocaleString("en-US", { maximumFractionDigits: (sel?.asset ?? 0) ? 2 : 3 }) : "—"}</div>
        <div className="mbar-stats">
          <div className="mstat"><small className="muted">Live markets</small><span className="mono">{live.length}</span></div>
          <div className="mstat"><small className="muted">Open interest</small><span className="mono">{usdShort(oi)}</span></div>
          <div className="mstat"><small className="muted">Premium volume</small><span className="mono">{usdShort(vol)}</span></div>
          <div className="mstat"><small className="muted">Resolved · YES</small><span className="mono">{series.filter((s) => s.settled).length} · {yes}</span></div>
          <div className="mstat"><small className="muted">Resolves</small><span className="mono">2s at the line · 5+ prices</span></div>
        </div>
      </div>
      <div className="term-grid mk-term">
        <section className="tp mk-list">
          <div className="tp-tabs">
            <button className={tab === 0 ? "on" : ""} onClick={() => setTab(0)}>Live <span className="tp-count">{live.length}</span></button>
            <button className={tab === 1 ? "on" : ""} onClick={() => setTab(1)}>Resolved <span className="tp-count">{done.length}</span></button>
          </div>
          {tab === 0 ? (
            <>
              <div className="ml-filter">
                {[-1, 0, 1, 2].map((a) => (
                  <button key={a} className={only === a ? "on" : ""} onClick={() => setOnly(a)}>
                    {a < 0 ? "All" : <><img src={ASSETS[a].icon} alt="" />{ASSETS[a].sym}</>}
                  </button>
                ))}
              </div>
              <div className="ml-head"><span>Line</span><span>YES</span><span>Buy</span></div>
              {!loaded && <div className="skeleton" style={{ margin: 16 }} />}
              {shown.map((s) => <MarketRow key={s.id.toString()} s={s} on={sel?.id === s.id} pick={() => setPick(s.id)} />)}
              <div className="ml-sec">Recently resolved</div>
              {done.slice(0, 5).map((s) => (
                <a key={s.id.toString()} className="ml-row ml-done" href={`/app/proof/${s.id}`} onClick={(e) => link(e, `/app/proof/${s.id}`)}>
                  <span><b className="mono"><img className="ml-ic" src={ASSETS[s.asset].icon} alt="" />{ASSETS[s.asset].sym} −{s.dropBps / 100}%</b><small className="muted mono">#{s.id.toString()} · {usd(s.barrier, s.barrier > 1000 ? 0 : 2)}</small></span>
                  <span className={`mf-side ${s.status === 1 ? "sell" : "dim"}`}>{s.status === 1 ? "YES" : "NO"}</span>
                  <span className="muted small">→</span>
                </a>
              ))}
              <div className="ml-how">
                <b>How a market resolves</b>
                <ol>
                  <li>MagicBlock's rollup checks the price every 100 ms.</li>
                  <li>Pyth Lazer and Pyth Core must both be at the line.</li>
                  <li>It has to hold for 2 s across 5+ prices.</li>
                  <li>YES is paid instantly; every price is hashed into a receipt.</li>
                </ol>
              </div>
            </>
          ) : (
            done.map((s) => (
              <a key={s.id.toString()} className="ml-row" href={`/app/proof/${s.id}`} onClick={(e) => link(e, `/app/proof/${s.id}`)}>
                <span><b className="mono">{usd(s.barrier)}</b><small className="muted mono">#{s.id.toString()} · {new Date(s.expiry * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</small></span>
                <span className={`mono ${s.status === 1 ? "neg" : "muted"}`}>{s.status === 1 ? "YES" : "NO"}</span>
                <span className="muted small">receipt →</span>
              </a>
            ))
          )}
        </section>
        {sel ? <MarketDetail key={sel.id.toString()} s={sel} /> : <section className="tp mk-detail"><p className="tp-empty">No live markets.</p></section>}
        {sel ? <MarketTicket key={"t" + sel.id.toString()} s={sel} /> : <aside className="tp mk-ticket" />}
      </div>
    </div>
  );
}

function MarketRow({ s, on, pick }: { s: Series; on: boolean; pick: () => void }) {
  const spot = useLivePrice(s.asset);
  const now = useNow();
  const fair = spot > s.barrier ? touchFairBps(spot, s.barrier, s.volBps, s.expiry - now) : spot ? 10_000 : 0;
  const ask = spot ? quoteBps(fair, s.marginBps) : null;
  return (
    <button className={`ml-row ${on ? "on" : ""}`} onClick={pick}>
      <span>
        <b className="mono"><img className="ml-ic" src={ASSETS[s.asset].icon} alt="" />{ASSETS[s.asset].sym} {usd(s.barrier, s.barrier > 1000 ? 0 : 2)}</b>
        <small className="muted mono">−{(s.dropBps / 100).toFixed(s.dropBps % 100 ? 2 : 0)}% · {countdown(s.expiry - now)}</small>
      </span>
      <span className="mono neg">{spot ? `${(fair / 100).toFixed(fair < 1000 ? 1 : 0)}%` : "—"}</span>
      <span className="mono">{ask == null ? "—" : cents(ask)}</span>
    </button>
  );
}

function useMarket(s: Series) {
  const spot = useLivePrice(s.asset);
  const now = useNow();
  const w = useApp((x) => x.watchers[s.id.toString()]);
  const status = w?.status ?? s.status;
  const paused = (w?.belowPrints ?? 0) > 0 || (spot > 0 && spot <= s.barrier);
  const closed = status !== 0 || s.expiry - SALES_CLOSE_SECS <= now;
  const fair = spot > s.barrier ? touchFairBps(spot, s.barrier, s.volBps, s.expiry - now) : 10_000;
  return { spot, now, w, status, paused, closed, fair, ask: quoteBps(fair, s.marginBps), bid: bidBps(fair, s.marginBps) };
}

function MarketDetail({ s }: { s: Series }) {
  const { spot, now, w, status, paused, fair, ask, bid } = useMarket(s);
  const traders = useApp((x) => x.traders);
  const sold = w?.soldCover ?? s.soldCover;
  const prem = w?.premiums ?? s.premiums;
  const dist = spot ? ((spot - s.barrier) / spot) * 100 : 0;
  const liqLongs = traders.filter((t) => t.side === SIDE_LONG && liqPrice(t.side, t.entry, Number(t.size), Number(t.collateral)) >= s.barrier);
  const liqNotional = liqLongs.reduce((a, t) => a + Number(t.size), 0) / 1e6;
  return (
    <section className={`tp mk-detail ${status === 1 ? "mk-yes" : ""}`}>
      <div className="tp-tabs">
        <button className="on">Market</button>
        <span className="tp-tabs-r">
          {status === 1 ? <span className="pill pill-neg">Touched · YES wins</span> : status === 2 ? <span className="pill">Expired · NO wins</span> : paused ? <span className="pill pill-warn">At the line · paused</span> : <span className="pill pill-live"><span className="pulse" />Live · {countdown(s.expiry - now)}</span>}
        </span>
      </div>
      <div className="md-body">
        <h3 className="mk-q">Will {ASSETS[s.asset].sym} touch <span className="warn">{usd(s.barrier)}</span> before {when(s.expiry)}?</h3>
        <div className="mk-odds">
          <b className="mono">{(fair / 100).toFixed(fair < 1000 ? 1 : 0)}%</b>
          <span className="muted small">chance of YES · {ASSETS[s.asset].sym} is {dist.toFixed(2)}% above the line</span>
        </div>
        <div className="mk-bar" aria-hidden><span style={{ width: `${Math.max(1.5, fair / 100)}%` }} /></div>
        <div className="mk-quotes">
          <div><small className="muted">Buy YES</small><b className="mono">{ask == null ? "—" : cents(ask)}</b></div>
          <div><small className="muted">Sell YES</small><b className="mono">{cents(bid)}</b></div>
          <div><small className="muted">Open interest</small><b className="mono">{usdShort(Number(sold) / 1e6)}</b></div>
          <div><small className="muted">Premium volume</small><b className="mono">{usdShort(Number(prem) / 1e6)}</b></div>
        </div>
        <History s={s} fair={fair} />
        {s.asset === 0 && (
          <div className="mk-perp small">
            <span className="muted">SOL-PERP at this line:</span>{" "}
            {liqLongs.length ? <b>{liqLongs.length} long{liqLongs.length > 1 ? "s" : ""} · {usdShort(liqNotional)} liquidated before SOL gets here</b> : <span>no open longs liquidate before this line</span>}
          </div>
        )}
        <DetailCharts s={s} />
      </div>
    </section>
  );
}

function DetailCharts({ s }: { s: Series }) {
  const [tab, setTab] = useState(0);
  return (
    <div className="md-charts">
      <div className="tp-tabs md-tabs">
        <button className={tab === 0 ? "on" : ""} onClick={() => setTab(0)}>YES odds</button>
        <button className={tab === 1 ? "on" : ""} onClick={() => setTab(1)}>{ASSETS[s.asset].sym} vs the line</button>
      </div>
      {tab === 0 ? <OddsAndFeed s={s} /> : <ChartBox levels={[{ price: s.barrier, label: `crash line −${s.dropBps / 100}%`, kind: "barrier" }]} height={300} product={ASSETS[s.asset].cb} />}
    </div>
  );
}

function History({ s, fair }: { s: Series; fair: number }) {
  const days = Math.max(1, Math.round((s.expiry - s.openTs) / 86400));
  const h = useCrashRate(s.dropBps, days, ASSETS[s.asset].cb);
  if (s.dropBps < 500 || !h) return null;
  const since = new Date(h.since).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  return (
    <div className="mk-hist">
      <div className="mk-hist-bar" aria-hidden><span style={{ width: `${h.pct}%` }} /></div>
      <p className="small">
        <b className="mono">{h.pct.toFixed(0)}%</b> <span className="muted">of {days}-day windows since {since} saw {ASSETS[s.asset].sym} fall {s.dropBps / 100}% ({h.hits} of {h.total}, Coinbase daily candles). Market odds now:</span> <b className="mono">{(fair / 100).toFixed(fair < 1000 ? 1 : 0)}%</b>
      </p>
    </div>
  );
}

