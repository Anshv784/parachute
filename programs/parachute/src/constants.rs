use anchor_lang::prelude::*;

/// Protocol admin: opens cover series and starts their watchers.
pub const ADMIN: Pubkey = pubkey!("Etj3AizNH6PDHMyWiA7nUL56U2iMK1tmwMPnyHanyxaD");

/// MagicBlock pricing oracle (Pyth Lazer prices pushed into the ER, ~5 updates a second).
pub const PRICE_PROGRAM: Pubkey = pubkey!("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");
/// SOL/USD on the MagicBlock oracle: PDA ["price_feed", "pyth-lazer", "6"].
pub const ER_SOL_FEED: Pubkey = pubkey!("ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu");
/// Pyth push oracle on Solana (base layer): receiver program + the sponsored SOL/USD account.
pub const PYTH_RECEIVER: Pubkey = pubkey!("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
pub const BASE_SOL_FEED: Pubkey = pubkey!("7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE");

pub const POOL_SEED: &[u8] = b"pool";
pub const MINT_SEED: &[u8] = b"usdc";
pub const SERIES_SEED: &[u8] = b"series";
pub const WATCH_SEED: &[u8] = b"watch";
pub const BANK_SEED: &[u8] = b"bank";
pub const LEDGER_SEED: &[u8] = b"ledger";
pub const LP_SEED: &[u8] = b"lp";
pub const FAUCET_SEED: &[u8] = b"faucet";
// v2 adds funding (new account layouts); v1's vault is only read to hand its capacity back
pub const PERP_SEED: &[u8] = b"perp_v2";
pub const PERP_VAULT_SEED: &[u8] = b"perp_vault_v2";
pub const TRADER_SEED: &[u8] = b"trader_v3";
pub const SESSION_SEED: &[u8] = b"session";
pub const PERP_VAULT_V1_SEED: &[u8] = b"perp_vault";

pub const USDC_DECIMALS: u8 = 6;
pub const FAUCET_AMOUNT: u64 = 1_000 * 1_000_000;
pub const FAUCET_COOLDOWN_SECS: i64 = 3_600;
pub const BPS: u64 = 10_000;
/// The Magic Action escrow slot every committed account uses.
pub const ACTION_ESCROW_INDEX: u8 = 255;

/// A touch counts only when SOL stays at or under the barrier this long (publish time) and
/// across this many distinct prints: one-print wicks and stale feeds can't trigger a payout.
pub const CONFIRM_SECS: i64 = 2;
pub const CONFIRM_PRINTS: u32 = 5;
/// The feed must be this fresh (vs the rollup clock) to sell cover or count a tick.
pub const MAX_FEED_AGE_SECS: i64 = 10;
/// Base-layer Pyth must be this fresh to open a series.
pub const MAX_BASE_FEED_AGE_SECS: i64 = 120;
/// A below-line print only counts toward a touch when Pyth Core's push feed is this fresh...
pub const MAX_XCHECK_AGE_SECS: i64 = 60;
/// ...and also at or within this many bps above the line.
pub const XCHECK_BPS: i64 = 50;
/// Sales close this long before expiry.
pub const SALES_CLOSE_SECS: i64 = 60;
/// The crank interval: SOL is checked every 100ms.
pub const TICK_MS: i64 = 100;

pub const MAX_POSITIONS: usize = 8;
pub const MIN_COVER: u64 = 1_000_000; // $1

// ---- SOL-PERP (in the same rollup, against the same pool)
pub const MAX_LEVERAGE: u64 = 20;
/// Open and close fee, on notional.
pub const PERP_FEE_BPS: u64 = 8;
/// Liquidated when equity falls to 1% of notional.
pub const MAINT_BPS: u64 = 100;
/// A position's profit is capped at 5x its collateral; the pool reserves that much while it's open.
pub const MAX_PROFIT_MULT: u64 = 5;
pub const MIN_COLLATERAL: u64 = 1_000_000; // $1
/// Funding, in 0.01bp per hour of notional. Every position pays a small borrow rate, and the
/// crowded side pays up to 1bp/h more in proportion to the open-interest skew. The pool, which
/// carries the skew, receives it (or pays it, when the skew points the other way).
pub const BORROW_CBPS_HR: i64 = 10; // 0.1bp/h ~ 8.8% a year
pub const SKEW_CBPS_HR: i64 = 100; // up to 1bp/h ~ 88% a year at full skew
/// Funding index scale: an index unit is 1e-12 of notional.
pub const FUND_SCALE: i128 = 1_000_000_000_000;
/// One-click trading: a session key may trade (never withdraw) for at most this long.
pub const MAX_SESSION_SECS: i64 = 7 * 86_400;
/// The per-trader order crank: TP/SL and liquidation checked every 100ms, re-armed weekly.
pub const ORDER_TICK_MS: i64 = 100;
pub const ORDER_CRANK_SECS: i64 = 7 * 86_400;

// ---- assets. The asset index lives in the top byte of `vol_bps` (vol itself is < 2^24), so
// every market opened before assets existed reads as SOL with no account migration.
pub const ASSET_SHIFT: u32 = 24;
pub const VOL_MASK: u32 = 0x00FF_FFFF;
pub const N_ASSETS: u8 = 3; // 0 SOL, 1 BTC, 2 ETH
/// MagicBlock pricing oracle (Pyth Lazer) feeds inside the ER, by asset.
pub const ER_FEEDS: [Pubkey; 3] = [
    ER_SOL_FEED,
    pubkey!("71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr"),
    pubkey!("5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG"),
];
/// Pyth Core push feeds on Solana (cloned into the ER for the cross-check), by asset.
pub const BASE_FEEDS: [Pubkey; 3] = [
    BASE_SOL_FEED,
    pubkey!("4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo"),
    pubkey!("42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC"),
];
