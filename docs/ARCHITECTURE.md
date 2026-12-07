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

The Pyth Core push feed is cloned into the ER and passed to `tick` as a remaining account, so every below-the-line print is checked against a second source.

### Receipts

Every distinct `(price, publish_time)` the watcher sees goes into a sha256 chain, together with the low, the high and the touch time. When the series settles, the chain head is committed to `Series` on Solana. The app's **Receipts** page shows it for every resolved market.

### Three assets, one layout

SOL, BTC and ETH markets share the same `Series` layout: the asset is the top byte of `vol_bps` (`ASSET_SHIFT = 24`), so adding assets needed no migration.

### Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Open: create_series (reserve capacity)
    Open --> Watching: delegate_watcher + start_watch
    Watching --> Watching: tick every 100 ms · buy_cover · sell_cover
    Watching --> Frozen: print ≤ line (sales pause)
    Frozen --> Watching: price back above line
    Frozen --> Touched: 2 s + 5 prints, cross-checked
    Watching --> Expired: expiry, never touched
    Touched --> Settled: settle → settle_series (Magic Action)
    Expired --> Settled: settle → settle_series
    Touched --> Touched: claim (paid in the ER at once)
    Settled --> [*]
```

## SOL-PERP

| | |
|---|---|
| **Counterparty** | The pool reserves a fixed perp capacity on Solana. A position's profit is capped at **5×** its collateral, and that cap stays reserved while it's open. |
| **Leverage** | Up to **20×**. |
| **Fees** | 8 bps of notional to open, 8 bps to close. |
| **Liquidation** | At 1% equity, counted after funding. |
| **Funding** | Every position pays 0.1 bp/h borrow. The crowded side pays up to 1 bp/h more, in proportion to the open-interest skew. |
| **Orders** | `arm_trader` schedules a crank that runs `check_orders` every 100 ms: take-profit, stop-loss and liquidation. `liquidate` is also permissionless, as a backup path. |
| **Settlement** | `sync_perps` commits the book; the `settle_perps` Magic Action books traders' net PnL since the last sync into the pool. |

## One-click trading

```mermaid
sequenceDiagram
    participant W as Wallet
    participant K as Browser key
    participant S as Session (Solana)
    participant ER as Rollup
    W->>S: open_session(key, ≤ 7 days)  · one signature
    K->>ER: buy_cover · sell_cover · open_perp · set_orders
    ER->>S: is this key allowed for this wallet?
    K--xER: withdraw  (refused: needs the wallet itself)
    W->>S: revoke_session
```

## Magic Action authentication

`settle_series`, `pay_out` and `settle_perps` run on Solana only after an ER commit. Each checks that the action escrow PDA (index 255) signed, and only the delegation program's executor can produce that signature.

## Instruction map

| Module | Instructions |
|---|---|
| `admin.rs` | `init_test_mint` `faucet` `admin_mint` `init_pool` `create_series` `delegate_watcher` |
| `lp.rs` | `lp_deposit` `lp_request_exit` `lp_exit` |
| `user.rs` | `open_account` `delegate_ledger` `deposit` |
| `er.rs` | `start_watch` `tick` `buy_cover` `sell_cover` `claim` `withdraw` `settle` `rearm_settle` |
| `perps.rs` | `init_perps` `delegate_perps` `open_trader` `delegate_trader` `open_perp` `close_perp` `margin` `set_orders` `arm_trader` `check_orders` `liquidate` `sync_perps` `retire_perps_v1` |
| `session.rs` | `open_session` `revoke_session` |
| `actions.rs` | `settle_series` `pay_out` `settle_perps` *(Magic Actions, run on Solana)* |

Every parameter here is defined in [`constants.rs`](../programs/parachute/src/constants.rs).
