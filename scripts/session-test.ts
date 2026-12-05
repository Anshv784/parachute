// One-click trading + order crank on devnet:
// wallet opens a session -> the session key trades in the ER (no wallet signature) -> it arms the
// 100ms order crank -> set TP/SL, partial close, add/remove margin -> session key can't withdraw.
import { Keypair } from "@solana/web3.js";
import { admin, check, clientFor, fund, sleep, testKey, usd } from "./lib";
import { SIDE_LONG } from "../app/src/chain/client";
import { premiumFor, quoteBps, touchFairBps } from "../app/src/lib/math";

const a = admin();
const u = clientFor(testKey(`sess-${Date.now().toString(36)}`));
console.log("wallet", u.me.toBase58());
await fund(a, u.me, 0.08);
await u.sendBase([u.faucetIx(), ...u.openAccountIxs()]);
await u.sendBase([u.depositIx(400_000_000n), ...u.openTraderIxs()]);
const sk = Keypair.generate();
await u.sendBase(u.openSessionIxs(sk.publicKey, 3600));
u.session = sk;
console.log("session key", sk.publicKey.toBase58());

async function er<T>(label: string, f: () => Promise<T>, tries = 12): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const t = Date.now();
      const r = await f();
      console.log(`  ${label}: ${Date.now() - t}ms`);
      return r;
    } catch (e: any) {
      if (i >= tries) throw e;
      console.log("  retry", label, e.message?.slice(0, 100), (e.logs ?? []).filter((l: string) => /Error|failed/.test(l)).slice(-1).join(""));
      await sleep(1500);
    }
  }
}

// YES bought by the session key
const s = (await u.allSeries()).filter((x) => !x.settled && x.dropBps === 1000)[0];
const f = (await u.erFeed())!;
const q = quoteBps(touchFairBps(f.price, s.barrier, s.volBps, s.expiry - Date.now() / 1000), s.marginBps)!;
await er("session buys YES", () => u.sendEr([u.buyIx(s.id, 20_000_000n, (premiumFor(20_000_000n, q) * 110n) / 100n + 1000n)]));
check((await u.ledger())!.positions.some((p) => p.active && p.seriesId === s.id), "YES position held");

// a perp long by the session key, then arm the crank
await er("session opens 5x long", () => u.sendEr([u.openPerpIx(SIDE_LONG, 50_000_000n, 250_000_000n)]));
await er("arm order crank", () => u.sendEr([u.armTraderIx(BigInt(Date.now()))]));
let t = (await u.trader())!;
check(t.armedUntil > Date.now() / 1000 + 86400, `crank armed until ${new Date(t.armedUntil * 1000).toISOString()}`);

// partial close + margin
await er("close 50%", () => u.sendEr([u.closePerpIx(0n, 5_000)]));
t = (await u.trader())!;
check(t.size === 125_000_000n && t.collateral === 25_000_000n, `half closed: ${usd(t.size)} left`);
await er("add $10 margin", () => u.sendEr([u.marginIx(true, 10_000_000n)]));
await er("remove $5 margin", () => u.sendEr([u.marginIx(false, 5_000_000n)]));
t = (await u.trader())!;
check(t.collateral === 30_000_000n, `collateral ${usd(t.collateral)}`);

// TP just above the market: the crank should close it on its own
const px = (await u.erFeed())!.price;
const tp = BigInt(Math.round(px * 1.0004 * 1e8));
const sl = BigInt(Math.round(px * 0.95 * 1e8));
await er("set TP +0.04% / SL -5%", () => u.sendEr([u.setOrdersIx(tp, sl)]));
console.log(`  waiting for the crank to fire TP at ${Number(tp) / 1e8} (SOL ${px})…`);
for (let i = 0; i < 240; i++) {
  t = (await u.trader())!;
  if (t.side === 0) {
    check(true, `crank closed the position by TP after ~${i}s; realized ${usd(t.realized)}`);
    break;
  }
  if (i === 239) console.log("  TP not reached in 4 min (SOL didn't rise 0.04%); orders still armed");
  await sleep(1000);
}

// the session key must not be able to withdraw
try {
  await u.sendEr([u.withdrawIx(1_000_000n)]);
  console.log("  !! session withdraw went through");
} catch (e: any) {
  check(true, `session key can't withdraw (${e.message.slice(0, 60)})`);
}
