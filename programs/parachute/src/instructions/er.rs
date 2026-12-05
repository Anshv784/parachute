//! Ephemeral Rollup: the watcher and the cover desk share one delegated account. A crank reads
//! SOL every 100ms; cover is sold off the same state, so sales freeze the moment SOL reaches
//! the barrier. A confirmed touch (or expiry) commits the verdict to Solana with a Magic Action.
use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use ephemeral_rollups_sdk::consts::{MAGIC_CONTEXT_ID, MAGIC_PROGRAM_ID};
use ephemeral_rollups_sdk::crank::{ScheduleCrankCpi, ScheduleTaskArgs};
use ephemeral_rollups_sdk::ephem::{CallHandler, FoldableIntentBuilder, MagicIntentBundleBuilder};
use ephemeral_rollups_sdk::{ActionArgs, ShortAccountMeta};
use solana_sha256_hasher::hashv;

use crate::constants::*;
use crate::error::ParaError;
use crate::math;
use crate::oracle;
use crate::state::*;

fn meta(key: Pubkey, is_writable: bool) -> ShortAccountMeta {
    ShortAccountMeta { pubkey: key.to_bytes().into(), is_writable }
}

// ---------------------------------------------------------------- the crank

/// Start the 100ms crank for a delegated watcher. Sent to the ER.
pub fn handle_start_watch<'info>(ctx: Context<'info, StartWatch<'info>>, task_id: i64) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    let w = &ctx.accounts.watcher;
    let now = Clock::get()?.unix_timestamp;
    require!(w.status == ST_LIVE && w.expiry > now, ParaError::SalesClosed);
    require!(w.asset() < N_ASSETS, ParaError::BadParams);
    require_keys_eq!(ctx.accounts.price_feed.key(), ER_FEEDS[w.asset() as usize], ParaError::BadAccount);
    require_keys_eq!(ctx.accounts.check_feed.key(), BASE_FEEDS[w.asset() as usize], ParaError::BadAccount);
    let tick_ix = Instruction {
        program_id: crate::ID,
        accounts: vec![
            AccountMeta::new(w.key(), false),
            AccountMeta::new_readonly(ER_FEEDS[w.asset() as usize], false),
            AccountMeta::new_readonly(BASE_FEEDS[w.asset() as usize], false),
        ],
        data: anchor_lang::InstructionData::data(&crate::instruction::Tick {}),
    };
    // one run per 100ms to expiry, plus slack so the expiry settle always fires
    let iterations = (w.expiry - now) * 1000 / TICK_MS + 1_200;
    let accs = vec![w.to_account_info(), ctx.accounts.price_feed.to_account_info(), ctx.accounts.check_feed.to_account_info(), ctx.accounts.magic_program.to_account_info()];
    ScheduleCrankCpi {
        payer: &ctx.accounts.admin,
        magic_program: &ctx.accounts.magic_program,
        instruction_accounts: &accs,
        args: ScheduleTaskArgs { task_id, execution_interval_millis: TICK_MS, iterations, instructions: vec![tick_ix] },
    }
    .invoke()
    .map_err(|_| error!(ParaError::CrankFailed))?;
    Ok(())
}

#[derive(Accounts)]
pub struct StartWatch<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(seeds = [WATCH_SEED, &watcher.series_id.to_le_bytes()], bump = watcher.bump)]
    pub watcher: Account<'info, Watcher>,
    /// CHECK: the asset's ER feed (checked in the handler)
    pub price_feed: UncheckedAccount<'info>,
    /// CHECK: the asset's Pyth Core push feed, the touch cross-check (checked in the handler)
    pub check_feed: UncheckedAccount<'info>,
    /// CHECK: magic program
    #[account(address = MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
}

