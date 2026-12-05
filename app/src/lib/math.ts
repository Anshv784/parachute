// The app's copy of the program's pricing (programs/parachute/src/math.rs).
// P(touch) = erfc(ln(S/B) / (sigma * sqrt(2T))) for a driftless log-price.
const YEAR_SECS = 365 * 86_400;
export const MIN_PRICE_BPS = 10;
export const MAX_PRICE_BPS = 9_000;

/** Complementary error function (Numerical Recipes erfcc, |error| < 1.2e-7). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + z / 2);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

/** Fair YES price in bps: the chance SOL touches `barrier` (below `spot`) within `secs`. */
export function touchFairBps(spot: number, barrier: number, volBps: number, secs: number): number {
  if (!(spot > 0 && barrier > 0 && secs > 0)) return 0;
  if (barrier >= spot) return 10_000;
  const d = Math.log(spot / barrier);
  const sigmaT = (volBps / 10_000) * Math.sqrt(secs / YEAR_SECS);
  return Math.floor(Math.min(1, Math.max(0, erfc(d / (sigmaT * Math.SQRT2)))) * 10_000);
}

/** The pool's sell price for YES in bps, or null when a touch is near certain (sales stop). */
export function quoteBps(fairBps: number, marginBps: number): number | null {
  const ask = fairBps + Math.floor((fairBps * marginBps) / 10_000);
  return ask > MAX_PRICE_BPS ? null : Math.max(ask, MIN_PRICE_BPS);
}

/** The pool's buy-back price for YES in bps: fair minus half the margin. */
export const bidBps = (fairBps: number, marginBps: number) => Math.max(0, fairBps - Math.floor((fairBps * marginBps) / 20_000));

/** Cost (USDC 6dp) of `cover` at `askBps`, rounded up like the program. */
export const premiumFor = (cover: bigint, askBps: number) => (cover * BigInt(askBps) + 9_999n) / 10_000n;
/** Refund (USDC 6dp) for selling `cover` back at `bidBps`, rounded down like the program. */
export const refundFor = (cover: bigint, bBps: number) => (cover * BigInt(bBps)) / 10_000n;

/**
 * Cover that offsets a bag's expected loss: a bag with beta `beta` falls about beta x drop when
 * SOL falls `drop`, so a payout of bag x beta x drop replaces it.
 */
export const coverFor = (bagUsd: number, beta: number, dropBps: number) => bagUsd * beta * (dropBps / 10_000);
