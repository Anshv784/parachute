//! Solana: a user opens an account (bank + ledger, the ledger delegated to the ER) and deposits.
use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
use ephemeral_rollups_sdk::anchor::delegate;
use ephemeral_rollups_sdk::cpi::DelegateConfig;

use crate::constants::*;
use crate::error::ParaError;
use crate::state::*;

pub fn handle_open_account(ctx: Context<OpenAccount>) -> Result<()> {
    let owner = ctx.accounts.owner.key();
    let b = &mut ctx.accounts.bank;
    b.owner = owner;
    b.bump = ctx.bumps.bank;
    let l = &mut ctx.accounts.ledger;
    l.owner = owner;
    l.bump = ctx.bumps.ledger;
    Ok(())
}

#[derive(Accounts)]
pub struct OpenAccount<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(init, payer = owner, space = 8 + Bank::INIT_SPACE, seeds = [BANK_SEED, owner.key().as_ref()], bump)]
    pub bank: Account<'info, Bank>,
    #[account(init, payer = owner, space = 8 + Ledger::INIT_SPACE, seeds = [LEDGER_SEED, owner.key().as_ref()], bump)]
    pub ledger: Account<'info, Ledger>,
    /// Payouts land here, so it must exist before the first withdrawal.
    #[account(init_if_needed, payer = owner, associated_token::mint = mint, associated_token::authority = owner)]
    pub user_ata: Account<'info, TokenAccount>,
    #[account(address = pool.mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

/// Hand the ledger to the ER validator (same transaction as `open_account`).
pub fn handle_delegate_ledger(ctx: Context<DelegateLedger>) -> Result<()> {
    let owner = ctx.accounts.owner.key();
    let (pda, _) = Pubkey::find_program_address(&[LEDGER_SEED, owner.as_ref()], &crate::ID);
    require_keys_eq!(ctx.accounts.ledger.key(), pda, ParaError::BadAccount);
    let validator = ctx.accounts.validator.key();
    ctx.accounts.delegate_ledger(&ctx.accounts.owner, &[LEDGER_SEED, owner.as_ref()], DelegateConfig { validator: Some(validator), ..Default::default() })?;
    Ok(())
}

#[delegate]
#[derive(Accounts)]
pub struct DelegateLedger<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    /// CHECK: the owner's ledger PDA (checked in the handler)
    #[account(mut, del)]
    pub ledger: UncheckedAccount<'info>,
    /// CHECK: ER validator identity
    pub validator: UncheckedAccount<'info>,
}

/// Move USDC into the vault. The ER ledger picks it up on the next buy (it reads `deposited`).
pub fn handle_deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    require!(amount > 0, ParaError::BadParams);
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer { from: ctx.accounts.user_ata.to_account_info(), to: ctx.accounts.vault.to_account_info(), authority: ctx.accounts.owner.to_account_info() },
        ),
        amount,
    )?;
    ctx.accounts.bank.deposited += amount;
    Ok(())
}

#[derive(Accounts)]
pub struct Deposit<'info> {
    pub owner: Signer<'info>,
    #[account(seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(mut, seeds = [BANK_SEED, owner.key().as_ref()], bump = bank.bump, has_one = owner)]
    pub bank: Account<'info, Bank>,
    #[account(mut, associated_token::mint = pool.mint, associated_token::authority = owner)]
    pub user_ata: Account<'info, TokenAccount>,
    #[account(mut, address = pool.vault)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
