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

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Position {
    pub series_id: u64,
    pub cover: u64,
    pub premium: u64,
    pub bought_at: i64,
    pub spot_at_buy: i64,
    pub active: u8,
}

/// A user's balance and cover, delegated to the ER: buying is instant and gasless.
#[account]
#[derive(InitSpace)]
pub struct Ledger {
    pub owner: Pubkey,
    pub deposits_seen: u64,
    pub balance: u64,
    pub withdrawn_total: u64,
    pub total_premiums: u64,
    pub total_payouts: u64,
    pub positions: [Position; MAX_POSITIONS],
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Faucet {
    pub last: i64,
    pub bump: u8,
}

pub const SIDE_NONE: u8 = 0;
pub const SIDE_LONG: u8 = 1;
pub const SIDE_SHORT: u8 = 2;

/// The SOL-PERP book (delegated to the ER). The pool is every trader's counterparty, inside a
/// fixed `capacity` it reserved on Solana: open positions reserve their capped max profit.
#[account]
#[derive(InitSpace)]
pub struct PerpMarket {
    pub capacity: u64,
    pub reserved_profit: u64,
    pub oi_long: u64,
    pub oi_short: u64,
    pub collateral: u64,
    /// Traders' realised PnL net of fees (positive: traders are up, the pool owes it).
    pub net_pnl: i64,
    pub fees: u64,
    pub volume: u64,
    pub trades: u64,
    pub liquidations: u64,
    pub last_price: i64,
    /// Cumulative funding per unit notional (scale FUND_SCALE), per side.
    pub long_idx: i64,
    pub short_idx: i64,
    pub fund_ts: i64,
    /// Funding paid by traders, net (negative: the pool paid out).
    pub funding: i64,
    pub bump: u8,
}

impl PerpMarket {
    /// This hour's funding for each side, in 0.01bp of notional (positive: that side pays).
    pub fn rates(&self) -> (i64, i64) {
        let (l, s) = (self.oi_long as i128, self.oi_short as i128);
        let skew = if l + s == 0 { 0 } else { ((l - s) * SKEW_CBPS_HR as i128 / (l + s)) as i64 };
        (BORROW_CBPS_HR + skew, BORROW_CBPS_HR - skew)
    }
    /// Roll the funding indexes forward to `now` at the current rates.
    pub fn accrue(&mut self, now: i64) {
        if self.fund_ts == 0 {
            self.fund_ts = now;
        }
        let dt = (now - self.fund_ts).max(0) as i128;
        if dt == 0 {
            return;
        }
        let (rl, rs) = self.rates();
        // cbps = 1e-6 of notional; per second = cbps * 1e-6 / 3600; in index units (1e-12)
        self.long_idx += (rl as i128 * 1_000_000 * dt / 3600) as i64;
        self.short_idx += (rs as i128 * 1_000_000 * dt / 3600) as i64;
        self.fund_ts = now;
    }
    pub fn idx(&self, side: u8) -> i64 {
        if side == SIDE_LONG { self.long_idx } else { self.short_idx }
    }
}

/// Solana side of the book: how much of `net_pnl` the pool has already booked.
#[account]
#[derive(InitSpace)]
pub struct PerpVault {
    pub capacity: u64,
    pub synced_net: i64,
    pub syncs: u64,
    pub synced_at: i64,
    pub bump: u8,
}

/// One trader's SOL-PERP position (delegated to the ER). Collateral comes from the ledger.
#[account]
#[derive(InitSpace)]
pub struct Trader {
    pub owner: Pubkey,
    pub side: u8,
    /// Notional, USDC (6 dp).
    pub size: u64,
    pub collateral: u64,
    /// Entry price, 1e8.
    pub entry: i64,
    pub max_profit: u64,
    pub opened_at: i64,
    pub realized: i64,
    pub trades: u32,
    pub liquidations: u32,
    /// The side's funding index when the position opened.
    pub entry_idx: i64,
    /// Funding paid over all positions (negative: received).
    pub funding_paid: i64,
    /// Take-profit / stop-loss trigger prices (1e8), 0 = none. Checked by the order crank.
    pub tp: i64,
    pub sl: i64,
    /// Until when the order crank is scheduled.
    pub armed_until: i64,
    pub bump: u8,
}

impl Trader {
    /// Funding owed since entry at the side's index `idx` (positive: the trader owes it).
    pub fn funding(&self, idx: i64) -> i64 {
        if self.side == SIDE_NONE {
            return 0;
        }
        (self.size as i128 * (idx as i128 - self.entry_idx as i128) / FUND_SCALE) as i64
    }
    /// Unrealised PnL at `price`, before caps.
    pub fn pnl(&self, price: i64) -> i64 {
        if self.side == SIDE_NONE || self.entry <= 0 {
            return 0;
        }
        let d = self.size as i128 * (price as i128 - self.entry as i128) / self.entry as i128;
        (if self.side == SIDE_LONG { d } else { -d }) as i64
    }
    /// Equity (after funding owed) at or below 1% of notional: liquidatable.
    pub fn underwater(&self, price: i64, funding: i64) -> bool {
        self.side != SIDE_NONE && (self.collateral as i64 + self.pnl(price) - funding) <= (self.size as u128 * MAINT_BPS as u128 / BPS as u128) as i64
    }
}

#[cfg(test)]
mod perp_tests {
    use super::*;

