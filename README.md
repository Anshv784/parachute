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
  <a href="https://github.com/Anshv784/parachute/actions/workflows/ci.yml"><img src="https://github.com/Anshv784/parachute/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/MagicBlock-ER%20%C2%B7%20crank%20%C2%B7%20Magic%20Actions-a64dff" alt="MagicBlock">
  <img src="https://img.shields.io/badge/Pyth-Lazer%20%2B%20Core-7142cf" alt="Pyth Lazer + Core">
  <img src="https://img.shields.io/badge/Anchor-1.1-512bd4" alt="Anchor">
  <img src="https://img.shields.io/badge/Rust-program-b7410e?logo=rust" alt="Rust">
  <img src="https://img.shields.io/badge/React-three.js-61dafb?logo=react&logoColor=black" alt="React + three.js">
  <img src="https://img.shields.io/badge/TypeScript-client-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
</p>

<p align="center">
  <a href="https://parachute.anshverma.tech"><b>Live app</b></a> ·
  <a href="https://parachute.anshverma.tech/docs"><b>Docs</b></a> ·
  <a href="https://dial.to/?action=solana-action:https://parachute.anshverma.tech/api/actions/crash&cluster=devnet"><b>Blink</b></a> ·
  <a href="https://parachute.anshverma.tech/app/proof/16"><b>A real payout receipt</b></a> ·
  <a href="https://explorer.solana.com/address/FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw?cluster=devnet"><b>Program</b></a>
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

## Try it in 60 seconds

