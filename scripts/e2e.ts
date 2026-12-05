// End to end on devnet as a fresh user: open account, faucet, deposit, buy cover in the ER,
// then withdraw (ER commit + Magic Action payout on Solana). Usage: tsx scripts/e2e.ts <seriesId>
import { admin, check, clientFor, fund, sleep, testKey, usd } from "./lib";
import { premiumFor, quoteBps, touchFairBps } from "../app/src/lib/math";

const id = BigInt(process.argv[2] ?? 0);
const a = admin();
const kp = testKey(`user-${Date.now().toString(36)}`);
const u = clientFor(kp);
console.log("user", u.me.toBase58());
await fund(a, u.me, 0.05);

let t = Date.now();
await u.sendBase([u.faucetIx(), ...u.openAccountIxs()]);
console.log(`open account + faucet on Solana (${Date.now() - t}ms)`);
check(await u.isDelegated((await import("../app/src/chain/client")).ledgerPda(u.me)), "ledger delegated to the ER");

t = Date.now();
await u.sendBase([u.depositIx(200_000_000n)]);
console.log(`deposit $200 (${Date.now() - t}ms)`);

const s = (await u.series(id))!;
const f = (await u.erFeed())!;
const q = quoteBps(touchFairBps(f.price, s.barrier, s.volBps, s.expiry - Date.now() / 1000), s.marginBps)!;
const cover = 50_000_000n;
const prem = premiumFor(cover, q);
console.log(`quote: ${q / 100}% -> ${usd(prem)} for ${usd(cover)} cover (SOL ${f.price}, barrier ${s.barrier})`);
let sig = "";
for (let i = 0; i < 10; i++) {
  t = Date.now();
  try {
    sig = await u.sendEr([u.buyIx(id, cover, (prem * 105n) / 100n)]);
    break;
  } catch (e: any) {
    console.log("  retry buy:", e.message.slice(0, 140), e.logs?.slice(-3));
    await sleep(1500);
  }
}
console.log(`buy in ER (${Date.now() - t}ms) ${sig}`);
const l = (await u.ledger())!;
const pos = l.positions.find((p) => p.active && p.seriesId === id);
check(pos && pos.cover === cover, `position holds ${usd(cover)} cover`);
check(l.balance === 200_000_000n - pos!.premium, `balance ${usd(l.balance)} = $200 - premium ${usd(pos!.premium)}`);
const w = (await u.watcher(id))!;
check(w.soldCover >= cover, `watcher sold cover ${usd(w.soldCover)}`);

const before = await u.usdc();
t = Date.now();
sig = await u.sendEr([u.withdrawIx(20_000_000n)]);
console.log(`withdraw $20 in ER (${Date.now() - t}ms) ${sig}`);
for (let i = 0; i < 60; i++) {
  const now = await u.usdc();
  if (now >= before + 20_000_000n) {
    console.log(`  payout landed on Solana after ${Date.now() - t}ms`);
    break;
  }
  if (i === 59) throw new Error("payout never landed");
  await sleep(1000);
}
check((await u.bank())!.paidOut === 20_000_000n, "bank.paid_out advanced by the Magic Action");
console.log("E2E OK", u.me.toBase58());
