//! One-click trading. The wallet signs once on Solana to name a session key; for up to a week
//! that key signs rollup trades (cover, YES, perps) with no wallet popup. It can never withdraw:
//! `withdraw` still needs the wallet.
use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ParaError;
use crate::state::*;

pub fn handle_open_session(ctx: Context<OpenSession>, key: Pubkey, duration_secs: i64) -> Result<()> {
    require!(duration_secs > 0 && duration_secs <= MAX_SESSION_SECS, ParaError::BadParams);
    let s = &mut ctx.accounts.session;
    s.owner = ctx.accounts.owner.key();
    s.key = key;
    s.expires_at = Clock::get()?.unix_timestamp + duration_secs;
    s.bump = ctx.bumps.session;
    Ok(())
}

#[derive(Accounts)]
pub struct OpenSession<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(init_if_needed, payer = owner, space = 8 + Session::INIT_SPACE, seeds = [SESSION_SEED, owner.key().as_ref()], bump)]
    pub session: Account<'info, Session>,
    pub system_program: Program<'info, System>,
}

pub fn handle_revoke_session(ctx: Context<RevokeSession>) -> Result<()> {
    ctx.accounts.session.expires_at = 0;
    Ok(())
}

#[derive(Accounts)]
pub struct RevokeSession<'info> {
    pub owner: Signer<'info>,
    #[account(mut, seeds = [SESSION_SEED, owner.key().as_ref()], bump = session.bump, has_one = owner)]
    pub session: Account<'info, Session>,
}

/// The signer is the owner, or the owner's unexpired session key.
pub fn authorize(authority: &Signer, owner: &AccountInfo, session: &Option<Account<Session>>) -> Result<()> {
    if authority.key() == owner.key() {
        return Ok(());
    }
    let s = session.as_ref().ok_or(ParaError::NotAuthorized)?;
    require!(s.owner == owner.key() && s.key == authority.key() && Clock::get()?.unix_timestamp < s.expires_at, ParaError::NotAuthorized);
    Ok(())
}
