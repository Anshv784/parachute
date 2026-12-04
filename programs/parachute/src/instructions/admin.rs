//! Solana: pool setup, the devnet test-USDC faucet, and opening cover series.
use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};
use ephemeral_rollups_sdk::anchor::delegate;
use ephemeral_rollups_sdk::cpi::DelegateConfig;

use crate::constants::*;
use crate::error::ParaError;
use crate::oracle;
use crate::state::*;

// ---------------------------------------------------------------- devnet test USDC

pub fn handle_init_test_mint(ctx: Context<InitTestMint>) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    Ok(())
}

#[derive(Accounts)]
pub struct InitTestMint<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, seeds = [MINT_SEED], bump, mint::decimals = USDC_DECIMALS, mint::authority = mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_faucet(ctx: Context<UseFaucet>) -> Result<()> {
    #[cfg(feature = "mainnet")]
    return err!(ParaError::BadParams);
    #[allow(unreachable_code)]
    {
        let now = Clock::get()?.unix_timestamp;
        let f = &mut ctx.accounts.faucet;
        require!(f.last == 0 || now >= f.last + FAUCET_COOLDOWN_SECS, ParaError::FaucetCooldown);
        f.last = now;
        f.bump = ctx.bumps.faucet;
        let seeds: &[&[u8]] = &[MINT_SEED, &[ctx.bumps.mint]];
        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                MintTo { mint: ctx.accounts.mint.to_account_info(), to: ctx.accounts.ata.to_account_info(), authority: ctx.accounts.mint.to_account_info() },
                &[seeds],
            ),
            FAUCET_AMOUNT,
        )
    }
}

#[derive(Accounts)]
pub struct UseFaucet<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(mut, seeds = [MINT_SEED], bump)]
    pub mint: Account<'info, Mint>,
    #[account(init_if_needed, payer = user, associated_token::mint = mint, associated_token::authority = user)]
    pub ata: Account<'info, TokenAccount>,
    #[account(init_if_needed, payer = user, space = 8 + Faucet::INIT_SPACE, seeds = [FAUCET_SEED, user.key().as_ref()], bump)]
    pub faucet: Account<'info, Faucet>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

/// Devnet only: the admin mints test USDC to seed the LP pool.
pub fn handle_admin_mint(ctx: Context<AdminMint>, amount: u64) -> Result<()> {
    #[cfg(feature = "mainnet")]
    return err!(ParaError::BadParams);
    #[allow(unreachable_code)]
    {
        require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
        let seeds: &[&[u8]] = &[MINT_SEED, &[ctx.bumps.mint]];
        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                MintTo { mint: ctx.accounts.mint.to_account_info(), to: ctx.accounts.ata.to_account_info(), authority: ctx.accounts.mint.to_account_info() },
                &[seeds],
            ),
            amount,
        )
    }
}

#[derive(Accounts)]
pub struct AdminMint<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, seeds = [MINT_SEED], bump)]
    pub mint: Account<'info, Mint>,
    #[account(init_if_needed, payer = admin, associated_token::mint = mint, associated_token::authority = admin)]
    pub ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

// ---------------------------------------------------------------- pool

pub fn handle_init_pool(ctx: Context<InitPool>) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    let p = &mut ctx.accounts.pool;
    p.mint = ctx.accounts.mint.key();
    p.vault = ctx.accounts.vault.key();
    p.bump = ctx.bumps.pool;
    Ok(())
}

#[derive(Accounts)]
pub struct InitPool<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Pool::INIT_SPACE, seeds = [POOL_SEED], bump)]
    pub pool: Account<'info, Pool>,
    pub mint: Account<'info, Mint>,
    #[account(init, payer = admin, associated_token::mint = mint, associated_token::authority = pool)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