/// One crank run. Anyone may call it too: it only reads the oracle. The first remaining account
/// is the Pyth Core push feed; without a fresh, agreeing second feed a touch never confirms.
pub fn handle_tick<'info>(ctx: Context<'info, Tick<'info>>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let asset = ctx.accounts.watcher.asset();
    let second = ctx.remaining_accounts.first().and_then(|ai| oracle::cross_check(ai, now, asset));
    {
        let w = &mut ctx.accounts.watcher;
        w.crank_runs += 1;
        if w.status == ST_LIVE {
            if let Ok((price, pt)) = oracle::er_price(&ctx.accounts.price_feed, asset) {
                let fresh = now - pt <= MAX_FEED_AGE_SECS;
                let new_print = pt > w.last_pt || (pt == w.last_pt && price != w.last_price);
                if fresh && new_print && pt <= w.expiry {
                    w.prints += 1;
                    w.tick_hash = hashv(&[&w.tick_hash, &price.to_le_bytes(), &pt.to_le_bytes()]).to_bytes();
                    w.last_price = price;
                    w.last_pt = pt;
                    w.low = w.low.min(price);
                    w.high = w.high.max(price);
                    let agrees = second.map_or(false, |p2| p2 <= w.barrier + w.barrier * XCHECK_BPS / 10_000);
                    if price <= w.barrier && !agrees {
                        // Lazer says touch, Pyth Core doesn't (yet): hold the count, confirm nothing
                    } else if price <= w.barrier {
                        if w.below_prints == 0 {
                            w.below_since = pt;
                        }
                        w.below_prints += 1;
                        if w.below_prints >= CONFIRM_PRINTS && pt - w.below_since >= CONFIRM_SECS {
                            w.status = ST_TOUCHED;
                            w.touch_ts = w.below_since;
                            w.touch_price = price;
                            w.ended_at = now;
                        }
                    } else {
                        w.below_prints = 0;
                        w.below_since = 0;
                    }
                }
            }
            if w.status == ST_LIVE && now >= w.expiry {
                w.status = ST_EXPIRED;
                w.ended_at = now;
            }
        }
    }
    Ok(())
}

#[derive(Accounts)]
pub struct Tick<'info> {
    #[account(mut, seeds = [WATCH_SEED, &watcher.series_id.to_le_bytes()], bump = watcher.bump)]
    pub watcher: Account<'info, Watcher>,
    /// CHECK: checked in oracle::er_sol
    pub price_feed: UncheckedAccount<'info>,
}

/// The verdict is in (touched or expired): commit the watcher to Solana, where a Magic Action
/// settles the series and the pool. Anyone may send it; their wallet pays the commit and the
/// action's fee. Users don't wait on it: claims pay out inside the ER the moment the crank calls
/// the touch.
pub fn handle_settle(ctx: Context<Settle>) -> Result<()> {
    {
        let w = &mut ctx.accounts.watcher;
        require!(w.status != ST_LIVE, ParaError::NotSettled);
        require!(w.settle_sent == 0, ParaError::BadParams);
        w.settle_sent = 1;
    }
    ctx.accounts.watcher.exit(&crate::ID)?;
    let w_ai = ctx.accounts.watcher.to_account_info();
    let payer = ctx.accounts.payer.to_account_info();
    let action = CallHandler {
        destination_program: crate::ID,
        accounts: vec![meta(ctx.accounts.series.key(), true), meta(w_ai.key(), false), meta(ctx.accounts.pool.key(), true)],
        args: ActionArgs::new(anchor_lang::InstructionData::data(&crate::instruction::SettleSeries {})),
        escrow_authority: payer.clone(),
        compute_units: 200_000,
    };
    MagicIntentBundleBuilder::new(payer, ctx.accounts.magic_context.to_account_info(), ctx.accounts.magic_program.to_account_info())
        .commit(&[w_ai])
        .add_post_commit_actions([action])
        .build_and_invoke()?;
    Ok(())
}

#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [WATCH_SEED, &watcher.series_id.to_le_bytes()], bump = watcher.bump)]
    pub watcher: Account<'info, Watcher>,
    /// CHECK: base-layer series (action target)
    #[account(seeds = [SERIES_SEED, &watcher.series_id.to_le_bytes()], bump)]
    pub series: UncheckedAccount<'info>,
    /// CHECK: base-layer pool (action target)
    #[account(seeds = [POOL_SEED], bump)]
    pub pool: UncheckedAccount<'info>,
    /// CHECK: magic program
    #[account(address = MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
    /// CHECK: magic context
    #[account(mut, address = MAGIC_CONTEXT_ID)]
    pub magic_context: UncheckedAccount<'info>,
}

