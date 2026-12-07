// Bag scanning: a wallet's real mainnet holdings (read-only), priced by Jupiter, matched to the
// measured beta of each memecoin. Unknown tokens get a conservative estimated beta.
import { Connection, PublicKey } from "@solana/web3.js";
import { MAINNET_SCAN_RPC } from "../chain/config";
import betas from "../data/betas.json";

export interface Holding { mint: string; symbol: string; name: string; image: string; amount: number; price: number; value: number; beta: number; measured: boolean; include: boolean }

const SOL_MINT = "So11111111111111111111111111111111111111112";
const STABLES = new Set(["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA"]);
export const DEFAULT_BETA = 1.2;
const T = betas.tokens as { mint: string; symbol: string; name: string; image: string; beta: number }[];
const byMint = new Map(T.filter((t) => t.mint).map((t) => [t.mint, t]));

export const knownTokens = () => [{ mint: SOL_MINT, symbol: "SOL", name: "Solana", image: "https://assets.coingecko.com/coins/images/4128/small/solana.png", beta: 1 }, ...T.filter((t) => t.mint && t.beta >= 0.6)];

async function prices(mints: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (let i = 0; i < mints.length; i += 50) {
    let j: any = null;
    for (let tries = 0; tries < 4 && !j; tries++) {
      const r = await fetch(`https://lite-api.jup.ag/price/v3?ids=${mints.slice(i, i + 50).join(",")}`).catch(() => null);
      if (r?.ok) j = await r.json();
      else await new Promise((res) => setTimeout(res, 600 * (tries + 1)));
    }
    if (!j) continue;
    for (const [m, v] of Object.entries<any>(j)) if (v?.usdPrice) out[m] = +v.usdPrice;
  }
  return out;
}

async function meta(mints: string[]): Promise<Record<string, { symbol: string; name: string; icon: string }>> {
  const out: Record<string, { symbol: string; name: string; icon: string }> = {};
  try {
    const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mints.slice(0, 100).join(",")}`);
    if (r.ok) for (const t of await r.json()) out[t.id] = { symbol: t.symbol, name: t.name, icon: t.icon ?? "" };
  } catch {
    /* names are cosmetic */
  }
  return out;
}

/** SOL + token amounts: Jupiter's public holdings API (no key), falling back to an RPC. */
async function holdings(address: string): Promise<Map<string, number>> {
  const amounts = new Map<string, number>();
  try {
    const r = await fetch(`https://lite-api.jup.ag/ultra/v1/holdings/${address}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    if (j.uiAmount > 0) amounts.set(SOL_MINT, +j.uiAmount);
    for (const [mint, accs] of Object.entries<any[]>(j.tokens ?? {})) {
      if (STABLES.has(mint)) continue;
      const amt = accs.reduce((s, a) => s + (a.excludeFromNetWorth ? 0 : +a.uiAmount || 0), 0);
      if (amt > 0) amounts.set(mint, (amounts.get(mint) ?? 0) + amt);
    }
    return amounts;
  } catch {
    /* fall through to RPC */
  }
  const owner = new PublicKey(address);
  const conn = new Connection(MAINNET_SCAN_RPC, "confirmed");
  const programs = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
  const [lamports, ...accs] = await Promise.all([conn.getBalance(owner), ...programs.map((p) => conn.getParsedTokenAccountsByOwner(owner, { programId: new PublicKey(p) }))]);
  for (const res of accs)
    for (const a of res.value) {
      const info = (a.account.data as any).parsed?.info;
      const amt = info?.tokenAmount?.uiAmount ?? 0;
      if (amt > 0 && !STABLES.has(info.mint)) amounts.set(info.mint, (amounts.get(info.mint) ?? 0) + amt);
    }
  if (lamports > 0) amounts.set(SOL_MINT, lamports / 1e9);
  return amounts;
}

export async function scanWallet(address: string): Promise<Holding[]> {
  new PublicKey(address.trim()); // throws on a bad address
  const all = await holdings(address.trim());
  // price known memecoins first, then the rest (capped: some wallets hold thousands of dust tokens)
  const amounts = new Map([...all].sort((a, b) => Number(byMint.has(b[0]) || b[0] === SOL_MINT) - Number(byMint.has(a[0]) || a[0] === SOL_MINT)).slice(0, 200));
  const mints = [...amounts.keys()];
  const [px, md] = await Promise.all([prices(mints), meta(mints.filter((m) => !byMint.has(m) && m !== SOL_MINT))]);
  const out: Holding[] = [];
  for (const m of mints) {
    const price = px[m];
    if (!price) continue;
    const amount = amounts.get(m)!;
    const value = amount * price;
    if (value < 1) continue;
    const known = byMint.get(m);
    const isSol = m === SOL_MINT;
    out.push({
      mint: m,
      symbol: isSol ? "SOL" : known?.symbol ?? md[m]?.symbol ?? m.slice(0, 4),
      name: isSol ? "Solana" : known?.name ?? md[m]?.name ?? "Unknown token",
      image: isSol ? knownTokens()[0].image : known?.image ?? md[m]?.icon ?? "",
      amount, price, value,
      beta: isSol ? 1 : known?.beta ?? DEFAULT_BETA,
      measured: isSol || !!known,
      include: true,
    });
  }
  return out.sort((a, b) => b.value - a.value);
}

/** Value-weighted beta and the SOL-equivalent exposure of a bag. */
export function bagStats(h: Holding[]) {
  const inc = h.filter((x) => x.include);
  const value = inc.reduce((s, x) => s + x.value, 0);
  const exposure = inc.reduce((s, x) => s + x.value * x.beta, 0);
  return { value, exposure, beta: value ? exposure / value : 0 };
}
