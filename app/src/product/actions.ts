// User flows. Each step names where it runs: Solana (wallet popup, ~1s) or the ER (instant).
import { IS_MAINNET } from "../chain/config";
import { TxError, explain } from "../chain/client";
import { bidBps, premiumFor, quoteBps, refundFor, touchFairBps } from "../lib/math";
import { PERP, SIDE_LONG } from "../chain/client";
import { enableSession, get, needsSession, refreshAll, refreshUser, spendable, toast } from "./store";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export type Step = { label: string; where: "solana" | "rollup"; state: "todo" | "doing" | "done" | "err" };
export type Progress = (steps: Step[]) => void;

function msg(e: any) {
  if (e instanceof TxError) return e.message.replace(/^.*failed: /, "");
  const s = e?.message ?? String(e);
  if (/reject|denied|cancel/i.test(s)) return "Cancelled in wallet";
  return s.length > 160 ? s.slice(0, 160) + "…" : s;
}

/** ER txs that read freshly written Solana state (a new ledger, a new deposit) may need a beat. */
async function erRetry(fn: () => Promise<string>, retryOn: RegExp, tries = 8): Promise<string> {
  let last: any;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e: any) {
      last = e;
      const text = e instanceof TxError ? explain(e.err, e.logs) + e.logs.join(" ") : String(e?.message ?? e);
      if (!retryOn.test(text)) throw e;
      await sleep(1200);
    }
  }
  throw last;
}

export async function run(steps: Step[], onProgress: Progress, fns: (() => Promise<unknown>)[]) {
  const s = steps.map((x) => ({ ...x }));
  onProgress(s);
  for (let i = 0; i < fns.length; i++) {
    s[i].state = "doing";
    onProgress([...s]);
    try {
      await fns[i]();
      s[i].state = "done";
      onProgress([...s]);
    } catch (e) {
      s[i].state = "err";
      onProgress([...s]);
      toast("err", msg(e));
      throw e;
    }
  }
  refreshAll();
}

/** Plan + run a cover purchase: open account, faucet (devnet), deposit, buy. */
export async function buyCover(seriesId: bigint, cover: bigint, premium: bigint, onProgress: Progress) {
  const st = get();
  const c = st.client;
  // the price moves every ~200ms: deposit for a 10% move, and re-quote right before buying
  const maxPremium = (premium * 110n) / 100n + 1000n;
  const steps: Step[] = [];
  const fns: (() => Promise<unknown>)[] = [];
  fundSteps(maxPremium, steps, fns);
  steps.push({ label: "Buy cover", where: "rollup", state: "todo" });
  fns.push(async () => {
    const s = get().series.find((x) => x.id === seriesId)!;
    const f = await c.erFeed(s?.asset ?? 0);
    const q = f && s ? quoteBps(touchFairBps(f.price, s.barrier, s.volBps, s.expiry - Date.now() / 1000), s.marginBps) : null;
    if (q == null) throw new Error("The price is too close to the line to sell this right now");
    const fresh = premiumFor(cover, q);
    let limit = (fresh * 105n) / 100n + 1000n;
    if (limit > maxPremium) limit = maxPremium;
    if (fresh > limit) throw new Error("The price moved: SOL is nearer the barrier. Re-quote and try again.");
    return erRetry(() => c.sendEr([c.buyIx(seriesId, cover, limit)]), ER_RETRY);
  });
  await run(steps, onProgress, fns);
  toast("ok", "You're covered.");
}

/** Account, faucet and deposit steps so the ledger can cover `need` (shared by every buy). */
function fundSteps(need: bigint, steps: Step[], fns: (() => Promise<unknown>)[]) {
  const st = get();
  const c = st.client;
  if (!st.bank) {
    steps.push({ label: "Open your Parachute account", where: "solana", state: "todo" });
    fns.push(() => c.sendBase(c.openAccountIxs()));
  }
  const have = st.bank ? spendable(st) : 0n;
  const short = need > have ? need - have : 0n;
  if (short > 0n) {
    if (st.usdc < short && !IS_MAINNET) {
      steps.push({ label: "Get test USDC from the faucet", where: "solana", state: "todo" });
      fns.push(() => c.sendBase([c.faucetIx()]));
    }
    const dep = ((short + 999_999n) / 1_000_000n) * 1_000_000n;
    steps.push({ label: `Deposit $${(Number(dep) / 1e6).toFixed(0)} USDC`, where: "solana", state: "todo" });
    fns.push(() => c.sendBase([c.depositIx(dep)]));
  }
  sessionStep(steps, fns);
}

