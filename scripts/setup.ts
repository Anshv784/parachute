// One-time devnet setup: test USDC mint, pool, seed liquidity. Idempotent.
import { admin } from "./lib";
import { USDC_MINT } from "../app/src/chain/config";

const SEED = 150_000_000_000n; // $150k of test USDC into the pool
const a = admin();
console.log("admin", a.me.toBase58(), (await a.base.getBalance(a.me)) / 1e9, "SOL");
if (!(await a.base.getAccountInfo(USDC_MINT))) {
  await a.sendBase([a.initMintIx()]);
  console.log("test USDC mint", USDC_MINT.toBase58());
}
if (!(await a.pool())) {
  await a.sendBase([a.initPoolIx()]);
  console.log("pool created");
}
const lp = await a.lp();
if (!lp || lp.shares === 0n) {
  await a.sendBase([a.adminMintIx(SEED), a.lpDepositIx(SEED)]);
  console.log("seeded pool with", Number(SEED) / 1e6);
}
console.log(await a.pool());
