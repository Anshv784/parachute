<p align="center">
  <img src="assets/banner.png" alt="Parachute" width="640">
</p>

<p align="center">
  <a href="../README.md">README</a> · <a href="ARCHITECTURE.md">Architecture</a> · <b>Pricing &amp; risk</b> · <a href="OPERATIONS.md">Operations</a>
</p>

# Pricing & risk

## Fair price of YES

YES pays $1 if the price trades at or below line *B* at any moment before expiry. Parachute models log(price) as driftless Brownian motion with volatility σ. By the reflection principle, the chance of a touch is:

```
P(touch) = 2·N(−d / σ√T) = erfc(d / σ√(2T))        where  d = ln(S / B)
```

`touch_fair_bps` computes this on chain from the live ER price ([`math.rs`](../programs/parachute/src/math.rs)), and the app runs the same formula in TypeScript to show quotes before you sign.

```mermaid
flowchart LR
    S[Live price S<br/>from the ER] --> D["d = ln(S / B)"]
    B[Line B] --> D
    V[σ per series] --> F
    T[Time left T] --> F
    D --> F["fair = erfc(d / σ√2T)"]
    F --> ASK["ask = fair × (1 + margin)"]
    F --> BID["bid = fair × (1 − margin / 2)"]
```

## Quotes

| Side | Price | Notes |
|---|---|---|
| **Ask** (pool sells YES) | fair × (1 + margin) | Floored at 10 bps. Selling stops above 90%. |
| **Bid** (pool buys YES back) | fair × (1 − margin / 2) | Always below the ask, so a round trip can't drain the pool. |

Premiums round up and refunds round down. Refunds are paid only out of premiums that series has taken in, so the pool's reserve stays whole. Volatility and margin are set per series.

## Pool solvency

| Guard | How |
|---|---|
| **Fully collateralised** | Opening a series reserves its full payout capacity. |
| **Capped perps** | Perp profit is capped at 5× collateral, and the cap is reserved while a position is open. |
| **Queued LP exits** | An exit waits until every series live at request time has expired and settled, so nobody leaves mid-crash. |
| **LP income** | Cover premiums, perp fees, and funding on the skew the pool carries. |

## Funding

| Component | Rate | Annualised |
|---|---|---|
| Borrow (all positions) | 0.1 bp/h | ~8.8% |
| Skew (crowded side, scaled by OI imbalance) | up to 1 bp/h | up to ~88% |

## Beta research

`npm run betas` rebuilds `app/src/data/betas.json` from one year of daily closes. It fits beta on the first six months and tests it out of sample on the next six. The app sizes cover with it:

```
cover = bag value × β × drop
```

On SOL's ten worst days (sum of daily moves):

| Token | β to SOL | Bag alone | Bag + SOL cover |
|---|---:|---:|---:|
| FARTCOIN | 1.41 | −153% | −8% |
| WIF | 1.12 | −117% | −2% |
| BONK | 1.08 | −122% | −11% |
| MEW | 1.17 | −108% | +13% |

## What isn't covered

- **Rugs and token-specific collapses.** Cover pays on the SOL move only.
- **Beta drift.** Beta is measured, not guaranteed.
- **LP risk.** A crash pays out of LP capital; premiums are the compensation for that.
