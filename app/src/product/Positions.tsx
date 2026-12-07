import { ASSETS } from "../chain/config";
import { ShareCard } from "../ui/ShareCard";
import { useState } from "react";
import { usd, usdc, toUnits, short } from "../lib/format";
import { TermBar } from "./TermBar";
import { link } from "../lib/router";
import { claim, faucet, withdraw, msg, type Step } from "./actions";
import { openConnect, spendable, toast, useApp } from "./store";
import { WatchBar } from "./Watch";
import { Steps } from "./Steps";
import { PositionCard } from "./Trade";
import { Holding } from "./Markets";
import { bidBps, touchFairBps } from "../lib/math";
import { useLiveSol } from "../lib/live";
import { useNow } from "./hooks";

export default function Positions() {
  const wallet = useApp((s) => s.wallet);
  const ledger = useApp((s) => s.ledger);
  const series = useApp((s) => s.series);
  const watchers = useApp((s) => s.watchers);
  const bal = useApp(spendable);
  const usdcBal = useApp((s) => s.usdc);
  const trader = useApp((s) => s.trader);
  const live = useLiveSol();
  const now = useNow();
  const positions = (ledger?.positions ?? []).filter((p) => p.active);
  const openCover = positions.reduce((a, p) => a + Number(p.cover), 0) / 1e6;
  const touchedN = positions.filter((p) => (watchers[p.seriesId.toString()]?.status ?? series.find((x) => x.id === p.seriesId)?.status) === 1).length;
  const net = Number((ledger?.totalPayouts ?? 0n) - (ledger?.totalPremiums ?? 0n)) / 1e6 + (trader ? Number(trader.realized) / 1e6 : 0);
  const perpOpen = !!trader && trader.side !== 0;
  return (
    <div className="term">
      <TermBar
        icon={<span className="rc-ic">◎</span>}
        title="Portfolio"
        sub={wallet ? `${short(wallet.publicKey.toBase58(), 4)} · Solana devnet` : "Connect a wallet to see your positions"}
        bigLabel="Parachute balance"
        big={wallet ? usdc(bal) : "—"}
        stats={[
          { k: "Open YES", v: wallet ? usd(openCover, 0) : "—" },
          { k: "Positions", v: wallet ? positions.length + (perpOpen ? 1 : 0) : "—" },
          { k: "Paid in premiums", v: wallet ? usdc(ledger?.totalPremiums ?? 0n) : "—" },
          { k: "Paid out to you", v: wallet ? <span className="pos">{usdc(ledger?.totalPayouts ?? 0n)}</span> : "—" },
          { k: "Net result", v: wallet ? <span className={net >= 0 ? "pos" : "neg"}>{net >= 0 ? "+" : "−"}${Math.abs(net).toFixed(2)}</span> : "—" },
        ]}
      />
      <div className="term-grid pool-term">
        <section className="tp">
          <div className="tp-tabs">
            <button className="on">Positions <span className="tp-count">{positions.length + (perpOpen ? 1 : 0)}</span></button>
            {touchedN > 0 && <span className="tp-tabs-r mono pos">{touchedN} touched · claim below</span>}
          </div>
          <div className="tp-body pos-body">
            {!wallet ? (
              <div className="pf-empty">
                <b>Connect a wallet to see your crash positions and SOL-PERP trade.</b>
                <p className="muted small">Every position here is a live account in MagicBlock's rollup, priced 10 times a second.</p>
                <button className="btn" onClick={() => openConnect()}>Connect wallet</button>
              </div>
            ) : (
              <>
                {perpOpen && <PositionCard t={trader!} />}
                {!positions.length && !perpOpen && (
                  <div className="pf-empty">
                    <b>No open positions.</b>
                    <p className="muted small">Buy YES on a crash line, or open a SOL long with a parachute.</p>
                    <div className="pf-cta">
                      <a className="btn" href="/app" onClick={(e) => link(e, "/app")}>Browse markets</a>
                      <a className="btn btn-outline" href="/app/cover" onClick={(e) => link(e, "/app/cover")}>Cover your bag</a>
                    </div>
                  </div>
                )}
                {positions.map((p) => {
                  const s = series.find((x) => x.id === p.seriesId);
                  const w = watchers[p.seriesId.toString()];
                  if (!s) return null;
                  const ended = (w?.status ?? s.status) !== 0;
                  const touched = (w?.status ?? s.status) === 1;
                  return (
                    <article className={`pf-card ${touched ? "pos-touched" : ""}`} key={p.seriesId.toString()}>
                      <div className="pos-head">
                        <div className="rc-mk">
                          <img src={ASSETS[s.asset].icon} alt="" />
                          <div>
                            <b className="mono">{usdc(p.cover, 0)} YES</b>
                            <small className="muted">{ASSETS[s.asset].sym} −{s.dropBps / 100}% · market #{s.id.toString()}</small>
                          </div>
                        </div>
                        <div className="pos-prem muted small">
                          paid <b className="mono">{usdc(p.premium)}</b> · at {usd(p.spotAtBuy, 2)}
                        </div>
                      </div>
                      <WatchBar s={s} w={w} compact />
                      {!ended && live.price > s.barrier && (
                        <Holding s={s} cover={p.cover} premium={p.premium} bid={bidBps(touchFairBps(live.price, s.barrier, s.volBps, s.expiry - now), s.marginBps)} closed={(w?.belowPrints ?? 0) > 0 || s.expiry - 60 <= now} />
                      )}
                      {ended && <ClaimRow seriesId={p.seriesId} touched={touched} amount={p.cover} />}
                      {touched && (
                        <ShareCard d={{ seriesId: s.id, dropBps: s.dropBps, touchPrice: w?.touchPrice || s.touchPrice, touchTs: w?.touchTs || s.touchTs, confirmSecs: Math.max(2, (w?.endedAt || s.settledAt) - (w?.touchTs || s.touchTs)), payout: Number(p.cover) / 1e6, premium: Number(p.premium) / 1e6 }} />
                      )}
                    </article>
                  );
                })}
              </>
            )}
          </div>
        </section>
        <aside className="tp mk-ticket">
          <div className="tp-tabs"><button className="on">Balance</button></div>
          <div className="tk-body">
            {!wallet ? (
              <button className="btn full" onClick={() => openConnect()}>Connect wallet</button>
            ) : (
              <>
                <div className="pf-bal">
                  <small className="muted">Spendable in Parachute</small>
                  <b className="mono">{usdc(bal)}</b>
                </div>
                <Withdraw max={ledger?.balance ?? 0n} />
                <div className="side-kv">
                  <div><span className="muted">Wallet USDC</span><span className="mono">{usdc(usdcBal)}</span></div>
                  {trader && trader.trades > 0 && (
                    <div><span className="muted">SOL-PERP realised</span><span className={`mono ${trader.realized >= 0n ? "pos" : "neg"}`}>{usdc(trader.realized)}</span></div>
                  )}
                  {trader && trader.trades > 0 && (
                    <div><span className="muted">Perp trades</span><span className="mono">{trader.trades}{trader.liquidations ? ` · ${trader.liquidations} liq` : ""}</span></div>
                  )}
                </div>
                <button className="btn btn-outline full" onClick={() => faucet().catch((e) => toast("err", msg(e)))}>Get 1,000 test USDC</button>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function ClaimRow({ seriesId, touched, amount }: { seriesId: bigint; touched: boolean; amount: bigint }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className={`claim ${touched ? "claim-win" : ""}`}>
      <span>{touched ? <>SOL touched the barrier. <b className="pos mono">{usdc(amount)}</b> is yours.</> : "Expired without a touch. Your bag was fine."}</span>
      <button
        className={touched ? "btn btn-sm" : "btn btn-quiet btn-sm"}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await claim(seriesId);
          } catch (e) {
            toast("err", msg(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "…" : touched ? "Claim payout" : "Clear"}
      </button>
    </div>
  );
}

function Withdraw({ max }: { max: bigint }) {
  const [amt, setAmt] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const v = amt ? toUnits(+amt) : max;
  return (
    <div className="wd">
      <div className="wd-row">
        <div className="usd-in">
          <span>$</span>
          <input inputMode="decimal" placeholder={(Number(max) / 1e6).toFixed(2)} value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <button
          className="btn btn-sm"
          disabled={busy || v <= 0n || v > max}
          onClick={async () => {
            setBusy(true);
            try {
              await withdraw(v, setSteps);
              setAmt("");
            } catch {
              /* toast shown */
            } finally {
              setBusy(false);
            }
          }}
        >
          Withdraw to wallet
        </button>
      </div>
      {steps.length > 0 && <Steps steps={steps} />}
    </div>
  );
}