/** Turn on one-click trading once: after this, rollup trades need no wallet popup for 24h. */
function sessionStep(steps: Step[], fns: (() => Promise<unknown>)[]) {
  if (!needsSession()) return;
  steps.push({ label: "Turn on one-click trading (24h)", where: "solana", state: "todo" });
  fns.push(() => enableSession(24));
}

const ER_RETRY = /Insufficient|AccountNotFound|not found|InvalidAccountForFee|delegat|Not enough balance|Not authorised|NotAuthorized/i;

/**
 * Open a SOL-PERP position. With `parachute`, the same rollup transaction also buys YES on a
 * crash market whose barrier sits above the liquidation price: if SOL crashes, the cover pays
 * before the position is liquidated.
 */
export async function openPerp(side: number, collateral: bigint, size: bigint, parachute: { seriesId: bigint; cover: bigint; premium: bigint } | null, onProgress: Progress) {
  const st = get();
  const c = st.client;
  const fee = (size * BigInt(PERP.feeBps) + 9_999n) / 10_000n;
  const prem = parachute ? (parachute.premium * 110n) / 100n + 1000n : 0n;
  const steps: Step[] = [];
  const fns: (() => Promise<unknown>)[] = [];
  fundSteps(collateral + fee + prem, steps, fns);
  if (!st.trader) {
    steps.push({ label: "Open your SOL-PERP account", where: "solana", state: "todo" });
    fns.push(() => c.sendBase(c.openTraderIxs()));
  }
  steps.push({ label: parachute ? `${side === SIDE_LONG ? "Long" : "Short"} SOL + parachute, one transaction` : `${side === SIDE_LONG ? "Long" : "Short"} SOL-PERP`, where: "rollup", state: "todo" });
  fns.push(async () => {
    const f = await c.erFeed();
    if (!f) throw new Error("No price");
    // 0.5% fill tolerance on the live price
    const lim = BigInt(Math.round(f.price * 1e8 * (side === SIDE_LONG ? 1.005 : 0.995)));
    const ixs = [c.openPerpIx(side, collateral, size, lim)];
    if (parachute) {
      const s = get().series.find((x) => x.id === parachute.seriesId)!;
      const q = quoteBps(touchFairBps(f.price, s.barrier, s.volBps, s.expiry - Date.now() / 1000), s.marginBps);
      if (q == null) throw new Error("That crash market is paused right now");
      const fresh = premiumFor(parachute.cover, q);
      ixs.push(c.buyIx(parachute.seriesId, parachute.cover, (fresh * 105n) / 100n + 1000n));
    }
    return erRetry(() => c.sendEr(ixs), ER_RETRY);
  });
  const armed = (st.trader?.armedUntil ?? 0) > Date.now() / 1000 + 3600;
  if (!armed) {
    steps.push({ label: "Arm the 100ms order watcher (TP / SL / liquidation)", where: "rollup", state: "todo" });
    fns.push(() => erRetry(() => c.sendEr([c.armTraderIx(BigInt(Date.now()))]), ER_RETRY));
  }
  await run(steps, onProgress, fns);
  toast("ok", parachute ? "Position open, parachute packed." : "Position open.");
}

