//! Solana: the two Magic Actions. Each runs right after an ER commit lands, and only then: it
//! checks that the committed account's action escrow signed, which only the delegation
//! program's executor can do.
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::error::ParaError;
use crate::state::*;

/// The executor appends the action's escrow authority and its escrow PDA, which only the
/// delegation program can sign. `authority` = Some(k) also pins whose escrow it must be.
fn escrow_signed(authority: Option<&Pubkey>, named: [&AccountInfo; 2], rest: &[AccountInfo]) -> Result<()> {
    let mut keys: Vec<(Pubkey, bool)> = named.iter().map(|a| (a.key(), a.is_signer)).collect();
    keys.extend(rest.iter().map(|a| (a.key(), a.is_signer)));
    let ok = keys.iter().any(|(auth, _)| {
        if authority.is_some_and(|k| k != auth) {
            return false;
        }
        let expected = ephemeral_rollups_sdk::pda::ephemeral_balance_pda_from_payer(auth, ACTION_ESCROW_INDEX);
        keys.iter().any(|(k, signer)| *k == expected && *signer)
    });
    require!(ok, ParaError::BadAccount);
    Ok(())
}

fn read_committed<T: AccountDeserialize>(ai: &AccountInfo) -> Result<T> {
    let data = ai.try_borrow_data()?;
    T::try_deserialize(&mut &data[..])
}

/// The watcher ended (touched or expired): copy its verdict and receipt to the Series and
/// release the pool's reserve, paying premiums in and the sold cover out. Anyone's escrow may
/// carry it: the data comes from the watcher the ER just committed, and it applies once.
pub fn handle_settle_series<'info>(ctx: Context<'info, SettleSeries<'info>>) -> Result<()> {
    escrow_signed(None, [ctx.accounts.escrow_auth.as_ref(), ctx.accounts.escrow.as_ref()], ctx.remaining_accounts)?;
    let w: Watcher = read_committed(&ctx.accounts.watcher)?;
    let s = &mut ctx.accounts.series;
    require!(w.series_id == s.id, ParaError::BadAccount);
    if s.settled == 1 || w.status == ST_LIVE {
        return Ok(());
    }
    s.status = w.status;
    s.settled = 1;
    s.sold_cover = w.sold_cover;
    s.premiums = w.premiums;
    s.n_policies = w.n_policies;
    s.touch_ts = w.touch_ts;
    s.touch_price = w.touch_price;
    s.low = w.low;
    s.high = w.high;
    s.prints = w.prints;
    s.tick_hash = w.tick_hash;
    s.settled_at = Clock::get()?.unix_timestamp;

    let payout = if w.status == ST_TOUCHED { w.sold_cover } else { 0 };
    let p = &mut ctx.accounts.pool;
    p.reserved = p.reserved.checked_sub(s.capacity).ok_or(ParaError::Overflow)?;
    p.free = p.free + s.capacity + w.premiums - payout;
    p.premiums_earned += w.premiums;
    p.payouts += payout;
    emit!(SeriesSettled { id: s.id, touched: w.status == ST_TOUCHED, payout, premiums: w.premiums });
    Ok(())
}

#[event]
pub struct SeriesSettled {
    pub id: u64,
    pub touched: bool,
    pub payout: u64,
    pub premiums: u64,
}

#[derive(Accounts)]
pub struct SettleSeries<'info> {
    #[account(mut, seeds = [SERIES_SEED, &series.id.to_le_bytes()], bump = series.bump)]
    pub series: Account<'info, Series>,
    /// CHECK: the committed watcher (owned by the delegation program); read raw
    #[account(seeds = [WATCH_SEED, &series.id.to_le_bytes()], bump)]
    pub watcher: UncheckedAccount<'info>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    /// CHECK: escrow authority / escrow appended by the executor (verified in the handler)
    pub escrow_auth: UncheckedAccount<'info>,
    /// CHECK: see above
    pub escrow: UncheckedAccount<'info>,
}

