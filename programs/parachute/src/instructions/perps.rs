//! SOL-PERP: perpetual longs and shorts on SOL, traded in the same Ephemeral Rollup as the
//! crash markets, priced off the same 100ms oracle and backed by the same LP pool.
//!
//! - Solana: `init_perps` reserves capacity from the pool and creates the book; traders open a
//!   `Trader` account and delegate it (`open_trader`, `delegate_trader`).
//! - ER: `open_perp` / `close_perp` move collateral to and from the ledger; anyone may
//!   `liquidate` a position at 1% equity. `sync_perps` commits the book and a Magic Action
//!   (`settle_perps`) books the traders' net PnL into the pool on Solana.
use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use ephemeral_rollups_sdk::anchor::delegate;
use ephemeral_rollups_sdk::crank::{ScheduleCrankCpi, ScheduleTaskArgs};
use ephemeral_rollups_sdk::consts::{MAGIC_CONTEXT_ID, MAGIC_PROGRAM_ID};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::{CallHandler, FoldableIntentBuilder, MagicIntentBundleBuilder};
use ephemeral_rollups_sdk::{ActionArgs, ShortAccountMeta};

use crate::constants::*;
use crate::error::ParaError;
use crate::oracle;
use crate::state::*;

fn meta(pubkey: Pubkey, is_writable: bool) -> ShortAccountMeta {
    ShortAccountMeta { pubkey, is_writable }
}

// ---------------------------------------------------------------- Solana: setup

pub fn handle_init_perps(ctx: Context<InitPerps>, capacity: u64) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    let p = &mut ctx.accounts.pool;
    require!(capacity > 0 && capacity <= p.free, ParaError::PoolLiquidity);
    p.free -= capacity;
    p.reserved += capacity;
    let v = &mut ctx.accounts.perp_vault;
    v.capacity = capacity;
    v.bump = ctx.bumps.perp_vault;
    let m = &mut ctx.accounts.market;
    m.capacity = capacity;
    m.bump = ctx.bumps.market;
    Ok(())
}

#[derive(Accounts)]
pub struct InitPerps<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(init, payer = admin, space = 8 + PerpMarket::INIT_SPACE, seeds = [PERP_SEED], bump)]
    pub market: Account<'info, PerpMarket>,
    #[account(init, payer = admin, space = 8 + PerpVault::INIT_SPACE, seeds = [PERP_VAULT_SEED], bump)]
    pub perp_vault: Account<'info, PerpVault>,
    pub system_program: Program<'info, System>,
}

pub fn handle_delegate_perps(ctx: Context<DelegatePerps>) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    let (pda, _) = Pubkey::find_program_address(&[PERP_SEED], &crate::ID);
    require_keys_eq!(ctx.accounts.market.key(), pda, ParaError::BadAccount);
    let validator = ctx.accounts.validator.key();
    ctx.accounts.delegate_market(&ctx.accounts.admin, &[PERP_SEED], DelegateConfig { validator: Some(validator), ..Default::default() })?;
    Ok(())
}

#[delegate]
#[derive(Accounts)]
pub struct DelegatePerps<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    /// CHECK: the perp market PDA (checked in the handler)
    #[account(mut, del)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: ER validator identity
    pub validator: UncheckedAccount<'info>,
}

pub fn handle_open_trader(ctx: Context<OpenTrader>) -> Result<()> {
    let t = &mut ctx.accounts.trader;
    t.owner = ctx.accounts.owner.key();
    t.bump = ctx.bumps.trader;
    Ok(())
}

#[derive(Accounts)]
pub struct OpenTrader<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(init, payer = owner, space = 8 + Trader::INIT_SPACE, seeds = [TRADER_SEED, owner.key().as_ref()], bump)]
    pub trader: Account<'info, Trader>,
    pub system_program: Program<'info, System>,
}

pub fn handle_delegate_trader(ctx: Context<DelegateTrader>) -> Result<()> {
    let owner = ctx.accounts.owner.key();
    let (pda, _) = Pubkey::find_program_address(&[TRADER_SEED, owner.as_ref()], &crate::ID);
    require_keys_eq!(ctx.accounts.trader.key(), pda, ParaError::BadAccount);
    let validator = ctx.accounts.validator.key();
    ctx.accounts.delegate_trader(&ctx.accounts.owner, &[TRADER_SEED, owner.as_ref()], DelegateConfig { validator: Some(validator), ..Default::default() })?;
    Ok(())
}

