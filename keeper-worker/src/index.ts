// Parachute keeper on Cloudflare Workers: one pass every minute (cron).
// Same jobs as scripts/keeper.ts: restart stalled cranks, close ended markets, settle them on
// Solana, keep the weekly ladder and the 20-minute demo market open, back up perp liquidations
// and book perp PnL into the pool. Prices, touches and payouts never wait on it.
import { Keypair } from "@solana/web3.js";
import { ParachuteClient, keypairWallet, traderPnl, traderFunding, PERP } from "../../app/src/chain/client";

type Env = { ADMIN_SECRET: string; RUN_TOKEN: string };
type Spec = { dropBps: number; durationSecs: number; capacity: bigint; volBps: number; marginBps: number; asset?: number };
const WEEKLY: Spec[] = [
  { dropBps: 1000, durationSecs: 7 * 86400, capacity: 40_000_000_000n, volBps: 7000, marginBps: 2000 },
  { dropBps: 2000, durationSecs: 7 * 86400, capacity: 40_000_000_000n, volBps: 8500, marginBps: 2000 },
  { dropBps: 3000, durationSecs: 7 * 86400, capacity: 40_000_000_000n, volBps: 10000, marginBps: 2000 },
  { dropBps: 1000, durationSecs: 7 * 86400, capacity: 20_000_000_000n, volBps: 5000, marginBps: 2000, asset: 1 },
  { dropBps: 1000, durationSecs: 7 * 86400, capacity: 20_000_000_000n, volBps: 6500, marginBps: 2000, asset: 2 },
];
const DEMO: Spec = { dropBps: 25, durationSecs: 20 * 60, capacity: 5_000_000_000n, volBps: 7000, marginBps: 2000 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const msg = (e: any) => String(e?.message ?? e).slice(0, 160);

async function startWatch(a: ParachuteClient, id: bigint) {
  for (let i = 0; i < 10 && !(await a.watcher(id).catch(() => null)); i++) await sleep(1500);
  for (let i = 0; i < 10; i++) {
    try {
      await a.sendEr([a.startWatchIx(id, BigInt(Date.now()) * 1000n + id)]);
      console.log(`watcher #${id} cranking`);
      return;
    } catch (e) {
      if (i === 9) throw e;
      await sleep(1500);
    }
  }
}

async function openSeries(a: ParachuteClient, spec: Spec) {
  const pool = await a.pool();
  if (!pool) throw new Error("no pool");
  const id = pool.seriesCount;
  await a.sendBase(a.createSeriesIxs(id, spec));
  console.log(`opened #${id}: ${["SOL", "BTC", "ETH"][spec.asset ?? 0]} -${spec.dropBps / 100}%`);
  await startWatch(a, id);
}

async function perps(a: ParachuteClient) {
  const traders = (await a.allTraders()).filter((x) => x.t.side !== 0);
  const [f, m] = await Promise.all([a.erFeed(), a.perpMarket()]);
  if (f && m) {
    for (const { key, t } of traders) {
      const equity = Number(t.collateral) + traderPnl(t, f.price) - traderFunding(t, m);
      if (equity <= (Number(t.size) * PERP.maintBps) / 1e4) {
        await a.sendEr([a.liquidateIx(key)]).then(() => console.log(`liquidated ${key.toBase58().slice(0, 8)}`), () => {});
      }
    }
  }
  if (m) {
    const v = await a.perpVault();
    if (v && v.syncedNet !== m.netPnl) {
      await a.sendEr([a.syncPerpsIx()]);
      console.log(`perps synced: net ${m.netPnl}`);
    }
  }
}

async function markets(a: ParachuteClient) {
  const series = (await a.allSeries()).filter((x) => !x.settled);
  const now = Date.now() / 1000;
  const live: { id: bigint; runs: bigint }[] = [];
  for (const s of series) {
    const w = await a.watcher(s.id);
    if (!w) continue;
    const k = s.id.toString();
    try {
      if (w.status === 0 && now < s.expiry) live.push({ id: s.id, runs: w.crankRuns });
      else if (w.status === 0) { await a.sendEr([a.tickIx(s.id)]); console.log(`#${k} ticked past expiry`); }
      else if (!w.settleSent) { await a.sendEr([a.settleIx(s.id)]); console.log(`#${k} ${w.status === 1 ? "TOUCHED" : "expired"}: settle committed`); }
      else if (now - w.endedAt > 45) { await a.sendEr([a.rearmIx(s.id)]); console.log(`#${k} re-armed settle`); }
    } catch (e) {
      console.log(`#${k}`, msg(e));
    }
  }
  // A live crank moves 10 times a second: if its counter hasn't moved in 3 s it's stalled.
  if (live.length) {
    await sleep(3000);
    for (const { id, runs } of live) {
      const w = await a.watcher(id).catch(() => null);
      if (w && w.status === 0 && w.crankRuns === runs) {
        console.log(`#${id} crank stalled, restarting`);
        await startWatch(a, id).catch((e) => console.log(`#${id} restart`, msg(e)));
      }
    }
  }
  const open = (await a.allSeries()).filter((x) => !x.settled && x.expiry - now > 300);
  for (const spec of WEEKLY) if (!open.some((x) => x.dropBps === spec.dropBps && x.asset === (spec.asset ?? 0))) await openSeries(a, spec);
  if (!open.some((x) => x.dropBps < 500 && x.asset === 0)) await openSeries(a, DEMO);
}

async function pass(env: Env) {
  const a = new ParachuteClient(keypairWallet(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(env.ADMIN_SECRET)))));
  if ((await a.escrowBalance()) < 5_000_000) await a.sendBase(a.escrowTopUpIxs(20_000_000));
  await Promise.all([
    perps(a).catch((e) => console.log("perps:", msg(e))),
    markets(a).catch((e) => console.log("markets:", msg(e))),
  ]);
}

export default {
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(pass(env));
  },
  // GET /run triggers one pass by hand (for checking it works).
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const u = new URL(req.url);
    if (u.pathname !== "/run" || !env.RUN_TOKEN || u.searchParams.get("t") !== env.RUN_TOKEN) return new Response("parachute keeper");
    const logs: string[] = [];
    const orig = console.log;
    console.log = (...x: any[]) => { logs.push(x.join(" ")); orig(...x); };
    const t = Date.now();
    await pass(env);
    console.log = orig;
    return new Response(logs.concat(`done in ${Date.now() - t} ms`).join("\n"));
  },
};