/// The ledger committed a withdrawal: send the USDC it owes from the vault to the owner.
pub fn handle_pay_out<'info>(ctx: Context<'info, PayOut<'info>>) -> Result<()> {
    escrow_signed(Some(&ctx.accounts.bank.owner), [ctx.accounts.escrow_auth.as_ref(), ctx.accounts.escrow.as_ref()], ctx.remaining_accounts)?;
    let l: Ledger = read_committed(&ctx.accounts.ledger)?;
    let bank = &mut ctx.accounts.bank;
    require_keys_eq!(l.owner, bank.owner, ParaError::BadAccount);
    let owed = l.withdrawn_total.saturating_sub(bank.paid_out);
    if owed == 0 {
        return Ok(());
    }
    bank.paid_out = l.withdrawn_total;
    let pool = &ctx.accounts.pool;
    let seeds: &[&[u8]] = &[POOL_SEED, &[pool.bump]];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer { from: ctx.accounts.vault.to_account_info(), to: ctx.accounts.user_ata.to_account_info(), authority: pool.to_account_info() },
            &[seeds],
        ),
        owed,
    )
}

#[derive(Accounts)]
pub struct PayOut<'info> {
    #[account(mut, seeds = [BANK_SEED, bank.owner.as_ref()], bump = bank.bump)]
    pub bank: Account<'info, Bank>,
    /// CHECK: the committed ledger; read raw
    #[account(seeds = [LEDGER_SEED, bank.owner.as_ref()], bump)]
    pub ledger: UncheckedAccount<'info>,
    #[account(seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(mut, address = pool.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, associated_token::mint = pool.mint, associated_token::authority = bank.owner)]
    pub user_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    /// CHECK: escrow authority / escrow appended by the executor (verified in the handler)
    pub escrow_auth: UncheckedAccount<'info>,
    /// CHECK: see above
    pub escrow: UncheckedAccount<'info>,
}

/// After `sync_perps` commits the book: move the change in traders' net PnL between the pool
/// and the perp reserve. Traders' gains come out of the reserved capacity; their losses and the
/// fees go to the pool's free liquidity. Applies only the delta since the last sync.
pub fn handle_settle_perps<'info>(ctx: Context<'info, SettlePerps<'info>>) -> Result<()> {
    escrow_signed(None, [ctx.accounts.escrow_auth.as_ref(), ctx.accounts.escrow.as_ref()], ctx.remaining_accounts)?;
    let m: PerpMarket = read_committed(&ctx.accounts.market)?;
    let v = &mut ctx.accounts.perp_vault;
    let (old, new) = (v.synced_net, m.net_pnl);
    if old == new {
        return Ok(());
    }
    let used = |x: i64| x.max(0) as i128; // paid to traders, out of the reserve
    let gain = |x: i64| (-x).max(0) as i128; // won by the pool
    let p = &mut ctx.accounts.pool;
    let reserved = p.reserved as i128 - (used(new) - used(old));
    let free = p.free as i128 + (gain(new) - gain(old));
    require!(reserved >= 0 && free >= 0, ParaError::Overflow);
    p.reserved = reserved as u64;
    p.free = free as u64;
    if new > old {
        p.payouts += (new - old) as u64;
    } else {
        p.premiums_earned += (old - new) as u64;
    }
    v.synced_net = new;
    v.syncs += 1;
    v.synced_at = Clock::get()?.unix_timestamp;
    Ok(())
}

#[derive(Accounts)]
pub struct SettlePerps<'info> {
    #[account(mut, seeds = [PERP_VAULT_SEED], bump = perp_vault.bump)]
    pub perp_vault: Account<'info, PerpVault>,
    /// CHECK: the committed perp market (owned by the delegation program); read raw
    #[account(seeds = [PERP_SEED], bump)]
    pub market: UncheckedAccount<'info>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    /// CHECK: the action's escrow authority (any wallet)
    pub escrow_auth: UncheckedAccount<'info>,
    /// CHECK: its escrow PDA, signed by the delegation program
    pub escrow: UncheckedAccount<'info>,
}
