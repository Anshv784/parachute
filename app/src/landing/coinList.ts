import betas from "../data/betas.json";

/** The memecoins riding under the canopy: real tokens, real logos (CoinGecko, CORS-open). */
const SKIP = new Set(["JUP", "GOAT", "TRUMP"]);
export const COINS = (betas.tokens as { symbol: string; image?: string; beta: number }[])
  .filter((t) => t.image && !SKIP.has(t.symbol))
  .map((t) => ({ symbol: t.symbol, beta: t.beta, image: t.image!.replace("/small/", "/large/") }));