    fn t(side: u8, lev: u64) -> Trader {
        Trader { owner: Pubkey::default(), side, size: 100_000_000 * lev, collateral: 100_000_000, entry: 100_00000000, max_profit: 500_000_000, opened_at: 0, realized: 0, trades: 0, liquidations: 0, entry_idx: 0, funding_paid: 0, tp: 0, sl: 0, armed_until: 0, bump: 0 }
    }

    #[test]
    fn pnl_both_sides() {
        assert_eq!(t(SIDE_LONG, 10).pnl(110_00000000), 100_000_000); // +10% at 10x = +100% of $100
        assert_eq!(t(SIDE_SHORT, 10).pnl(110_00000000), -100_000_000);
        assert_eq!(t(SIDE_SHORT, 5).pnl(80_00000000), 100_000_000);
    }

    #[test]
    fn liquidation_line() {
        // 10x long: equity hits 1% of $1000 notional ($10) at -9%
        assert!(!t(SIDE_LONG, 10).underwater(91_10000000, 0));
        assert!(t(SIDE_LONG, 10).underwater(91_00000000, 0));
        // 20x short liquidates on a ~+4% move
        assert!(t(SIDE_SHORT, 20).underwater(104_00000000, 0));
        assert!(!t(SIDE_SHORT, 20).underwater(103_90000000, 0));
        // funding owed counts against equity
        assert!(t(SIDE_LONG, 10).underwater(91_10000000, 2_000_000));
    }

    #[test]
    fn funding_accrues_to_the_crowded_side() {
        let mut m = PerpMarket { capacity: 0, reserved_profit: 0, oi_long: 3_000, oi_short: 1_000, collateral: 0, net_pnl: 0, fees: 0, volume: 0, trades: 0, liquidations: 0, last_price: 0, long_idx: 0, short_idx: 0, fund_ts: 1, funding: 0, bump: 0 };
        let (rl, rs) = m.rates();
        assert_eq!((rl, rs), (60, -40)); // longs pay 0.6bp/h, shorts receive 0.4bp/h
        m.accrue(1 + 3600);
        let mut tr = t(SIDE_LONG, 10); // $1,000 notional
        // one hour at 0.6bp on $1,000 = $0.06
        assert_eq!(tr.funding(m.long_idx), 60_000);
        tr.side = SIDE_SHORT;
        assert_eq!(tr.funding(m.short_idx), -40_000);
        // balanced book: just the borrow rate
        m.oi_short = 3_000;
        assert_eq!(m.rates(), (10, 10));
    }
}

/// One-click trading (Solana, read by the ER): `key` may sign trades for `owner` until
/// `expires_at`. It can buy and sell cover and trade the perp; it can never withdraw.
#[account]
#[derive(InitSpace)]
pub struct Session {
    pub owner: Pubkey,
    pub key: Pubkey,
    pub expires_at: i64,
    pub bump: u8,
}

impl Watcher {
    /// 0 SOL, 1 BTC, 2 ETH (top byte of vol_bps).
    pub fn asset(&self) -> u8 { (self.vol_bps >> crate::constants::ASSET_SHIFT) as u8 }
    pub fn vol(&self) -> u32 { self.vol_bps & crate::constants::VOL_MASK }
}
