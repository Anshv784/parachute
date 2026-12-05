// Print a series + its live watcher. Usage: tsx scripts/peek.ts <id>
import { admin } from "./lib";
const a = admin();
const id = BigInt(process.argv[2] ?? 0);
const s = await a.series(id);
const w = await a.watcher(id);
const f = await a.erFeed();
console.log({ series: s && { barrier: s.barrier, spotOpen: s.spotOpen, expiry: new Date(s.expiry * 1000).toISOString(), status: s.status, settled: s.settled, sold: s.soldCover, prints: s.prints }, watcher: w && { status: w.status, last: w.lastPrice, low: w.low, high: w.high, prints: w.prints, crankRuns: w.crankRuns, below: w.belowPrints, sold: w.soldCover, settleSent: w.settleSent, hash: w.tickHash.slice(0, 16) }, feed: f });
