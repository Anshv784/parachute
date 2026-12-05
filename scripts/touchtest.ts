// The crash path: a near-spot series, cover bought at once, then wait for the touch (or expiry),
// claim in the ER, and check the settle Magic Action landed on Solana.
// Usage: tsx scripts/touchtest.ts [dropBps=15] [mins=6]
import { admin, check, clientFor, fund, sleep, testKey, usd } from "./lib";
import { openSeries } from "./series";
import { premiumFor, quoteBps, touchFairBps } from "../app/src/lib/math";

const drop = +(process.argv[2] ?? 15), mins = +(process.argv[3] ?? 6);
const a = admin();
const [id] = await openSeries([{ dropBps: drop, durationSecs: mins * 60, capacity: 2_000_000_000n, volBps: 7000, marginBps: 2000 }]);
const u = clientFor(testKey("touch-user"));
await fund(a, u.me, 0.05);
if (!(await u.bank())) await u.sendBase([u.faucetIx(), ...u.openAccountIxs()]);
if ((await u.usdc()) < 100_000_000n) await u.sendBase([u.faucetIx()]);
await u.sendBase([u.depositIx(100_000_000n)]);
const s = (await u.series(id))!;
const f = (await u.erFeed())!;
const q = quoteBps(touchFairBps(f.price, s.barrier, s.volBps, s.expiry - Date.now() / 1000), s.marginBps)!;
const cover = 100_000_000n;
const prem = premiumFor(cover, q);
for (let i = 0; i < 8; i++) {
  try {
    await u.sendEr([u.buyIx(id, cover, (prem * 110n) / 100n)]);
    break;
  } catch (e: any) {
    console.log("retry buy", e.message.slice(0, 100));
    await sleep(1500);
  }
}
console.log(`bought ${usd(cover)} cover for ~${usd(prem)}; SOL ${f.price}, barrier ${s.barrier.toFixed(4)}; watching…`);
let w = (await u.watcher(id))!;
const t0 = Date.now();
while (w.status === 0) {
  await sleep(1000);
  w = (await u.watcher(id))!;
  if (w.belowPrints) console.log(`  at barrier: ${w.belowPrints} prints, SOL ${w.lastPrice}`);
}
console.log(w.status === 1 ? `TOUCHED at ${w.touchPrice} (touch began ${new Date(w.touchTs * 1000).toISOString()}), called after ${(Date.now() - t0) / 1000}s of watching` : "expired without a touch");
const before = (await u.ledger())!.balance;
await u.sendEr([u.claimIx(id)]);
const after = (await u.ledger())!.balance;
console.log(`claim in ER: balance ${usd(before)} -> ${usd(after)}`);
if (w.status === 1) check(after - before === cover, "payout credited in full");
else check(after === before, "no payout on expiry");
await u.sendEr([u.settleIx(id)]).catch((e) => console.log("settle (maybe keeper did it):", e.message.slice(0, 80)));
for (let i = 0; i < 30; i++) {
  const ss = (await u.series(id))!;
  if (ss.settled) {
    console.log(`series settled on Solana: status ${ss.status}, sold ${usd(ss.soldCover)}, prints ${ss.prints}, hash ${ss.tickHash.slice(0, 16)}…`);
    break;
  }
  await sleep(1000);
}
console.log("pool", await u.pool());
