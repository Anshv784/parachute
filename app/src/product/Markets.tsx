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

function MarketTicket({ s }: { s: Series }) {
  const { paused, closed, ask, bid } = useMarket(s);
  const ledger = useApp((x) => x.ledger);
  const wallet = useApp((x) => x.wallet);
  const [amt, setAmt] = useState("100");
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const mine = ledger?.positions.find((p) => p.active && p.seriesId === s.id);
  const pay = +amt || 0;
  const cost = ask != null ? premiumFor(toUnits(pay), ask) : 0n;
  async function buy() {
    if (!wallet) return openConnect();
    setBusy(true);
    try {
      await buyCover(s.id, toUnits(pay), cost, setSteps);
    } catch {
      /* shown */
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="tp mk-ticket">
      <div className="tp-tabs">
        <button className="on">Buy YES</button>
        <span className="tp-tabs-r mono">{ASSETS[s.asset].sym} ≤ {usd(s.barrier)}</span>
      </div>
      <div className="tk-body">
        <label className="tk-field">
          <span className="muted small">Payout if YES</span>
          <span className="usd-in big">
            <span>$</span>
            <input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ""))} aria-label="YES payout" />
          </span>
        </label>
        <div className="tk-chips">
          {[25, 100, 250, 1000].map((v) => <button key={v} className={pay === v ? "on" : ""} onClick={() => setAmt(String(v))}>${v}</button>)}
        </div>
        <div className="tk-lines">
          <div className="co-line"><span className="muted">Price per $1</span><span className="mono">{ask == null ? "—" : cents(ask)}</span></div>
          <div className="co-line"><span className="muted">You pay</span><span className="mono">{usdc(cost)}</span></div>
          <div className="co-line"><span className="muted">You get if YES</span><span className="mono pos">{usd(pay, 0)}</span></div>
          <div className="co-line"><span className="muted">Sell back now for</span><span className="mono">{usdc(refundFor(toUnits(pay), bid))}</span></div>
        </div>
        {!closed && (
          <button className="btn full" disabled={busy || paused || ask == null || pay < 1} onClick={buy}>
            {!wallet ? "Connect wallet to trade" : busy ? "…" : paused ? "Paused at the line" : `Buy YES · ${usdc(cost)}`}
          </button>
        )}
        {steps.length > 0 && <Steps steps={steps} />}
        {mine && <Holding s={s} cover={mine.cover} premium={mine.premium} bid={bid} closed={closed || paused} />}
        <p className="fine muted">Resolves YES once {ASSETS[s.asset].sym} holds at or below {usd(s.barrier)} for 2 seconds across 5+ prices, paid the moment it does. Sell back any time before then.</p>
      </div>
      <MarketInfo s={s} />
    </aside>
  );
}

function MarketInfo({ s }: { s: Series }) {
  const w = useApp((x) => x.watchers[s.id.toString()]);
  const now = useNow();
  const sold = Number(w?.soldCover ?? s.soldCover) / 1e6, cap = Number(s.capacity) / 1e6;
  const used = cap ? (sold / cap) * 100 : 0;
  const d = (n: number) => (n > 1000 ? 0 : 2);
  return (
    <div className="mk-info">
      <div className="tp-tabs"><button className="on">Market info</button><a className="tp-tabs-r linkish" href={`/app/proof/${s.id}`} onClick={(e) => link(e, `/app/proof/${s.id}`)}>receipt →</a></div>
      <div className="side-kv">
        <div><span className="muted">Market</span><span className="mono">#{s.id.toString()} · {ASSETS[s.asset].sym} −{s.dropBps / 100}%</span></div>
        <div><span className="muted">Opened at</span><span className="mono">{usd(s.spotOpen, d(s.spotOpen))}</span></div>
        <div><span className="muted">Line</span><span className="mono warn">{usd(s.barrier, d(s.barrier))}</span></div>
        <div><span className="muted">Low so far</span><span className="mono">{usd((w?.low ?? s.low) || s.spotOpen, d(s.barrier))}</span></div>
        <div><span className="muted">Ends</span><span className="mono">{s.expiry > now ? countdown(s.expiry - now) : "ended"}</span></div>
        <div><span className="muted">Prices checked</span><span className="mono">{Number(w?.prints ?? s.prints).toLocaleString()}</span></div>
        <div><span className="muted">Pricing vol</span><span className="mono">{(s.volBps / 100).toFixed(0)}%</span></div>
      </div>
      <div className="mk-cap">
        <div className="side-kv"><div><span className="muted">YES sold / capacity</span><span className="mono">{usd(sold, 0)} / {usd(cap, 0)}</span></div></div>
        <span className="use-bar wide"><i style={{ width: `${Math.max(1, Math.min(100, used))}%` }} /></span>
      </div>
      <div className="mk-feeds">
        <span><i className="dot-live" /> Pyth Lazer · in rollup</span>
        <span><i className="dot-live" /> Pyth Core · on Solana</span>
      </div>
    </div>
  );
}

