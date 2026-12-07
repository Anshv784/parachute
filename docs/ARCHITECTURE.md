<p align="center">
  <img src="assets/banner.png" alt="Parachute" width="640">
</p>

<p align="center">
  <a href="../README.md">README</a> · <b>Architecture</b> · <a href="PRICING.md">Pricing &amp; risk</a> · <a href="OPERATIONS.md">Operations</a>
</p>

# Architecture

Parachute is one Anchor program that runs on two layers.

| Layer | Holds | Why there |
|---|---|---|
| **Solana** | The USDC vault, the LP pool, settled series and their receipts | Money and final records belong on the base layer |
| **MagicBlock Ephemeral Rollup** | The watcher, the cover desk, user ledgers, the perp book | Watching prices every 100 ms and trading without fees or popups needs the rollup |

```mermaid
flowchart TB
    subgraph ER["Ephemeral Rollup · MagicBlock"]
      direction TB
      LZ[(Pyth Lazer feed)]
      CR{{Crank · every 100 ms}}
      WA["Watcher + cover desk<br/>· sales freeze at the line<br/>· touch = 2 s, 5+ prints<br/>· sha256 chain of every print"]
      LE[(Ledger per user)]
      PB[(Perp book + traders)]
      LZ --> WA
      CR --> WA
      WA -- claim --> LE
    end
    subgraph SOL["Solana"]
      PO[(Pool)]
      SE[(Series + receipt)]
      BK[(Bank · USDC vault)]
      PC[(Pyth Core push feed)]
    end
    PC -. cloned, cross-check .-> WA
    WA == "settle → settle_series" ==> SE
    SE --> PO
    LE == "withdraw → pay_out" ==> BK
    PB == "sync_perps → settle_perps" ==> PO
```

Thick arrows are ER commits followed by a **Magic Action** that runs on Solana.

## Accounts

| Account | Seed | Lives on | Role |
|---|---|---|---|
| `Pool` | `pool` | Solana | LP capital, reserved capacity, fees |
| `Series` | `series` | Solana | One crash market: asset, line, expiry, vol, margin, final receipt |
| `Watcher` | `watch` | ER (delegated) | Live price state, touch tracker, hash chain, and the cover desk |
| `Bank` | `bank` | Solana | A user's USDC on the base layer |
| `Ledger` | `ledger` | ER (delegated) | A user's balance and cover positions inside the rollup (max 8) |
| `LpPosition` | `lp` | Solana | LP shares and any queued exit |
| `PerpMarket` | `perp_v2` | ER (delegated) | The SOL-PERP book: open interest, funding index |
| `Trader` | `trader_v3` | ER (delegated) | One wallet's perp position plus TP/SL orders |
| `Session` | `session` | Solana | A browser key allowed to trade for this wallet |

## Crash markets

### One account, two jobs

The crank writes each price into the `Watcher`, and buyers buy from that same account. A sale can't land after the price reaches the line, because sales pause on the **first** print at or below it, before a touch is even confirmed.

### A touch has to hold

| Rule | Value | Constant |
|---|---|---|
| Time at or below the line | 2 s of publish time | `CONFIRM_SECS` |
| Distinct prints at or below the line | 5 | `CONFIRM_PRINTS` |
| Oldest ER print that counts | 10 s | `MAX_FEED_AGE_SECS` |
| Pyth Core push feed must be fresher than | 60 s | `MAX_XCHECK_AGE_SECS` |
| …and agree with the print to within | 50 bps | `XCHECK_BPS` |
| Sales close before expiry | 60 s | `SALES_CLOSE_SECS` |