/// If the settle commit never reached Solana, anyone may re-arm it 30 seconds later.
pub fn handle_rearm_settle(ctx: Context<RearmSettle>) -> Result<()> {
    let s = read_series(&ctx.accounts.series)?;
    let w = &mut ctx.accounts.watcher;
    require!(w.status != ST_LIVE && w.settle_sent == 1 && s.settled == 0, ParaError::BadParams);
    require!(Clock::get()?.unix_timestamp >= w.ended_at + 30, ParaError::TooEarly);
    w.settle_sent = 0;
    Ok(())
}

fn read_series(ai: &AccountInfo) -> Result<Series> {
    let data = ai.try_borrow_data()?;
    Series::try_deserialize(&mut &data[..])
}

#[derive(Accounts)]
pub struct RearmSettle<'info> {
    #[account(mut, seeds = [WATCH_SEED, &watcher.series_id.to_le_bytes()], bump = watcher.bump)]
    pub watcher: Account<'info, Watcher>,
    /// CHECK: base-layer series, as the ER sees it
    #[account(seeds = [SERIES_SEED, &watcher.series_id.to_le_bytes()], bump)]
    pub series: UncheckedAccount<'info>,
}

// ---------------------------------------------------------------- the cover desk

fn sync_deposits(l: &mut Ledger, bank: &Bank) {
    if bank.deposited > l.deposits_seen {
        l.balance += bank.deposited - l.deposits_seen;
        l.deposits_seen = bank.deposited;
    }
}

/// Buy `cover` USDC of payout on a series, priced live off the 100ms feed.
pub fn handle_buy_cover(ctx: Context<BuyCover>, cover: u64, max_premium: u64) -> Result<()> {
    crate::instructions::session::authorize(&ctx.accounts.authority, &ctx.accounts.owner, &ctx.accounts.session)?;
    require!(cover >= MIN_COVER, ParaError::BadParams);
    let now = Clock::get()?.unix_timestamp;
    let (price, pt) = oracle::er_price(&ctx.accounts.price_feed, ctx.accounts.watcher.asset())?;
    require!(now - pt <= MAX_FEED_AGE_SECS, ParaError::StaleFeed);
    let w = &mut ctx.accounts.watcher;
    require!(w.status == ST_LIVE && now < w.expiry - SALES_CLOSE_SECS, ParaError::SalesClosed);
    // sales stop the instant SOL is at the barrier, before a touch is even confirmed
    require!(w.below_prints == 0 && price > w.barrier, ParaError::AtBarrier);
    require!(w.sold_cover + cover <= w.capacity, ParaError::NoCapacity);
    let fair = math::touch_fair_bps(price, w.barrier, w.vol(), w.expiry - now)?;
    let q = math::quote_bps(fair, w.margin_bps)?;
    let premium = math::premium_for(cover, q)?;
    require!(premium <= max_premium, ParaError::Slippage);

    let l = &mut ctx.accounts.ledger;
    sync_deposits(l, &ctx.accounts.bank);
    require!(l.balance >= premium, ParaError::Insufficient);
    let slot = l.positions.iter().position(|p| p.active == 1 && p.series_id == w.series_id).or_else(|| l.positions.iter().position(|p| p.active == 0)).ok_or(ParaError::SlotsFull)?;
    let p = &mut l.positions[slot];
    if p.active == 0 {
        *p = Position { series_id: w.series_id, cover: 0, premium: 0, bought_at: now, spot_at_buy: price, active: 1 };
        w.n_policies += 1;
    }
    p.cover += cover;
    p.premium += premium;
    l.balance -= premium;
    l.total_premiums += premium;
    w.sold_cover += cover;
    w.premiums += premium;
    emit!(CoverBought { owner: l.owner, series_id: w.series_id, cover, premium, spot: price });
    Ok(())
}

#[event]
pub struct CoverBought {
    pub owner: Pubkey,
    pub series_id: u64,
    pub cover: u64,
    pub premium: u64,
    pub spot: i64,
}