export function Holding({ s, cover, premium, bid, closed }: { s: Series; cover: bigint; premium: bigint; bid: number; closed: boolean }) {
  const [busy, setBusy] = useState(false);
  const value = refundFor(cover, bid);
  const pnl = Number(value - premium) / 1e6;
  return (
    <div className="mk-hold">
      <div>
        <small className="muted">You hold</small>
        <b className="mono">{usdc(cover, 0)} YES</b>
        <small className="muted mono">cost {usdc(premium)} · now {usdc(value)} <span className={pnl >= 0 ? "pos" : "neg"}>({pnl >= 0 ? "+" : ""}{usd(pnl)})</span></small>
      </div>
      <button
        className="btn btn-quiet btn-sm"
        disabled={busy || closed || value <= 0n}
        onClick={async () => {
          setBusy(true);
          try {
            await sellCover(s.id, cover);
          } catch (e) {
            toast("err", msg(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "…" : `Sell for ${usdc(value)}`}
      </button>
    </div>
  );
}

/** Odds over the last ~90 minutes (the pricing formula applied to each SOL print) and the
 * market's latest YES trades, read from the rollup. */
function OddsAndFeed({ s }: { s: Series }) {
  const pts = useAssetSeries(ASSETS[s.asset].cb);
  const client = useApp((x) => x.client);
  const [trades, setTrades] = useState<Trade[]>([]);
  useEffect(() => {
    let on = true;
    const load = () => client.recentTrades(seriesPda(s.id), 6).then((t) => on && setTrades(t.filter((x) => x.name === "CoverBought" || x.name === "CoverSold")), () => {});
    load();
    const t = setInterval(load, 8000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [client, s.id]);
  const odds = pts.filter((p) => p.t / 1000 < s.expiry).map((p) => (p.p > s.barrier ? touchFairBps(p.p, s.barrier, s.volBps, s.expiry - p.t / 1000) : 10_000) / 100);
  const first = odds[0] ?? 0, last = odds[odds.length - 1] ?? 0;
  return (
    <div className="mk-extra">
      {odds.length > 2 && (
        <div className="mk-odds-chart">
          <div className="mk-oc-head small">
            <span className="muted">YES odds · last {Math.round((pts[pts.length - 1].t - pts[0].t) / 60000)}m</span>
            <span className="mono">
              {first.toFixed(1)}% → {last.toFixed(1)}% <span className={last >= first ? "neg" : "pos"}>({last >= first ? "+" : ""}{(last - first).toFixed(1)})</span>
            </span>
          </div>
          <Spark data={odds} h={140} />
        </div>
      )}
      <div className="mk-feed">
        <div className="mf-title">
          <span>Latest trades</span>
          {trades.length > 0 && <small className="muted">{trades.length} most recent · tap a row for the transaction</small>}
        </div>
        {!trades.length ? (
          <p className="tp-empty" style={{ padding: "18px 0" }}>No trades yet. Be the first.</p>
        ) : (
          <table className="mf-table">
            <thead>
              <tr><th>Side</th><th>YES</th><th>Paid</th><th>Per $1</th><th>Trader</th><th>Time</th></tr>
            </thead>
            <tbody>
              {trades.slice(0, 6).map((t) => {
                const buy = t.name === "CoverBought";
                const cover = Number(t.data.cover.toString()) / 1e6;
                const paid = Number((buy ? t.data.premium : t.data.refund).toString()) / 1e6;
                return (
                  <tr key={t.sig + t.name} onClick={() => window.open(explorer(t.sig, CLUSTER, true), "_blank", "noopener")} title="View transaction">
                    <td><span className={`mf-side ${buy ? "buy" : "sell"}`}>{buy ? "Buy" : "Sell"}</span></td>
                    <td className="mono">{usd(cover, 0)}</td>
                    <td className="mono">{usd(paid, 2)}</td>
                    <td className="mono muted">{cover ? `${((paid / cover) * 100).toFixed(1)}¢` : "—"}</td>
                    <td className="mono muted">{short(t.data.owner.toBase58(), 4)}</td>
                    <td className="mono muted">{ago(t.time)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
const ago = (t: number) => {
  const d = Math.max(0, Date.now() / 1000 - t);
  return d < 60 ? `${Math.floor(d)}s ago` : d < 3600 ? `${Math.floor(d / 60)}m ago` : `${Math.floor(d / 3600)}h ago`;
};
