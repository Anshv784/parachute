//! Parachute — one-tap crash cover for Solana bags.
//!
//! Cover pays out if SOL touches a barrier (-10/-20/-30%) before expiry. Memecoins move with SOL
//! (beta ~1.1-1.4), so cover sized to bag x beta x drop offsets most of a market-wide crash,
//! with no liquidation and no funding: the premium is the most you can lose.
//!
//! The touch is watched on a MagicBlock Ephemeral Rollup. A crank reads SOL from the MagicBlock
//! pricing oracle every 100ms and cover is sold off the same delegated account, so sales freeze
//! the instant SOL reaches the barrier. A touch must hold for 2 seconds of prints to count. The
//! verdict, with a hash chain of every print the watcher saw, commits to Solana, where a Magic
//! Action settles the pool. LPs fund the pool with USDC and earn the premiums.
#![allow(deprecated)]
#![allow(unexpected_cfgs)]

#[cfg(all(target_os = "solana", feature = "custom-panic"))]
#[no_mangle]
fn custom_panic(_: &core::panic::PanicInfo<'_>) {}

use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::ephemeral;

pub mod constants;
pub mod error;
pub mod instructions;
pub mod math;
pub mod oracle;
pub mod state;

pub use constants::*;
pub use error::*;
pub use instructions::*;
pub use state::*;

declare_id!("FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw");

#[ephemeral]
#[program]
pub mod parachute {
    use super::*;

    // ---- Solana: setup

    pub fn init_test_mint(ctx: Context<InitTestMint>) -> Result<()> {
        instructions::admin::handle_init_test_mint(ctx)
    }

    pub fn faucet(ctx: Context<UseFaucet>) -> Result<()> {
        instructions::admin::handle_faucet(ctx)
    }

    pub fn admin_mint(ctx: Context<AdminMint>, amount: u64) -> Result<()> {
        instructions::admin::handle_admin_mint(ctx, amount)
    }

    pub fn init_pool(ctx: Context<InitPool>) -> Result<()> {
        instructions::admin::handle_init_pool(ctx)
    }

    pub fn create_series(ctx: Context<CreateSeries>, args: SeriesArgs) -> Result<()> {
        instructions::admin::handle_create_series(ctx, args)
    }

    pub fn delegate_watcher(ctx: Context<DelegateWatcher>, series_id: u64) -> Result<()> {
        instructions::admin::handle_delegate_watcher(ctx, series_id)
    }

    // ---- Solana: liquidity providers

    pub fn lp_deposit(ctx: Context<LpDeposit>, amount: u64) -> Result<()> {
        instructions::lp::handle_lp_deposit(ctx, amount)
    }

    pub fn lp_request_exit(ctx: Context<LpRequestExit>, shares: u64) -> Result<()> {
        instructions::lp::handle_lp_request_exit(ctx, shares)
    }

    pub fn lp_exit(ctx: Context<LpExit>) -> Result<()> {
        instructions::lp::handle_lp_exit(ctx)
    }

    // ---- Solana: users

    pub fn open_account(ctx: Context<OpenAccount>) -> Result<()> {
        instructions::user::handle_open_account(ctx)
    }

    pub fn delegate_ledger(ctx: Context<DelegateLedger>) -> Result<()> {
        instructions::user::handle_delegate_ledger(ctx)
    }

    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        instructions::user::handle_deposit(ctx, amount)
    }

    // ---- Ephemeral Rollup: the watcher

    pub fn start_watch<'info>(ctx: Context<'info, StartWatch<'info>>, task_id: i64) -> Result<()> {
        instructions::er::handle_start_watch(ctx, task_id)
    }

    pub fn tick<'info>(ctx: Context<'info, Tick<'info>>) -> Result<()> {
        instructions::er::handle_tick(ctx)
    }

    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        instructions::er::handle_settle(ctx)
    }

    pub fn rearm_settle(ctx: Context<RearmSettle>) -> Result<()> {
        instructions::er::handle_rearm_settle(ctx)
    }

    // ---- Ephemeral Rollup: the cover desk

    pub fn buy_cover(ctx: Context<BuyCover>, cover: u64, max_premium: u64) -> Result<()> {
        instructions::er::handle_buy_cover(ctx, cover, max_premium)
    }

    pub fn sell_cover(ctx: Context<SellCover>, cover: u64, min_refund: u64) -> Result<()> {
        instructions::er::handle_sell_cover(ctx, cover, min_refund)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        instructions::er::handle_claim(ctx)
    }

    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        instructions::er::handle_withdraw(ctx, amount)
    }

    // ---- SOL-PERP: setup on Solana, trading in the ER

    pub fn init_perps(ctx: Context<InitPerps>, capacity: u64) -> Result<()> {
        instructions::perps::handle_init_perps(ctx, capacity)
    }

    pub fn retire_perps_v1(ctx: Context<RetirePerpsV1>) -> Result<()> {
        instructions::perps::handle_retire_perps_v1(ctx)
    }

    pub fn delegate_perps(ctx: Context<DelegatePerps>) -> Result<()> {
        instructions::perps::handle_delegate_perps(ctx)
    }

    pub fn open_trader(ctx: Context<OpenTrader>) -> Result<()> {
        instructions::perps::handle_open_trader(ctx)
    }

    pub fn delegate_trader(ctx: Context<DelegateTrader>) -> Result<()> {
        instructions::perps::handle_delegate_trader(ctx)
    }

    pub fn open_perp(ctx: Context<OpenPerp>, side: u8, collateral: u64, size: u64, limit_price: i64) -> Result<()> {
        instructions::perps::handle_open_perp(ctx, side, collateral, size, limit_price)
    }

    pub fn close_perp(ctx: Context<ClosePerp>, bps: u16, limit_price: i64) -> Result<()> {
        instructions::perps::handle_close_perp(ctx, bps, limit_price)
    }

    pub fn margin(ctx: Context<Margin>, add: bool, amount: u64) -> Result<()> {
        instructions::perps::handle_margin(ctx, add, amount)
    }

    pub fn set_orders(ctx: Context<SetOrders>, tp: i64, sl: i64) -> Result<()> {
        instructions::perps::handle_set_orders(ctx, tp, sl)
    }

    pub fn arm_trader<'info>(ctx: Context<'info, ArmTrader<'info>>, task_id: i64) -> Result<()> {
        instructions::perps::handle_arm_trader(ctx, task_id)
    }

    pub fn check_orders(ctx: Context<CheckOrders>) -> Result<()> {
        instructions::perps::handle_check_orders(ctx)
    }

    // ---- one-click trading

    pub fn open_session(ctx: Context<OpenSession>, key: Pubkey, duration_secs: i64) -> Result<()> {
        instructions::session::handle_open_session(ctx, key, duration_secs)
    }

    pub fn revoke_session(ctx: Context<RevokeSession>) -> Result<()> {
        instructions::session::handle_revoke_session(ctx)
    }

    pub fn liquidate(ctx: Context<Liquidate>) -> Result<()> {
        instructions::perps::handle_liquidate(ctx)
    }

    pub fn sync_perps(ctx: Context<SyncPerps>) -> Result<()> {
        instructions::perps::handle_sync_perps(ctx)
    }

    // ---- Solana: Magic Actions (run after an ER commit lands)

    pub fn settle_series<'info>(ctx: Context<'info, SettleSeries<'info>>) -> Result<()> {
        instructions::actions::handle_settle_series(ctx)
    }

    pub fn pay_out<'info>(ctx: Context<'info, PayOut<'info>>) -> Result<()> {
        instructions::actions::handle_pay_out(ctx)
    }

    pub fn settle_perps<'info>(ctx: Context<'info, SettlePerps<'info>>) -> Result<()> {
        instructions::actions::handle_settle_perps(ctx)
    }
}