#[derive(Accounts)]
pub struct BuyCover<'info> {
    /// The owner, or their session key.
    pub authority: Signer<'info>,
    /// CHECK: whose ledger this is; `authority` must be them or their session key
    pub owner: UncheckedAccount<'info>,
    #[account(seeds = [SESSION_SEED, owner.key().as_ref()], bump = session.bump)]
    pub session: Option<Account<'info, Session>>,
    /// CHECK: the series on Solana, read-only. Listed so its trades can be looked up by address
    /// (the watcher's address is busy with ten crank runs a second).
    #[account(seeds = [SERIES_SEED, &watcher.series_id.to_le_bytes()], bump)]
    pub series: UncheckedAccount<'info>,
    #[account(mut, seeds = [LEDGER_SEED, owner.key().as_ref()], bump = ledger.bump, has_one = owner)]
    pub ledger: Account<'info, Ledger>,
    /// The owner's deposits on Solana, as the ER sees them.
    #[account(seeds = [BANK_SEED, owner.key().as_ref()], bump = bank.bump)]
    pub bank: Account<'info, Bank>,
    #[account(mut, seeds = [WATCH_SEED, &watcher.series_id.to_le_bytes()], bump = watcher.bump)]
    pub watcher: Account<'info, Watcher>,
    /// CHECK: checked in oracle::er_sol
    pub price_feed: UncheckedAccount<'info>,
}

/// Sell cover back to the pool before expiry at the live bid (fair minus margin). This makes
/// every position a tradable YES share: take profit as SOL falls, or cut it as SOL rallies.
pub fn handle_sell_cover(ctx: Context<SellCover>, cover: u64, min_refund: u64) -> Result<()> {
    crate::instructions::session::authorize(&ctx.accounts.authority, &ctx.accounts.owner, &ctx.accounts.session)?;
    require!(cover > 0, ParaError::BadParams);
    let now = Clock::get()?.unix_timestamp;
    let (price, pt) = oracle::er_price(&ctx.accounts.price_feed, ctx.accounts.watcher.asset())?;
    require!(now - pt <= MAX_FEED_AGE_SECS, ParaError::StaleFeed);
    let w = &mut ctx.accounts.watcher;
    require!(w.status == ST_LIVE && now < w.expiry - SALES_CLOSE_SECS, ParaError::SalesClosed);
    // at the barrier the outcome is being decided: no trading either way until it resolves
    require!(w.below_prints == 0 && price > w.barrier, ParaError::AtBarrier);
    let fair = math::touch_fair_bps(price, w.barrier, w.vol(), w.expiry - now)?;
    let refund = math::refund_for(cover, math::bid_bps(fair, w.margin_bps))?;
    require!(refund >= min_refund, ParaError::Slippage);
    // refunds come only out of premiums this series took in, so the pool's reserve stays whole
    require!(refund <= w.premiums, ParaError::PoolLiquidity);

    let l = &mut ctx.accounts.ledger;
    sync_deposits(l, &ctx.accounts.bank);
    let p = l.positions.iter_mut().find(|p| p.active == 1 && p.series_id == w.series_id).ok_or(ParaError::BadParams)?;
    require!(cover <= p.cover, ParaError::Insufficient);
    let basis = u64::try_from(p.premium as u128 * cover as u128 / p.cover as u128).map_err(|_| ParaError::Overflow)?;
    p.premium -= basis;
    p.cover -= cover;
    if p.cover == 0 {
        p.active = 0;
    }
    l.balance += refund;
    l.total_premiums = l.total_premiums.saturating_sub(refund);
    w.sold_cover -= cover;
    w.premiums -= refund;
    emit!(CoverSold { owner: l.owner, series_id: w.series_id, cover, refund, spot: price });
    Ok(())
}

#[event]
pub struct CoverSold {
    pub owner: Pubkey,
    pub series_id: u64,
    pub cover: u64,
    pub refund: u64,
    pub spot: i64,
}

#[derive(Accounts)]
pub struct SellCover<'info> {
    /// The owner, or their session key.
    pub authority: Signer<'info>,
    /// CHECK: whose ledger this is; `authority` must be them or their session key
    pub owner: UncheckedAccount<'info>,
    #[account(seeds = [SESSION_SEED, owner.key().as_ref()], bump = session.bump)]
    pub session: Option<Account<'info, Session>>,
    /// CHECK: the series on Solana, read-only. Listed so its trades can be looked up by address
    /// (the watcher's address is busy with ten crank runs a second).
    #[account(seeds = [SERIES_SEED, &watcher.series_id.to_le_bytes()], bump)]
    pub series: UncheckedAccount<'info>,
    #[account(mut, seeds = [LEDGER_SEED, owner.key().as_ref()], bump = ledger.bump, has_one = owner)]
    pub ledger: Account<'info, Ledger>,
    #[account(seeds = [BANK_SEED, owner.key().as_ref()], bump = bank.bump)]
    pub bank: Account<'info, Bank>,
    #[account(mut, seeds = [WATCH_SEED, &watcher.series_id.to_le_bytes()], bump = watcher.bump)]
    pub watcher: Account<'info, Watcher>,
    /// CHECK: checked in oracle::er_sol
    pub price_feed: UncheckedAccount<'info>,
}

