<p align="center">
  <img src="docs/assets/banner.png" alt="Parachute: crash markets and SOL perps on one MagicBlock Ephemeral Rollup" width="800">
</p>

<h2 align="center">Get paid the moment SOL crashes</h2>

<p align="center">
  When SOL dumps, memecoins dump harder. Parachute sells a $1 YES that pays out the moment SOL, BTC or ETH touches a line,<br>
  watched every 100 ms inside a MagicBlock Ephemeral Rollup and settled on Solana.
</p>

<p align="center">
  <a href="https://explorer.solana.com/address/FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw?cluster=devnet"><img src="https://img.shields.io/badge/program-Solana%20devnet-14f195?style=for-the-badge" alt="Program on devnet"></a>
  <a href="#how-it-uses-magicblock"><img src="https://img.shields.io/badge/MagicBlock-Ephemeral%20Rollup-a64dff?style=for-the-badge" alt="MagicBlock Ephemeral Rollup"></a>
  <a href="docs/PRICING.md"><img src="https://img.shields.io/badge/pricing-one--touch%20on%20chain-ff6b2c?style=for-the-badge" alt="One-touch pricing on chain"></a>
  <a href="#built-during-the-hackathon"><img src="https://img.shields.io/badge/built%20during-Solana%20Perps%20%26%20Prediction%20Markets%20Hackathon-ffd166?style=for-the-badge" alt="Built during the Solana Perps & Prediction Markets hackathon"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/MagicBlock-ER%20%C2%B7%20crank%20%C2%B7%20Magic%20Actions-a64dff" alt="MagicBlock">
  <img src="https://img.shields.io/badge/Pyth-Lazer%20%2B%20Core-7142cf" alt="Pyth Lazer + Core">
  <img src="https://img.shields.io/badge/Anchor-1.1-512bd4" alt="Anchor">
  <img src="https://img.shields.io/badge/Rust-program-b7410e?logo=rust" alt="Rust">
  <img src="https://img.shields.io/badge/React-three.js-61dafb?logo=react&logoColor=black" alt="React + three.js">
  <img src="https://img.shields.io/badge/TypeScript-client-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
</p>

<p align="center">
  <img src="docs/assets/home.jpg" alt="Parachute landing page: memecoins fall fast" width="100%">
</p>

Memecoins have a measured beta to SOL of **1.1–1.4×**. Most have no perps, no options and no oracle, so holders have nothing to hedge with. Parachute hedges the part they *can* hedge: the SOL-driven part. Every crash line is a YES/NO market that pays **$1** if the price touches it before expiry. With cover there's no liquidation and no funding, and **the premium is the most you can lose.**

| | |
|---|---|
| **Crash markets** | SOL −10 / −20 / −30%, BTC and ETH −10%, weekly. Buy or sell YES any time against a two-sided quote from the pool. |
| **Bag cover** | Paste a wallet, and Parachute sizes YES to your memecoins: **cover = bag value × β × drop**. |
| **SOL-PERP** | Long or short up to **20×**, with skew funding, TP/SL, partial close and margin in or out. Liquidations run inside the rollup. |
| **Long + parachute** | One transaction opens a long *and* buys YES above its liquidation price. If SOL crashes, the market pays your margin back before the perp liquidates. |

