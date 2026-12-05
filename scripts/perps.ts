// SOL-PERP ops on devnet.
//   tsx scripts/perps.ts init [capacityUsd]   admin: add LP capital, reserve perp capacity, delegate the book
//   tsx scripts/perps.ts e2e                  fresh user: open trader, long 10x, close; sell back cover; sync to Solana
//   tsx scripts/perps.ts book                 print the book
import { admin, check, clientFor, fund, sleep, testKey, usd } from "./lib";
import { SIDE_LONG, SIDE_SHORT, perpPda, traderPnl, liqPrice } from "../app/src/chain/client";
import { bidBps, touchFairBps } from "../app/src/lib/math";

const a = admin();
const [cmd, arg] = process.argv.slice(2);

async function erRetry<T>(f: () => Promise<T>, tries = 12): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e: any) {
      if (i >= tries) throw e;
      console.log("  retry:", e.message?.slice(0, 120), (e.logs ?? []).slice(-2).join(" | "));
      await sleep(1500);
    }
  }
}

async function book() {
  const m = await a.perpMarket();
  const v = await a.perpVault();
  const p = await a.pool();
  console.log("book", m && Object.fromEntries(Object.entries(m).map(([k, x]) => [k, typeof x === "bigint" ? usd(x) : x])));
  console.log("vault", v, "pool free", usd(p!.free), "reserved", usd(p!.reserved));
}

if (cmd === "init") {
  const cap = BigInt(Number(arg ?? 100_000) * 1e6);
  const v1 = await a.base.getAccountInfo((await import("../app/src/chain/client")).perpVaultV1Pda());
  if (v1) {
    await a.sendBase([a.retirePerpsV1Ix()]).then(() => console.log("v1 capacity returned to the pool"), (e) => console.log("v1:", e.message?.slice(0, 120)));
  }
  const p = (await a.pool())!;
  if (p.free < cap + 50_000_000_000n) {
    const add = cap + 100_000_000_000n;
    await a.sendBase([a.adminMintIx(add), a.lpDepositIx(add)]);
    console.log(`LP deposit ${usd(add)}`);
  }
  await a.sendBase(a.initPerpsIxs(cap));
  check(await a.isDelegated(perpPda()), `perp book delegated, capacity ${usd(cap)}`);
  await book();
} else if (cmd === "book") {
  await book();
  for (const { key, t } of await a.allTraders()) console.log(key.toBase58().slice(0, 8), t.side, usd(t.size), usd(t.collateral), t.entry);
} else if (cmd === "e2e") {
  const u = clientFor(testKey(`trader-${Date.now().toString(36)}`));
  console.log("user", u.me.toBase58());
  await fund(a, u.me, 0.06);
  await u.sendBase([u.faucetIx(), ...u.openAccountIxs()]);
  await u.sendBase([u.depositIx(500_000_000n), ...u.openTraderIxs()]);
  console.log("account + trader open, $500 deposited");

  // 10x long, $100 collateral
  let t = Date.now();
  await erRetry(() => u.sendEr([u.openPerpIx(SIDE_LONG, 100_000_000n, 1_000_000_000n)]));
  let tr = (await u.trader())!;
  check(tr.side === SIDE_LONG && tr.size === 1_000_000_000n, `long $1,000 @ ${tr.entry} in ${Date.now() - t}ms; liq ${liqPrice(1, tr.entry, 1000, 100).toFixed(3)}`);
  const m0 = (await u.perpMarket())!;
  await sleep(3000);
  const f = (await u.erFeed())!;
  console.log(`  pnl now ${(traderPnl(tr, f.price) / 1e6).toFixed(4)} at ${f.price}`);
  t = Date.now();
  await erRetry(() => u.sendEr([u.closePerpIx()]));
  tr = (await u.trader())!;
  const l = (await u.ledger())!;
  check(tr.side === 0, `closed in ${Date.now() - t}ms; realized ${usd(tr.realized)}; balance ${usd(l.balance)}`);
  const m1 = (await u.perpMarket())!;
  check(m1.trades === m0.trades + 1n && m1.oiLong === m0.oiLong - 1_000_000_000n, "book updated");

  // a short and a cover sell-back
  await erRetry(() => u.sendEr([u.openPerpIx(SIDE_SHORT, 50_000_000n, 250_000_000n)]));
  check((await u.trader())!.side === SIDE_SHORT, "5x short opened (left open)");
  const live = (await u.allSeries()).filter((s) => !s.settled && s.dropBps >= 500).sort((x, y) => x.dropBps - y.dropBps)[0];
  if (live) {
    const fp = (await u.erFeed())!;
    const { premiumFor, quoteBps } = await import("../app/src/lib/math");
    const q = quoteBps(touchFairBps(fp.price, live.barrier, live.volBps, live.expiry - Date.now() / 1000), live.marginBps)!;
    const cover = 100_000_000n;
    await erRetry(() => u.sendEr([u.buyIx(live.id, cover, (premiumFor(cover, q) * 110n) / 100n + 1000n)]));
    const b0 = (await u.ledger())!.balance;
    const bid = bidBps(touchFairBps(fp.price, live.barrier, live.volBps, live.expiry - Date.now() / 1000), live.marginBps);
    console.log(`  bought $100 YES on #${live.id} at ${q / 100}¢, bid now ${bid / 100}¢`);
    await erRetry(() => u.sendEr([u.sellIx(live.id, 40_000_000n, 0n)]));
    const l2 = (await u.ledger())!;
    const pos = l2.positions.find((p) => p.active && p.seriesId === live.id)!;
    check(pos.cover === 60_000_000n && l2.balance > b0, `sold back $40 cover for ${usd(l2.balance - b0)}; $60 left`);
  }

  // book PnL to the pool on Solana
  const before = (await a.perpVault())!;
  await a.sendEr([a.syncPerpsIx()]);
  for (let i = 0; i < 40; i++) {
    const v = (await a.perpVault())!;
    if (v.syncs > before.syncs) {
      check(true, `synced to Solana: net ${usd(v.syncedNet)} (sync #${v.syncs})`);
      break;
    }
    if (i === 39) throw new Error("sync never landed");
    await sleep(1000);
  }
  await book();
} else {
  console.log("usage: perps.ts init [capacityUsd] | e2e | book");
}