/// Close a position on an ended series: a touch pays the full cover into the balance. Anyone
/// may call it for anyone; it only ever credits the owner.
pub fn handle_claim(ctx: Context<Claim>) -> Result<()> {
    let w = &ctx.accounts.watcher;
    require!(w.status != ST_LIVE, ParaError::NotSettled);
    let l = &mut ctx.accounts.ledger;
    sync_deposits(l, &ctx.accounts.bank);
    let mut paid = 0u64;
    for p in l.positions.iter_mut() {
        if p.active == 1 && p.series_id == w.series_id {
            if w.status == ST_TOUCHED {
                paid += p.cover;
            }
            p.active = 0;
        }
    }
    l.balance += paid;
    l.total_payouts += paid;
    emit!(Claimed { owner: l.owner, series_id: w.series_id, paid });
    Ok(())
}

#[event]
pub struct Claimed {
    pub owner: Pubkey,
    pub series_id: u64,
    pub paid: u64,
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(mut, seeds = [LEDGER_SEED, ledger.owner.as_ref()], bump = ledger.bump)]
    pub ledger: Account<'info, Ledger>,
    #[account(seeds = [BANK_SEED, ledger.owner.as_ref()], bump = bank.bump)]
    pub bank: Account<'info, Bank>,
    #[account(seeds = [WATCH_SEED, &watcher.series_id.to_le_bytes()], bump = watcher.bump)]
    pub watcher: Account<'info, Watcher>,
}

/// Withdraw to the wallet: debit the ledger, commit it, and a Magic Action pays the USDC out
/// of the vault on Solana.
pub fn handle_withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    {
        let l = &mut ctx.accounts.ledger;
        sync_deposits(l, &ctx.accounts.bank);
        require!(amount > 0 && amount <= l.balance, ParaError::Insufficient);
        l.balance -= amount;
        l.withdrawn_total += amount;
    }
    ctx.accounts.ledger.exit(&crate::ID)?;
    let l_ai = ctx.accounts.ledger.to_account_info();
    let action = CallHandler {
        destination_program: crate::ID,
        accounts: vec![
            meta(ctx.accounts.bank.key(), true),
            meta(l_ai.key(), false),
            meta(ctx.accounts.pool.key(), false),
            meta(ctx.accounts.vault.key(), true),
            meta(ctx.accounts.user_ata.key(), true),
            meta(anchor_spl::token::ID, false),
        ],
        args: ActionArgs::new(anchor_lang::InstructionData::data(&crate::instruction::PayOut {})),
        // the owner's own action escrow pays the action's Solana fee
        escrow_authority: ctx.accounts.owner.to_account_info(),
        compute_units: 200_000,
    };
    // the owner pays for the commit (a wallet, not a delegated PDA: no fee vault needed)
    MagicIntentBundleBuilder::new(ctx.accounts.owner.to_account_info(), ctx.accounts.magic_context.to_account_info(), ctx.accounts.magic_program.to_account_info())
        .commit(&[l_ai.clone()])
        .add_post_commit_actions([action])
        .build_and_invoke()?;
    Ok(())
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut, seeds = [LEDGER_SEED, owner.key().as_ref()], bump = ledger.bump, has_one = owner)]
    pub ledger: Account<'info, Ledger>,
    #[account(seeds = [BANK_SEED, owner.key().as_ref()], bump = bank.bump)]
    pub bank: Account<'info, Bank>,
    /// CHECK: base-layer pool (action target)
    #[account(seeds = [POOL_SEED], bump)]
    pub pool: UncheckedAccount<'info>,
    /// CHECK: the pool vault (action target; the action checks it)
    pub vault: UncheckedAccount<'info>,
    /// CHECK: the owner's USDC account (action target; the action checks it)
    pub user_ata: UncheckedAccount<'info>,
    /// CHECK: magic program
    #[account(address = MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
    /// CHECK: magic context
    #[account(mut, address = MAGIC_CONTEXT_ID)]
    pub magic_context: UncheckedAccount<'info>,
}
