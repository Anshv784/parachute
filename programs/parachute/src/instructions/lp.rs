//! Solana: liquidity providers fund the cover pool and earn the premiums.
use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::error::ParaError;
use crate::state::*;

/// Exits wait this long past the last live expiry, so the settle commit has landed.
pub const EXIT_BUFFER_SECS: i64 = 300;

fn pool_value(p: &Pool) -> u64 {
    p.free + p.reserved
}

pub fn handle_lp_deposit(ctx: Context<LpDeposit>, amount: u64) -> Result<()> {
    require!(amount >= MIN_COVER, ParaError::BadParams);
    let pool = &mut ctx.accounts.pool;
    let shares = if pool.total_shares == 0 || pool_value(pool) == 0 {
        amount
    } else {
        u64::try_from(amount as u128 * pool.total_shares as u128 / pool_value(pool) as u128).map_err(|_| ParaError::Overflow)?
    };
    require!(shares > 0, ParaError::BadParams);
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer { from: ctx.accounts.user_ata.to_account_info(), to: ctx.accounts.vault.to_account_info(), authority: ctx.accounts.owner.to_account_info() },
        ),
        amount,
    )?;
    pool.free += amount;
    pool.total_shares += shares;
    let lp = &mut ctx.accounts.lp;
    lp.owner = ctx.accounts.owner.key();
    lp.shares += shares;
    lp.deposited += amount;
    lp.bump = ctx.bumps.lp;
    Ok(())
}

#[derive(Accounts)]
pub struct LpDeposit<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(init_if_needed, payer = owner, space = 8 + LpPosition::INIT_SPACE, seeds = [LP_SEED, owner.key().as_ref()], bump)]
    pub lp: Account<'info, LpPosition>,
    #[account(mut, associated_token::mint = pool.mint, associated_token::authority = owner)]
    pub user_ata: Account<'info, TokenAccount>,
    #[account(mut, address = pool.vault)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

/// Queue shares for exit. They keep earning and keep backing cover until every series live
/// now has expired and settled: an LP can't run from a crash already under way.
pub fn handle_lp_request_exit(ctx: Context<LpRequestExit>, shares: u64) -> Result<()> {
    let lp = &mut ctx.accounts.lp;
    require!(shares > 0 && shares <= lp.shares, ParaError::Insufficient);
    lp.shares -= shares;
    lp.pending_shares += shares;
    let now = Clock::get()?.unix_timestamp;
    lp.unlock_at = ctx.accounts.pool.max_expiry.max(now) + EXIT_BUFFER_SECS;
    Ok(())
}

#[derive(Accounts)]
pub struct LpRequestExit<'info> {
    pub owner: Signer<'info>,
    #[account(seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(mut, seeds = [LP_SEED, owner.key().as_ref()], bump = lp.bump, has_one = owner)]
    pub lp: Account<'info, LpPosition>,
}

pub fn handle_lp_exit(ctx: Context<LpExit>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let pool = &mut ctx.accounts.pool;
    let lp = &mut ctx.accounts.lp;
    require!(lp.pending_shares > 0, ParaError::Insufficient);
    require!(now >= lp.unlock_at, ParaError::TooEarly);
    let amount = u64::try_from(lp.pending_shares as u128 * pool_value(pool) as u128 / pool.total_shares as u128).map_err(|_| ParaError::Overflow)?;
    require!(amount <= pool.free, ParaError::PoolLiquidity);
    pool.free -= amount;
    pool.total_shares -= lp.pending_shares;
    lp.pending_shares = 0;
    lp.withdrawn += amount;
    let seeds: &[&[u8]] = &[POOL_SEED, &[pool.bump]];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer { from: ctx.accounts.vault.to_account_info(), to: ctx.accounts.user_ata.to_account_info(), authority: pool.to_account_info() },
            &[seeds],
        ),
        amount,
    )
}

#[derive(Accounts)]
pub struct LpExit<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(mut, seeds = [LP_SEED, owner.key().as_ref()], bump = lp.bump, has_one = owner)]
    pub lp: Account<'info, LpPosition>,
    #[account(init_if_needed, payer = owner, associated_token::mint = mint, associated_token::authority = owner)]
    pub user_ata: Account<'info, TokenAccount>,
    #[account(address = pool.mint)]
    pub mint: Account<'info, anchor_spl::token::Mint>,
    #[account(mut, address = pool.vault)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}
