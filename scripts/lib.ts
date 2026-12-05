// Shared bits for the node scripts.
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram } from "@solana/web3.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { ParachuteClient, keypairWallet } from "../app/src/chain/client";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const loadKey = (path: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path.replace("~", homedir()), "utf8"))));
export const admin = () => new ParachuteClient(keypairWallet(loadKey("~/.config/solana/parachute-devnet.json")));
const TMP = new URL("./.tmp/", import.meta.url).pathname;
export function testKey(name: string): Keypair {
  if (!existsSync(TMP)) mkdirSync(TMP, { recursive: true });
  const p = `${TMP}${name}.json`;
  if (existsSync(p)) return loadKey(p);
  const kp = Keypair.generate();
  writeFileSync(p, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}
export const clientFor = (kp: Keypair) => new ParachuteClient(keypairWallet(kp));
export async function fund(a: ParachuteClient, to: PublicKey, sol = 0.1) {
  const bal = await a.base.getBalance(to);
  if (bal >= sol * LAMPORTS_PER_SOL * 0.5) return;
  await a.sendBase([SystemProgram.transfer({ fromPubkey: a.me, toPubkey: to, lamports: Math.round(sol * LAMPORTS_PER_SOL) })]);
}
export const usd = (v: bigint) => `$${(Number(v) / 1e6).toFixed(2)}`;
export function check(cond: unknown, msg: string) {
  if (!cond) throw new Error(`CHECK FAILED: ${msg}`);
  console.log(`  ok  ${msg}`);
}