#[delegate]
#[derive(Accounts)]
pub struct DelegateTrader<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    /// CHECK: the owner's trader PDA (checked in the handler)
    #[account(mut, del)]
    pub trader: UncheckedAccount<'info>,
    /// CHECK: ER validator identity
    pub validator: UncheckedAccount<'info>,
}

/// Hand the v1 book's unused capacity back to the pool (v1 had no funding and is retired).
pub fn handle_retire_perps_v1(ctx: Context<RetirePerpsV1>) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    let v = &mut ctx.accounts.old_vault;
    require!(v.capacity > 0, ParaError::BadParams);
    let left = v.capacity as i128 - v.synced_net.max(0) as i128;
    let p = &mut ctx.accounts.pool;
    p.reserved = u64::try_from(p.reserved as i128 - left).map_err(|_| ParaError::Overflow)?;
    p.free = u64::try_from(p.free as i128 + left).map_err(|_| ParaError::Overflow)?;
    v.capacity = 0;
    Ok(())
}

#[derive(Accounts)]
pub struct RetirePerpsV1<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(mut, seeds = [PERP_VAULT_V1_SEED], bump = old_vault.bump)]
    pub old_vault: Account<'info, PerpVault>,
}

// ---------------------------------------------------------------- ER: trading

fn live_price(feed: &AccountInfo) -> Result<i64> {
    let (price, pt) = oracle::er_sol(feed)?;
    require!(Clock::get()?.unix_timestamp - pt <= MAX_FEED_AGE_SECS, ParaError::StaleFeed);
    Ok(price)
}

fn sync_deposits(l: &mut Ledger, bank: &Bank) {
    if bank.deposited > l.deposits_seen {
        l.balance += bank.deposited - l.deposits_seen;
        l.deposits_seen = bank.deposited;
    }
}

fn fee_on(size: u64) -> u64 {
    (size as u128 * PERP_FEE_BPS as u128).div_ceil(BPS as u128) as u64
}

/// Accounts every trader-signed perp instruction shares. `authority` is the owner or their
/// session key; `perp_vault` is listed read-only so trades can be looked up by its address.
macro_rules! trader_accounts {
    ($name:ident) => {
        #[derive(Accounts)]
        pub struct $name<'info> {
            pub authority: Signer<'info>,
            /// CHECK: the trader's wallet; `authority` must be it or its session key
            pub owner: UncheckedAccount<'info>,
            #[account(seeds = [SESSION_SEED, owner.key().as_ref()], bump = session.bump)]
            pub session: Option<Account<'info, Session>>,
            #[account(mut, seeds = [LEDGER_SEED, owner.key().as_ref()], bump = ledger.bump, has_one = owner)]
            pub ledger: Account<'info, Ledger>,
            #[account(seeds = [BANK_SEED, owner.key().as_ref()], bump = bank.bump)]
            pub bank: Account<'info, Bank>,
            #[account(mut, seeds = [TRADER_SEED, owner.key().as_ref()], bump = trader.bump, has_one = owner)]
            pub trader: Account<'info, Trader>,
            #[account(mut, seeds = [PERP_SEED], bump = market.bump)]
            pub market: Account<'info, PerpMarket>,
            /// CHECK: base-layer perp vault, read-only (trade lookup)
            #[account(seeds = [PERP_VAULT_SEED], bump)]
            pub perp_vault: UncheckedAccount<'info>,
            /// CHECK: checked in oracle::er_sol
            pub price_feed: UncheckedAccount<'info>,
        }
    };
}
trader_accounts!(OpenPerp);
trader_accounts!(ClosePerp);
trader_accounts!(Margin);
trader_accounts!(SetOrders);

fn auth(a: &Signer, owner: &AccountInfo, s: &Option<Account<Session>>) -> Result<()> {
    crate::instructions::session::authorize(a, owner, s)
}