1. Open **[parachute.anshverma.tech/app](https://parachute.anshverma.tech/app)** and pick **Guest wallet**. Nothing to install.
2. Tap **Get devnet SOL**. A guest wallet gets fee SOL from our faucet and test USDC on its first trade.
3. Pick a crash line and buy YES. One click opens your account, gets test USDC, deposits it and fills the order in the rollup.
4. Open **Perps**, go long and tick **Pack a parachute**: the long and its crash cover open in one transaction.
5. Open **Receipts → #16** to see a market that touched its line: both Pyth feeds agreed, it held for 2 s, and every price is in a public sha256 chain.

A **−0.25% / 20-minute demo market** reopens all the time, so a touch and a payout can happen while you watch.

## Track fit: perps *and* prediction markets, on one book

Parachute is a prediction market first: every crash line is a YES/NO market on "does SOL, BTC or ETH touch this price before expiry". It is also a perp exchange, because the two need each other:

- **The prediction market protects perp traders.** *Pack a parachute* buys YES just above a long's liquidation price, so a crash pays the margin back.
- **The perp book informs the prediction market.** Every crash line shows how many SOL-PERP longs would liquidate before it.
- **One pool backs both.** LPs earn premiums, perp fees and funding from a single vault, with crash payouts fully reserved up front.

| What judges usually ask | Where to look |
|---|---|
| Does it really run on chain? | Live on devnet: [program](https://explorer.solana.com/address/FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw?cluster=devnet), [addresses](https://parachute.anshverma.tech/docs/addresses), [receipts](https://parachute.anshverma.tech/app/proof) |
| How is a touch decided fairly? | [Inside one tick](#inside-one-tick) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Is the pool solvent? | Payouts reserved before YES is sold · [docs/PRICING.md](docs/PRICING.md) |
| Is it tested? | [Verified on devnet](#verified-on-devnet): e2e scripts, Playwright, Rust unit tests |
| What's not done yet? | [Limits](#limits-and-whats-next) |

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

## How it uses MagicBlock

Take any one of these out and Parachute stops working.

| Building block | What it does in Parachute |
|---|---|
| **Ephemeral Rollup** | The watcher, the cover desk, every ledger and the whole perp book run here. Trades land in ~1–2 s with no fees and no wallet popups. |
| **Pricing oracle** | MagicBlock's Pyth Lazer feeds for SOL, BTC and ETH, read straight from ER accounts on every tick. |
| **Crank** | `tick` every 100 ms per market and `check_orders` every 100 ms per trader (TP, SL, liquidation). There is no price server. |
| **Magic Actions** | `settle_series`, `pay_out` and `settle_perps` run on Solana right after an ER commit. Each checks the action escrow PDA signed, which only the delegation program's executor can do. |
| **Delegation + commit** | Watchers, ledgers and the perp book are delegated to the ER for trading and committed back to Solana. Pool, vault and settled series stay on L1. |
| **Session keys** | `open_session` is one wallet signature. A browser key can then trade for up to 7 days, but can **never withdraw**. |

---

## The app

<p align="center">
  <img src="docs/assets/markets.jpg" alt="Crash markets: YES odds, live chart, latest trades and the buy ticket" width="100%">
</p>

### Crash markets

Every line shows its odds, live chart, latest trades (read from the series' ER transactions) and how many SOL-PERP longs would liquidate before it. The ticket quotes both sides: buy YES at the pool's ask, or sell it back at the bid any time before the last minute.

### Bag cover

Scan any wallet (read-only) or try a sample bag. Parachute reads each token's beta from a year of prices, works out how much SOL your bag really moves like, and sizes YES so that a touch pays back what the bag would lose there.

<p align="center">
  <img src="docs/assets/cover.jpg" alt="Bag cover: your bag, your floor, the live watcher" width="49%">
  <img src="docs/assets/perps.jpg" alt="SOL-PERP with the crash ladder and Pack a parachute" width="49%">
</p>

### SOL-PERP and *Pack a parachute*

Candles, a liquidation map and a **crash ladder** that puts every crash line next to your liquidation price. Tick **Pack a parachute** and the same transaction buys YES on the line just above your liquidation: if SOL gets there, the market pays back your margin and fee.

### Pool, portfolio and receipts

LPs deposit USDC and earn cover premiums, perp fees and funding. Every resolved market has a public receipt: the verdict, the touch time and price, the low and high seen, how many prints were hashed, and a share card.

<p align="center">
  <img src="docs/assets/pool.jpg" alt="Pool page" width="49%">
  <img src="docs/assets/receipt.jpg" alt="Market receipt: touched, YES paid" width="49%">
</p>
<p align="center">
  <img src="docs/assets/phone.jpg" alt="Parachute on a phone" width="32%">
</p>

| Page | What's there |
|---|---|
| Landing (`/`) | A three.js scroll story: real memecoin coins in freefall, the canopy opens, the payout lands |
| Markets | Crash lines for SOL, BTC and ETH, odds chart, trade feed, buy and sell YES |
| Perps | SOL-PERP up to 20×, candles, liquidation map, crash ladder, TP/SL, *Pack a parachute* |
| Bag cover | Wallet scan, beta-sized cover, pick a floor |
| Portfolio | Cover positions, claims, perp positions, withdraw |
| Pool | LP deposit, queued exit, capacity and income |
| Receipts | Every resolved market with its price chain and share card |
| Docs (`/docs`) | User-facing docs with ⌘K search |

---

## Why it triggers on SOL

Memecoin prices are thin and easy to push around. SOL is deep, and it explains about half of a memecoin's daily moves. Beta was fit on six months of daily closes and tested out of sample on the next six. On SOL's ten worst days:

| Token | β to SOL | Bag alone | Bag + SOL cover |
|---|---:|---:|---:|
| FARTCOIN | 1.41 | −153% | −8% |
| WIF | 1.12 | −117% | −2% |
| BONK | 1.08 | −122% | −11% |
| MEW | 1.17 | −108% | +13% |

A $5,000 WIF bag is expected to lose about $1,120 if SOL falls 20%. Buying $1,120 of −20% cover pays exactly that back. The math is in [docs/PRICING.md](docs/PRICING.md).

---

## Verified on devnet

- `scripts/e2e.ts`: a fresh user opens an account, deposits, buys cover in the ER and withdraws USDC to Solana through a Magic Action.
- `scripts/touchtest.ts`: the crash path end to end: buy, touch (or expiry), claim, settle on Solana.
- `scripts/perps.ts e2e`: long, close, short, YES buy and sell-back, then sync to Solana.
- `scripts/session-test.ts`: one-click trading, the order crank firing a take-profit on its own, and a session key's withdraw being refused.
- `scripts/ui-flow.mjs` and `ui-trade.mjs`: Playwright runs through the browser flows.
- `cargo test -p parachute`: 8 unit tests on the one-touch pricing math, perp PnL on both sides, the liquidation line and funding (all pass).
- `npm run build`: type-checks and builds the app.

## Repository

```
programs/parachute/      Anchor program (ER-enabled)
  src/lib.rs             instruction list
  src/constants.rs       every protocol parameter
  src/state.rs           account layouts
  src/math.rs            one-touch pricing
  src/oracle.rs          Lazer + Pyth Core reads
  src/instructions/      admin · lp · user · er · perps · session · actions
app/                     Vite + React: landing (/), product (/app), docs (/docs)
  src/chain/             transaction builders and account decoders
  src/product/           markets, perps, bag cover, portfolio, pool, receipts
  src/landing/           the three.js scroll story
  src/docs/              the in-app docs site
functions/               Vercel function sources: the crash Blink and the devnet faucet
api/                     the same functions bundled for Vercel (npm run api)
keeper-worker/           the keeper as a Cloudflare Worker (cron, every minute)
scripts/                 deploy, setup, series, perps, keeper, e2e and UI tests
docs/                    architecture, pricing, operations, README images
```

## Run it

The app talks to the live devnet deployment out of the box, so you only need Node 20+:

```bash
npm install
npm run dev        # http://localhost:5173  ·  /  landing  ·  /app  product  ·  /docs  docs
```

Guest wallets get test USDC from the built-in faucet. To point at your own RPC or program, copy `app/.env.example` to `app/.env`. To work on the program, see [docs/OPERATIONS.md](docs/OPERATIONS.md).

## Documentation

| Doc | What's inside |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Accounts, the watcher, touch rules, perps, sessions, Magic Actions, instruction map |
| [Pricing & risk](docs/PRICING.md) | One-touch pricing, quotes, funding, pool solvency, beta research |
| [Operations](docs/OPERATIONS.md) | Environment, deploying, opening series, the keeper, tests, troubleshooting |

## Limits and what's next

- **Devnet only, not audited.** USDC is a test mint. Mainnet needs an audit, a Squads multisig on admin keys and real LP capital.
- **A keeper still runs alongside.** It restarts cranks after a program upgrade, commits ended markets to Solana, backs up the perp liquidation crank and books perp PnL to the pool once a minute. Claims never wait on it: a touch pays out in the rollup as soon as the crank confirms it. It runs on Cloudflare Workers once a minute ([`keeper-worker/`](keeper-worker/src/index.ts)), and anyone can run the same jobs locally with `scripts/keeper.ts`.
- **One rollup validator.** Touch detection runs on MagicBlock's devnet validator. On mainnet the same program would run on their mainnet ER.
- **Next:** more assets (JUP, BONK), user-chosen lines and expiries, and cover sized from a connected wallet on mainnet.

## License

[MIT](LICENSE)
