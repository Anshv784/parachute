// Open cover series and start their 100ms watchers. Usage:
//   tsx scripts/series.ts weekly            -> SOL -10/-20/-30%, 7 days
//   tsx scripts/series.ts demo [bps] [mins] -> a short series near spot (default -0.4%, 30 min)
import { admin, sleep } from "./lib";

type Spec = { dropBps: number; durationSecs: number; capacity: bigint; volBps: number; marginBps: number; asset?: number };
export const WEEKLY: Spec[] = [
  { dropBps: 1000, durationSecs: 7 * 86400, capacity: 40_000_000_000n, volBps: 7000, marginBps: 2000 },
  { dropBps: 2000, durationSecs: 7 * 86400, capacity: 40_000_000_000n, volBps: 8500, marginBps: 2000 },
  { dropBps: 3000, durationSecs: 7 * 86400, capacity: 40_000_000_000n, volBps: 10000, marginBps: 2000 },
  { dropBps: 1000, durationSecs: 7 * 86400, capacity: 20_000_000_000n, volBps: 5000, marginBps: 2000, asset: 1 },
  { dropBps: 1000, durationSecs: 7 * 86400, capacity: 20_000_000_000n, volBps: 6500, marginBps: 2000, asset: 2 },
];

export async function openSeries(specs: Spec[]) {
  const a = admin();
  const ids: bigint[] = [];
  for (const spec of specs) {
    const pool = await a.pool();
    if (!pool) throw new Error("no pool: run setup first");
    const id = pool.seriesCount;
    await a.sendBase(a.createSeriesIxs(id, spec));
    console.log(`series #${id}: ${["SOL", "BTC", "ETH"][spec.asset ?? 0]} -${spec.dropBps / 100}% for ${spec.durationSecs / 3600}h, capacity ${Number(spec.capacity) / 1e6}`);
    ids.push(id);
  }
  for (const id of ids) await startWatch(id);
  return ids;
}

export async function startWatch(id: bigint) {
  const a = admin();
  for (let i = 0; i < 10 && !(await a.watcher(id).catch(() => null)); i++) await sleep(1500); // learns the asset
  for (let i = 0; i < 20; i++) {
    try {
      const sig = await a.sendEr([a.startWatchIx(id, BigInt(Date.now()) * 1000n + id)]);
      console.log(`  watcher #${id} cranking every 100ms (${sig.slice(0, 12)}…)`);
      break;
    } catch (e: any) {
      if (i === 19) throw e;
      await sleep(1500);
    }
  }
  const before = (await a.watcher(id))?.crankRuns ?? 0n;
  await sleep(3000);
  const after = (await a.watcher(id))?.crankRuns ?? 0n;
  console.log(`  crank runs in 3s: ${after - before}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, bps, mins] = process.argv.slice(2);
  if (mode === "weekly") await openSeries(WEEKLY);
  else if (mode === "demo") await openSeries([{ dropBps: +(bps ?? 40), durationSecs: +(mins ?? 30) * 60, capacity: 5_000_000_000n, volBps: 7000, marginBps: 2000, asset: +(process.argv[5] ?? 0) }]);
  else if (mode === "watch") await startWatch(BigInt(bps));
  else console.log("usage: series.ts weekly | demo [bps] [mins] | watch <id>");
}