/// Open a SOL-PERP position: `collateral` from the Parachute balance at `size` notional.
/// `limit_price` (1e8) bounds the fill: max for a long, min for a short; 0 for none.
pub fn handle_open_perp(ctx: Context<OpenPerp>, side: u8, collateral: u64, size: u64, limit_price: i64) -> Result<()> {
    auth(&ctx.accounts.authority, &ctx.accounts.owner, &ctx.accounts.session)?;
    require!(side == SIDE_LONG || side == SIDE_SHORT, ParaError::BadParams);
    require!(collateral >= MIN_COLLATERAL && size >= collateral, ParaError::BadParams);
    require!(size <= collateral * MAX_LEVERAGE, ParaError::Leverage);
    let price = live_price(&ctx.accounts.price_feed)?;
    if limit_price > 0 {
        require!(if side == SIDE_LONG { price <= limit_price } else { price >= limit_price }, ParaError::Slippage);
    }
    let t = &mut ctx.accounts.trader;
    require!(t.side == SIDE_NONE, ParaError::PositionOpen);
    let m = &mut ctx.accounts.market;
    let now = Clock::get()?.unix_timestamp;
    m.accrue(now);
    let max_profit = collateral * MAX_PROFIT_MULT;
    // what the pool can still lose: its capacity minus traders' booked gains and open caps
    let headroom = m.capacity as i128 - (m.net_pnl.max(0) as i128) - m.reserved_profit as i128;
    require!(max_profit as i128 <= headroom, ParaError::PerpCapacity);

    let fee = fee_on(size);
    let l = &mut ctx.accounts.ledger;
    sync_deposits(l, &ctx.accounts.bank);
    require!(l.balance >= collateral + fee, ParaError::Insufficient);
    l.balance -= collateral + fee;

    t.side = side;
    t.size = size;
    t.collateral = collateral;
    t.entry = price;
    t.max_profit = max_profit;
    t.opened_at = now;
    t.entry_idx = m.idx(side);
    t.tp = 0;
    t.sl = 0;
    t.trades += 1;
    t.realized -= fee as i64;

    if side == SIDE_LONG { m.oi_long += size } else { m.oi_short += size }
    m.collateral += collateral;
    m.reserved_profit += max_profit;
    m.fees += fee;
    m.net_pnl -= fee as i64;
    m.volume += size;
    m.trades += 1;
    m.last_price = price;
    emit!(PerpOpened { owner: t.owner, side, size, collateral, entry: price });
    Ok(())
}

#[event]
pub struct PerpOpened {
    pub owner: Pubkey,
    pub side: u8,
    pub size: u64,
    pub collateral: u64,
    pub entry: i64,
}

/// Funding owed by `t` right now (rolls the market's indexes forward first).
fn owed(t: &Trader, m: &mut PerpMarket) -> Result<i64> {
    m.accrue(Clock::get()?.unix_timestamp);
    Ok(t.funding(m.idx(t.side)))
}

/// Close `bps` of the position (10_000 = all) and book it. Returns what goes back to the
/// ledger. `funding` is what the whole position owes (from `owed`); the closed share settles
/// its share of it. A liquidation always closes everything and returns nothing.
fn close_out(t: &mut Trader, m: &mut PerpMarket, price: i64, funding: i64, liquidated: bool, bps: u64) -> u64 {
    let bps = if liquidated { BPS } else { bps.clamp(1, BPS) };
    let part = |x: u64| (x as u128 * bps as u128 / BPS as u128) as u64;
    let (size, coll, cap) = if bps == BPS { (t.size, t.collateral, t.max_profit) } else { (part(t.size), part(t.collateral), part(t.max_profit)) };
    let fund = (funding as i128 * bps as i128 / BPS as i128) as i64;
    let gross = (size as i128 * (price as i128 - t.entry as i128) / t.entry as i128) as i64;
    let gross = if t.side == SIDE_LONG { gross } else { -gross };
    let (pnl, fee) = if liquidated { (-(coll as i64), 0) } else { ((gross - fund).min(cap as i64), fee_on(size)) };
    let back = (coll as i64 + pnl - fee as i64).max(0) as u64;
    let net = back as i64 - coll as i64;
    m.funding += fund;
    m.net_pnl += net;
    m.fees += fee;
    if t.side == SIDE_LONG { m.oi_long -= size } else { m.oi_short -= size }
    m.collateral -= coll;
    m.reserved_profit -= cap;
    m.volume += size;
    m.trades += 1;
    m.last_price = price;
    if liquidated {
        m.liquidations += 1;
        t.liquidations += 1;
    }
    t.funding_paid += fund;
    t.realized += net;
    // the funding owed on the part left open is carried by moving its entry index
    if bps == BPS {
        t.side = SIDE_NONE;
        t.size = 0;
        t.collateral = 0;
        t.entry = 0;
        t.max_profit = 0;
        t.tp = 0;
        t.sl = 0;
    } else {
        t.size -= size;
        t.collateral -= coll;
        t.max_profit -= cap;
    }
    back
}

