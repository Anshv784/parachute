<p align="center">
  <img src="assets/banner.png" alt="Parachute" width="640">
</p>

<p align="center">
  <a href="../README.md">README</a> · <a href="ARCHITECTURE.md">Architecture</a> · <a href="PRICING.md">Pricing &amp; risk</a> · <b>Operations</b>
</p>

# Operations

## Requirements

| Tool | Needed for |
|---|---|
| Node 20+ and `tsx` | The app and every script |
| Anchor CLI, Agave 4.x Solana CLI, platform-tools v1.53 | Building and deploying the program only |
| Admin keypair at `~/.config/solana/parachute-devnet.json` | Setup, series, perps, keeper |
| *(Optional)* faucet keypair at `~/.config/solana/parachute-faucet.json` | The local `/api` faucet |

## Environment

Every variable is optional. With none set, the app uses the devnet deployment. Put overrides in `app/.env`.

| Variable | Default |
|---|---|
| `VITE_CLUSTER` | devnet (`mainnet` switches every endpoint) |
| `VITE_BASE_RPC` | `https://rpc.magicblock.app/devnet` |
| `VITE_ER_RPC` | `https://devnet-as.magicblock.app` |
| `VITE_ER_VALIDATOR` | `MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57` |
| `VITE_PROGRAM_ID` | the address in the bundled IDL |
| `VITE_SCAN_RPC` | mainnet RPC used to scan wallet holdings |

## Bring up a fresh deployment

```mermaid
flowchart LR
    A["deploy.sh<br/>SBPF v3 build + deploy"] --> B["setup.ts<br/>test USDC, pool, LP seed"]
    B --> C["series.ts weekly<br/>SOL −10/−20/−30%, BTC, ETH"]
    B --> D["perps.ts init 100000<br/>reserve perp capacity"]
    C --> E["keeper.ts<br/>leave it running"]
    D --> E
```

```bash
./scripts/deploy.sh                    # SBPF v3 build + deploy
npx tsx scripts/setup.ts               # test USDC mint, pool, LP seed
npx tsx scripts/series.ts weekly       # crash ladder, 7 days, cranks started
npx tsx scripts/perps.ts init 100000   # reserve $100k of pool capacity for SOL-PERP and delegate the book
npx tsx scripts/keeper.ts              # leave this running
```

## Scripts

| Command | Does |
|---|---|
| `series.ts demo [bps] [mins]` | Opens a short series near spot for live demos (default −0.4%, 30 min) |
| `peek.ts <id>` | Prints a series and its live watcher |
| `perps.ts book` | Prints the perp book |
| `keeper.ts [--once]` | Restarts stalled cranks, settles ended series, liquidates, syncs perps |
| `npm run betas` | Rebuilds the beta table |

## Tests

| Command | Covers |
|---|---|
| `e2e.ts <id>` | A fresh user: account, deposit, buy in the ER, withdraw via Magic Action |
| `touchtest.ts [bps] [mins]` | The crash path: buy, touch or expiry, claim, settle on Solana |
| `perps.ts e2e` | Long, close, short, YES buy and sell-back, sync to Solana |
| `session-test.ts` | One-click trading, the order crank's take-profit, and a refused session withdraw |
| `node scripts/ui-flow.mjs` / `ui-trade.mjs` | Browser flows through Playwright |
| `cargo test -p parachute` | Pricing math, perp PnL, liquidation line, funding |

## Deploying the app

`vercel.json` builds the app with `npm run build` into `dist/`. `/api/*` is served as Vercel functions: the crash Blink (`api/actions/crash.ts`) and the devnet faucet (`api/sol.ts`). Every other path rewrites to the SPA.

## Troubleshooting

| Symptom | Fix |
|---|---|
| **Cranks stopped after a program upgrade** | An upgrade drops the ER's scheduled tasks. Run the keeper and it restarts them. |
| **"Feed stale" errors** | The ER price is older than 10 s, or the base Pyth feed is older than 120 s when opening a series. Wait for fresh prints. |
| **Magic Actions not firing** | The keeper tops up the action escrow below 0.005 SOL. Check the admin wallet balance. |
