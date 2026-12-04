use anchor_lang::prelude::*;

use crate::constants::{BORROW_CBPS_HR, BPS, FUND_SCALE, MAINT_BPS, MAX_POSITIONS, SKEW_CBPS_HR};

pub const ST_LIVE: u8 = 0;
pub const ST_TOUCHED: u8 = 1;
pub const ST_EXPIRED: u8 = 2;

/// The cover pool (Solana). Every USDC lives in one vault: LP capital and user balances.
/// `free` + `reserved` is what LPs own; `reserved` is locked behind live series.
#[account]
#[derive(InitSpace)]
pub struct Pool {
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub total_shares: u64,
    pub free: u64,
    pub reserved: u64,
    pub premiums_earned: u64,
    pub payouts: u64,
    pub series_count: u64,
    /// LP exits unlock after the last series live at request time expires.
    pub max_expiry: i64,
    pub bump: u8,
}

/// An LP's shares (Solana).
#[account]
#[derive(InitSpace)]
pub struct LpPosition {
    pub owner: Pubkey,
    pub shares: u64,
    pub pending_shares: u64,
    pub unlock_at: i64,
    pub deposited: u64,
    pub withdrawn: u64,
    pub bump: u8,
}

/// A cover series (Solana): "SOL touches `barrier` before `expiry`". Written once at creation
/// and once by the settle Magic Action, which copies the watcher's verdict and receipt.
#[account]
#[derive(InitSpace)]
pub struct Series {
    pub id: u64,
    pub drop_bps: u32,
    pub spot_open: i64,
    pub barrier: i64,
    pub open_ts: i64,
    pub expiry: i64,
    pub capacity: u64,
    pub vol_bps: u32,
    pub margin_bps: u16,
    pub status: u8,
    pub settled: u8,
    pub sold_cover: u64,
    pub premiums: u64,
    pub n_policies: u32,
    pub touch_ts: i64,
    pub touch_price: i64,
    pub low: i64,
    pub high: i64,
    pub prints: u64,
    pub tick_hash: [u8; 32],
    pub settled_at: i64,
    pub bump: u8,
}

impl Series {
    pub fn asset(&self) -> u8 { (self.vol_bps >> crate::constants::ASSET_SHIFT) as u8 }
}

/// The live side of a series, delegated to the ER. The crank checks SOL against the barrier
/// every 100ms; cover is sold from the same account, so no sale can land after a touch begins.
#[account]
#[derive(InitSpace)]
pub struct Watcher {
    pub series_id: u64,
    pub barrier: i64,
    pub expiry: i64,
    pub capacity: u64,
    pub vol_bps: u32,
    pub margin_bps: u16,
    pub status: u8,
    pub settle_sent: u8,
    pub sold_cover: u64,
    pub premiums: u64,
    pub n_policies: u32,
    /// Consecutive prints at or under the barrier, and when that run began.
    pub below_prints: u32,
    pub below_since: i64,
    pub touch_ts: i64,
    pub touch_price: i64,
    pub last_price: i64,
    pub last_pt: i64,
    pub low: i64,
    pub high: i64,
    pub prints: u64,
    pub crank_runs: u64,
    /// sha256 chain over every distinct (price, publish_time) the watcher saw: the receipt.
    pub tick_hash: [u8; 32],
    pub ended_at: i64,
    pub bump: u8,
}

/// A user's deposits and payouts on Solana. The ledger in the ER reads `deposited`; the payout
/// Magic Action advances `paid_out`.
#[account]
#[derive(InitSpace)]
pub struct Bank {
    pub owner: Pubkey,
    pub deposited: u64,
    pub paid_out: u64,
    pub bump: u8,
}

