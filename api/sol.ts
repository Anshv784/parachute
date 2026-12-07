// Devnet SOL for fees: sends 0.05 SOL to a wallet that has less than that. Signed by a dedicated
// faucet key (FAUCET_SECRET, base58 or JSON array), never the program admin.
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import bs58 from "bs58";

const ENV: Record<string, string | undefined> = (globalThis as any).__DEV_ENV ?? process.env;
const AMOUNT = 0.05 * LAMPORTS_PER_SOL;

function faucetKey() {
  const raw = (ENV.FAUCET_SECRET ?? "").trim();
  return Keypair.fromSecretKey(raw.startsWith("[") ? Uint8Array.from(JSON.parse(raw)) : bs58.decode(raw));
}

export default async function handler(req: any, res: any) {
  res.setHeader("Content-Type", "application/json");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    const to = new PublicKey(body.address);
    const conn = new Connection(ENV.BASE_RPC ?? ENV.VITE_BASE_RPC ?? "https://api.devnet.solana.com", "confirmed");
    if ((await conn.getBalance(to)) >= AMOUNT) return res.status(200).json({ ok: true, skipped: "already has SOL for fees" });
    const kp = faucetKey();
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: to, lamports: AMOUNT }));
    const sig = await conn.sendTransaction(tx, [kp]);
    const bh = await conn.getLatestBlockhash("confirmed");
    await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
    return res.status(200).json({ ok: true, sig });
  } catch (e: any) {
    return res.status(400).json({ error: e?.message ?? "failed" });
  }
}
