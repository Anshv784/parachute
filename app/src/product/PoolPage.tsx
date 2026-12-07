import { ASSETS } from "../chain/config";
import { useState } from "react";
import { TermBar } from "./TermBar";
import { usdc, toUnits, countdown, pct } from "../lib/format";
import { lpDeposit, lpExit, lpRequestExit, msg } from "./actions";
import { openConnect, toast, useApp } from "./store";
import { useNow } from "./hooks";
import { fundingRates } from "../chain/client";

export default function PoolPage() {
  const pool = useApp((s) => s.pool);
  const lp = useApp((s) => s.lp);
  const wallet = useApp((s) => s.wallet);
  const series = useApp((s) => s.series);
  const watchers = useApp((s) => s.watchers);
  const now = useNow();
  const value = pool ? pool.free + pool.reserved : 0n;
  const sharePx = pool && pool.totalShares > 0n ? Number(value) / Number(pool.totalShares) : 1;
  const mine = lp ? Number(lp.shares + lp.pendingShares) * sharePx : 0;
  const live = series.filter((s) => !s.settled);
  const atRisk = live.reduce((a, s) => a + (watchers[s.id.toString()]?.soldCover ?? s.soldCover), 0n);
  const perp = useApp((s) => s.perp);
  const pv = useApp((s) => s.perpVault);
  const premiumsLive = live.reduce((a, s) => a + (watchers[s.id.toString()]?.premiums ?? s.premiums), 0n);
  const util = value > 0n ? (Number(pool?.reserved ?? 0n) / Number(value)) * 100 : 0;
  const [tab, setTab] = useState(0);
  return (
    <div className="term">
      <TermBar
        icon={<span className="rc-ic">$</span>}
        title="Liquidity pool"
        sub="The NO side of every crash market and the other side of every SOL-PERP trade"
        bigLabel="Pool value"
        big={usdc(value, 0)}
        stats={[
          { k: "Reserved", v: usdc(pool?.reserved ?? 0n, 0) },
          { k: "Utilization", v: `${util.toFixed(1)}%` },
          { k: "Share price", v: `$${sharePx.toFixed(4)}` },
          { k: "Premiums earned", v: <span className="pos">{usdc((pool?.premiumsEarned ?? 0n) + premiumsLive, 0)}</span> },
          { k: "Paid out in crashes", v: <span className="neg">{usdc(pool?.payouts ?? 0n, 0)}</span> },
          { k: "Perp fees · funding", v: perp ? `${usdc(perp.fees, 0)} · ${usdc(perp.funding, 0)}` : "—" },
        ]}
      />
      <div className="term-grid pool-term">
        <section className="tp">
          <div className="tp-tabs">
            <button className={tab === 0 ? "on" : ""} onClick={() => setTab(0)}>Market exposure <span className="tp-count">{live.length}</span></button>
            <button className={tab === 1 ? "on" : ""} onClick={() => setTab(1)}>SOL-PERP book</button>
            <span className="tp-tabs-r mono">every payout is reserved before risk is taken</span>
          </div>
          <div className="tp-body">
            {tab === 0 ? (
              <table className="mf-table">
                <thead><tr><th>Market</th><th>Line</th><th>YES sold / capacity</th><th>Used</th><th>Premiums</th><th>Ends</th></tr></thead>
                <tbody>
                  {live.map((s) => {
                    const w = watchers[s.id.toString()];
                    const sold = w?.soldCover ?? s.soldCover;
                    const used = (Number(sold) / Number(s.capacity)) * 100;
                    return (
                      <tr key={s.id.toString()}>
                        <td><span className="rc-mk"><img src={ASSETS[s.asset].icon} alt="" /><b>#{s.id.toString()}</b> <span className="muted">{ASSETS[s.asset].sym} −{s.dropBps / 100}%</span></span></td>
                        <td className="mono warn">{usdc(BigInt(Math.round(s.barrier * 1e6)), s.barrier > 1000 ? 0 : 2)}</td>
                        <td className="mono">{usdc(sold, 0)} / {usdc(s.capacity, 0)}</td>
                        <td><span className="use-bar"><i style={{ width: `${Math.max(1, Math.min(100, used))}%` }} /></span><span className="mono muted small"> {used.toFixed(1)}%</span></td>
                        <td className="mono pos">{usdc(w?.premiums ?? s.premiums, 0)}</td>
                        <td className="mono muted">{s.expiry > now ? countdown(s.expiry - now) : "ended"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : perp ? (
              <div className="pool-perp">
                <div className="pp-cap">
                  <span className="muted small">Profit reserved for traders</span>
                  <span className="use-bar wide"><i style={{ width: `${Math.max(1, Math.min(100, ((Number(perp.reservedProfit) + Math.max(0, Number(perp.netPnl))) / Number(perp.capacity)) * 100))}%` }} /></span>
                  <span className="mono small">{usdc(perp.reservedProfit, 0)} / {usdc(perp.capacity, 0)}</span>
                </div>
                <table className="mf-table kv">
                  <tbody>
                    <tr><td>Open interest</td><td className="mono"><span className="pos">{usdc(perp.oiLong, 0)}</span> long · <span className="neg">{usdc(perp.oiShort, 0)}</span> short</td></tr>
                    <tr><td>Traders' net PnL (after fees, funding)</td><td className={`mono ${perp.netPnl > 0n ? "neg" : "pos"}`}>{usdc(perp.netPnl)}</td></tr>
                    <tr><td>Fees · funding to the pool</td><td className="mono">{usdc(perp.fees)} · {usdc(perp.funding)}</td></tr>
                    <tr><td>Funding now (long / short)</td><td className="mono">{(() => { const r = fundingRates(perp); return `${(r.long / 1e4).toFixed(3)}% / ${(r.short / 1e4).toFixed(3)}% per hour`; })()}</td></tr>
                    <tr><td>Booked on Solana</td><td className="mono">{pv ? `${usdc(-pv.syncedNet)} to the pool · ${pv.syncs} syncs` : "—"}</td></tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="tp-empty">No perp book yet.</p>
            )}
          </div>
          <div className="pool-foot">
            <div><b className="mono">{usdc(atRisk, 0)}</b><small className="muted">YES outstanding</small></div>
            <div><b className="mono">{live[0] ? pct(live[0].volBps, 0) : "—"}</b><small className="muted">pricing vol (SOL weekly)</small></div>
            <div><b className="mono">{live[0] ? pct(live[0].marginBps, 0) : "—"}</b><small className="muted">margin over fair price</small></div>
            <div><b className="mono">{usdc(pool?.free ?? 0n, 0)}</b><small className="muted">free to write new markets</small></div>
          </div>
        </section>
        <aside className="tp mk-ticket">
          <div className="tp-tabs"><button className="on">Provide liquidity</button></div>
          <div className="tk-body">
            {!wallet ? (
              <>
                <p className="muted small" style={{ margin: 0 }}>Deposit test USDC, earn premiums, perp fees and funding. Pay out when a line is touched.</p>
                <button className="btn full" onClick={() => openConnect()}>Connect wallet</button>
              </>
            ) : (
              <LpBox mine={mine} sharePx={sharePx} now={now} />
            )}
            <div className="side-kv">
              <div><span className="muted">You earn</span><span>YES premiums, perp fees, funding, trader losses</span></div>
              <div><span className="muted">You pay</span><span>YES payouts, trader profits</span></div>
              <div><span className="muted">Exit</span><span>after every live market settles</span></div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

const Kpi = ({ l, v, sub }: { l: string; v: string; sub?: string }) => (
  <div className="kpi">
    <span className="muted small">{l}</span>
    <b className="mono">{v}</b>
    {sub && <small className="faint">{sub}</small>}
  </div>
);

function LpBox({ mine, sharePx, now }: { mine: number; sharePx: number; now: number }) {
  const lp = useApp((s) => s.lp);
  const [amt, setAmt] = useState("500");
  const [busy, setBusy] = useState(false);
  const go = async (f: () => Promise<void>) => {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      toast("err", msg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="lpbox">
      <div className="lp-val">
        <b className="mono huge">${mine.toFixed(2)}</b>
        <span className="muted small">
          {lp ? `deposited ${usdc(lp.deposited)} · withdrawn ${usdc(lp.withdrawn)}` : "No position yet"}
        </span>
      </div>
      <div className="wd-row">
        <div className="usd-in">
          <span>$</span>
          <input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <button className="btn btn-sm" disabled={busy || !(+amt > 0)} onClick={() => go(() => lpDeposit(toUnits(+amt)))}>
          Deposit
        </button>
      </div>
      {lp && lp.shares > 0n && (
        <button className="btn btn-quiet btn-sm" disabled={busy} onClick={() => go(() => lpRequestExit(lp.shares))}>
          Queue exit of ${(Number(lp.shares) * sharePx).toFixed(2)}
        </button>
      )}
      {lp && lp.pendingShares > 0n && (
        <div className="claim">
          <span className="small">
            ${(Number(lp.pendingShares) * sharePx).toFixed(2)} queued · {now < lp.unlockAt ? `unlocks in ${countdown(lp.unlockAt - now)}` : "ready"}
          </span>
          <button className="btn btn-sm" disabled={busy || now < lp.unlockAt} onClick={() => go(lpExit)}>
            Withdraw
          </button>
        </div>
      )}
      <p className="fine muted">Exits wait until every series live today has expired and settled, so nobody can leave the pool in the middle of a crash.</p>
    </div>
  );
}