export async function closePerp(bps = 10_000) {
  const c = get().client;
  await c.sendEr([c.closePerpIx(0n, bps)]);
  toast("ok", bps === 10_000 ? "Position closed into your balance" : `Closed ${bps / 100}% into your balance`);
  refreshAll();
}
export async function changeMargin(add: boolean, amount: bigint) {
  const c = get().client;
  await c.sendEr([c.marginIx(add, amount)]);
  toast("ok", add ? "Margin added" : "Margin removed");
  refreshAll();
}
/** Set TP/SL (USD prices; 0 clears). The rollup crank watches them every 100ms. */
export async function setOrders(tp: number, sl: number) {
  const c = get().client;
  const ixs = [c.setOrdersIx(BigInt(Math.round(tp * 1e8)), BigInt(Math.round(sl * 1e8)))];
  if ((get().trader?.armedUntil ?? 0) < Date.now() / 1000 + 3600) ixs.unshift(c.armTraderIx(BigInt(Date.now())));
  await c.sendEr(ixs);
  toast("ok", tp || sl ? "Orders set — watched every 100ms in the rollup" : "Orders cleared");
  refreshAll();
}

/** Sell `cover` of YES back to the pool at the live bid (0.5% tolerance). */
export async function sellCover(seriesId: bigint, cover: bigint) {
  const c = get().client;
  const s = get().series.find((x) => x.id === seriesId)!;
  const f = await c.erFeed(s.asset);
  if (!f) throw new Error("No price");
  const refund = refundFor(cover, bidBps(touchFairBps(f.price, s.barrier, s.volBps, s.expiry - Date.now() / 1000), s.marginBps));
  await c.sendEr([c.sellIx(seriesId, cover, (refund * 995n) / 1000n)]);
  toast("ok", `Sold back for about $${(Number(refund) / 1e6).toFixed(2)}`);
  refreshAll();
}

export async function claim(seriesId: bigint) {
  const c = get().client;
  const sig = await c.sendEr([c.claimIx(seriesId)]);
  toast("ok", "Claimed into your balance");
  refreshUser();
  return sig;
}

export async function withdraw(amount: bigint, onProgress: Progress) {
  const c = get().client;
  const before = get().usdc;
  await run([{ label: "Withdraw (commit + Magic Action)", where: "rollup", state: "todo" }, { label: "USDC lands in your wallet", where: "solana", state: "todo" }], onProgress, [
    () => c.sendErWallet([c.withdrawIx(amount)]),
    async () => {
      for (let i = 0; i < 40; i++) {
        if ((await c.usdc()) >= before + amount) return;
        await sleep(1500);
      }
      throw new Error("Payout is taking longer than usual — it will land shortly");
    },
  ]);
  toast("ok", `$${(Number(amount) / 1e6).toFixed(2)} sent to your wallet`);
}

export async function faucet() {
  const c = get().client;
  await c.sendBase([c.faucetIx()]);
  toast("ok", "1,000 test USDC added");
  refreshUser();
}

export async function lpDeposit(amount: bigint) {
  const st = get();
  const c = st.client;
  const ixs = [];
  if (st.usdc < amount && !IS_MAINNET) ixs.push(c.faucetIx());
  ixs.push(c.lpDepositIx(amount));
  await c.sendBase(ixs);
  toast("ok", "Deposited into the pool");
  refreshAll();
}
export async function lpRequestExit(shares: bigint) {
  const c = get().client;
  await c.sendBase([c.lpRequestExitIx(shares)]);
  toast("ok", "Exit queued");
  refreshAll();
}
export async function lpExit() {
  const c = get().client;
  await c.sendBase([c.lpExitIx()]);
  toast("ok", "Withdrawn from the pool");
  refreshAll();
}
export { msg };

/** Devnet SOL for fees, straight from the RPC faucet (works for guest wallets: no popup). */
export async function airdropSol() {
  const st = get();
  const me = st.wallet?.publicKey;
  if (!me) return;
  const viaApi = async () => {
    const r = await fetch("/api/sol", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: me.toBase58() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error ?? "faucet failed");
  };
  const viaRpc = async () => {
    const sig = await st.client.base.requestAirdrop(me, 1_000_000_000);
    const bh = await st.client.base.getLatestBlockhash("confirmed");
    await st.client.base.confirmTransaction({ signature: sig, ...bh }, "confirmed");
  };
  try {
    await viaApi().catch(viaRpc);
    toast("ok", "Devnet SOL added for fees");
  } catch {
    toast("err", "The devnet faucet is busy. Opening faucet.solana.com with your address");
    window.open(`https://faucet.solana.com/?address=${me.toBase58()}`, "_blank", "noopener");
  }
  refreshUser();
}
