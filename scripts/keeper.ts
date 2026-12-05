// Keeper: keeps every live watcher's crank alive (a program upgrade drops scheduled tasks) and
// commits ended watchers to Solana with `settle`. Users never wait on it: claims pay out in the
// ER as soon as the crank calls the touch. Anyone can run this. Usage: tsx scripts/keeper.ts [--once]
import { admin, sleep } from "./lib";
import { traderPnl, traderFunding, PERP } from "../app/src/chain/client";
import { openSeries, startWatch, WEEKLY } from "./series";

const a = admin();
const once = process.argv.includes("--once");
const lastRuns = new Map<string, bigint>();
if ((await a.escrowBalance()) < 5_000_000) await a.sendBase(a.escrowTopUpIxs(20_000_000));

// SOL-PERP: liquidate underwater positions (checked every 250ms against the ER feed), and book
// traders' net PnL into the pool on Solana once a minute when it changed.
let lastSynced: bigint | null = null;
let lastSyncAt = 0;
(async function perpLoop() {
  let traders: Awaited<ReturnType<typeof a.allTraders>> = [];
  let listedAt = 0;
  for (;;) {
    try {
      if (Date.now() - listedAt > 3000) {
        traders = (await a.allTraders()).filter((x) => x.t.side !== 0);
        listedAt = Date.now();
      }
      const [f, m] = await Promise.all([a.erFeed(), a.perpMarket()]);
      if (f) {
        for (const { key, t } of traders) {
          const equity = Number(t.collateral) + traderPnl(t, f.price) - traderFunding(t, m);
          if (equity <= (Number(t.size) * PERP.maintBps) / 1e4) {
            await a.sendEr([a.liquidateIx(key)]).then(
              () => console.log(`liquidated ${key.toBase58().slice(0, 8)} at ${f.price}`),
              () => {},
            );
            listedAt = 0;
          }
        }
      }
      if (Date.now() - lastSyncAt > 60_000) {
        const m = await a.perpMarket();
        if (m && m.netPnl !== lastSynced) {
          const v = await a.perpVault();
          if (v && v.syncedNet !== m.netPnl) {
            await a.sendEr([a.syncPerpsIx()]);
            console.log(`perps synced: net ${m.netPnl}`);
          }
          lastSynced = m.netPnl;
        }
        lastSyncAt = Date.now();
      }
    } catch (e: any) {
      console.log("perps:", e.message?.slice(0, 140));
    }
    await sleep(250);
  }
})();

for (;;) {
  const series = await a.allSeries();
  const now = Date.now() / 1000;
  for (const s of series.filter((x) => !x.settled)) {
    const k = s.id.toString();
    const w = await a.watcher(s.id);
    if (!w) continue;
    try {
      if (w.status === 0 && now < s.expiry) {
        const prev = lastRuns.get(k);
        if (prev !== undefined && w.crankRuns === prev) {
          console.log(`#${k} crank stalled, restarting`);
          await startWatch(s.id);
        }
        lastRuns.set(k, w.crankRuns);
      } else if (w.status === 0) {
        await a.sendEr([a.tickIx(s.id)]); // past expiry with no crank: one tick closes it
        console.log(`#${k} ticked past expiry`);
      } else if (!w.settleSent) {
        await a.sendEr([a.settleIx(s.id)]);
        console.log(`#${k} ${w.status === 1 ? "TOUCHED" : "expired"}: settle committed`);
      } else if (now - w.endedAt > 45) {
        await a.sendEr([a.rearmIx(s.id)]);
        console.log(`#${k} settle not on Solana yet: re-armed`);
      }
    } catch (e: any) {
      console.log(`#${k}`, e.message?.slice(0, 160));
    }
  }
  // keep the desk stocked: the weekly ladder, and one short demo series near spot
  const open = (await a.allSeries()).filter((x) => !x.settled && x.expiry - now > 300);
  try {
    for (const spec of WEEKLY) if (!open.some((x) => x.dropBps === spec.dropBps && x.asset === (spec.asset ?? 0))) await openSeries([spec]);
    if (!open.some((x) => x.dropBps < 500 && x.asset === 0)) await openSeries([{ dropBps: 25, durationSecs: 20 * 60, capacity: 5_000_000_000n, volBps: 7000, marginBps: 2000 }]);
  } catch (e: any) {
    console.log("roll:", e.message?.slice(0, 160));
  }
  if (once) break;
  await sleep(10_000);
}