| | |
|---|---|
| Program (devnet) | [`FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw`](https://explorer.solana.com/address/FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw?cluster=devnet) |
| ER validator | `MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57` (`devnet-as.magicblock.app`) |
| Price feeds | MagicBlock Pyth Lazer feed in the ER, cross-checked against Pyth Core's push feed on Solana |
| Receipts | Every market keeps a sha256 chain of every price it saw. The **Receipts** page shows it, and anyone can check it |

## Who it's for

**Memecoin holders.** Most memecoins have no perp, no option and no oracle to hedge with. With a beta of 1.1–1.4, a 20% SOL drop takes those bags down 22–28%, and today the only way out is to sell. Parachute lets a holder keep the bag and buy a fixed-price floor under it in one tap: they see the premium up front, it's the most they can lose, and a touch pays out within seconds instead of after expiry.

**SOL perp traders** get a long that can't be wiped out by a wick: *Pack a parachute* buys YES above the liquidation price in the same transaction. **LPs** get paid premiums, perp fees and funding for carrying crash risk that is fully reserved up front.

## Why Solana

- **The users are here.** Memecoin trading is a Solana thing; the bags Parachute covers live in Solana wallets, and Bag cover reads them directly.
- **Speed decides who gets paid.** A crash market is only fair if nobody can buy after the crash starts. That needs a watcher and a cover desk in one place, checking every 100 ms: a MagicBlock Ephemeral Rollup on Solana gives us exactly that, then settles back to Solana L1.
- **No price server, no admin key in the payout path.** Cranks watch the price, Pyth's Lazer and Core feeds both have to agree, and Magic Actions settle on Solana. A touch can't be faked by one feed or one operator.

## Built during the hackathon

**100% of this project was built during the hackathon.** Every line in this repo was written for the Solana **Perps & Prediction Markets** hackathon (Dec 1–8, 2026): the Anchor program, the ER watcher and cover desk, SOL-PERP, sessions, the keeper, the app and these docs. Open-source pieces used as they are: Anchor, the MagicBlock SDKs, Pyth, React, three.js and Vite.

---

## How it works

```mermaid
flowchart LR
    subgraph Browser
      U[Trader<br/>session key]
      W[Wallet]
    end
    subgraph ER["MagicBlock Ephemeral Rollup"]
      LZ[(Pyth Lazer<br/>SOL · BTC · ETH)]
      CR[Crank · 100 ms]
      WA[(Watcher + cover desk)]
      LE[(Ledger)]
      PB[(Perp book + traders)]
    end
    subgraph Solana
      PO[(Pool · LP capital)]
      SE[(Series + receipt)]
      BK[(Bank · USDC vault)]
      PC[(Pyth Core push feed)]
    end

    CR -- "tick" --> WA
    LZ -- "price" --> WA
    PC -. "cross-check, ≤ 0.5%" .-> WA
    U -- "buy / sell YES · trade perps (gasless)" --> WA
    U --> PB
    WA -- "claim: paid in the ER at once" --> LE
    WA -- "settle (Magic Action)" --> SE
    SE -- "release reserve" --> PO
    LE -- "withdraw (Magic Action)" --> BK
    PB -- "sync_perps (Magic Action)" --> PO
    W -- "deposit · open session" --> BK
```

1. **Open a series.** `create_series` reserves the full payout capacity from the pool, so every YES is fully backed before it's sold.
2. **The watcher starts.** The `Watcher` is delegated to the ER and a MagicBlock crank runs `tick` every **100 ms**, reading the Lazer feed.
3. **Trade in the rollup.** Buying and selling YES happen in the *same* account the crank writes prices into. Sales pause on the first print at or below the line, so nobody can buy after a crash has started.
4. **A touch has to hold.** The price must stay at or below the line for **2 s** across **5+ distinct prints**. Each print must be under 10 s old and agree with Pyth Core's push feed to within **0.5%**.
5. **Paid at once.** `claim` credits $1 per YES to your ER ledger as soon as the touch is confirmed. `withdraw` sends USDC to your wallet on Solana through a Magic Action.
6. **Settle.** At a touch or at expiry, `settle` commits the series and the `settle_series` Magic Action releases the pool's reserve and stores the receipt on Solana.

### Inside one tick

```mermaid
sequenceDiagram
    participant Crank
    participant W as Watcher (in ER)
    participant L as Pyth Lazer (ER)
    participant P as Pyth Core push (cloned)
    Crank->>W: tick(series)
    W->>L: read price + publish time
    alt new print
      W->>W: sha256(chain ‖ price ‖ time) · update low / high
      alt price ≤ line
        W->>W: freeze sales
        W->>P: push feed ≤ 60 s old and within 0.5%?
        W->>W: count print toward the 2 s / 5-print touch
      else price above line
        W->>W: reset touch window, reopen sales
      end
    end
    Note over W: touch confirmed → verdict TOUCHED,<br/>claims open, settle can run
```

---

