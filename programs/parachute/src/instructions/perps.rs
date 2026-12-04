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

