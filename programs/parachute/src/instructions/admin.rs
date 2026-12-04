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

// ---------------------------------------------------------------- series

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct SeriesArgs {
    /// Barrier distance below spot, in bps (1000 = SOL -10%).
    pub drop_bps: u32,
    pub duration_secs: i64,
    /// Most cover (USDC) the pool will write on this series; reserved in full now.
    pub capacity: u64,
    /// Annualised SOL volatility used to price cover, in bps.
    pub vol_bps: u32,
    pub margin_bps: u16,
}

/// Open a series: barrier from Pyth on Solana, capacity reserved from the pool, and the
/// watcher created (it is delegated to the ER in the same transaction).
pub fn handle_create_series(ctx: Context<CreateSeries>, args: SeriesArgs) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    require!(args.drop_bps >= 5 && args.drop_bps <= 9_000, ParaError::BadParams);
    require!(args.duration_secs >= 120 && args.duration_secs <= 90 * 86_400, ParaError::BadParams);
    let asset = (args.vol_bps >> ASSET_SHIFT) as u8;
    let vol = args.vol_bps & VOL_MASK;
    require!(asset < N_ASSETS && vol >= 1_000 && vol <= 50_000, ParaError::BadParams);
    require!(args.capacity >= MIN_COVER, ParaError::BadParams);
    let now = Clock::get()?.unix_timestamp;
    let spot = oracle::base_price(&ctx.accounts.price_feed, now, asset)?;
    let barrier = (spot as i128 * (BPS - args.drop_bps as u64) as i128 / BPS as i128) as i64;

    let pool = &mut ctx.accounts.pool;
    require!(pool.free >= args.capacity, ParaError::PoolLiquidity);
    pool.free -= args.capacity;
    pool.reserved += args.capacity;
    let id = pool.series_count;
    pool.series_count += 1;
    let expiry = now + args.duration_secs;
    pool.max_expiry = pool.max_expiry.max(expiry);

    let s = &mut ctx.accounts.series;
    s.id = id;
    s.drop_bps = args.drop_bps;
    s.spot_open = spot;
    s.barrier = barrier;
    s.open_ts = now;
    s.expiry = expiry;
    s.capacity = args.capacity;
    s.vol_bps = args.vol_bps;
    s.margin_bps = args.margin_bps;
    s.bump = ctx.bumps.series;

    let w = &mut ctx.accounts.watcher;
    w.series_id = id;
    w.barrier = barrier;
    w.expiry = expiry;
    w.capacity = args.capacity;
    w.vol_bps = args.vol_bps;
    w.margin_bps = args.margin_bps;
    w.low = spot;
    w.high = spot;
    w.last_price = spot;
    w.bump = ctx.bumps.watcher;
    emit!(SeriesOpened { id, barrier, spot, expiry, capacity: args.capacity });
    Ok(())
}

#[event]
pub struct SeriesOpened {
    pub id: u64,
    pub barrier: i64,
    pub spot: i64,
    pub expiry: i64,
    pub capacity: u64,
}

#[derive(Accounts)]
pub struct CreateSeries<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(init, payer = admin, space = 8 + Series::INIT_SPACE, seeds = [SERIES_SEED, &pool.series_count.to_le_bytes()], bump)]
    pub series: Account<'info, Series>,
    #[account(init, payer = admin, space = 8 + Watcher::INIT_SPACE, seeds = [WATCH_SEED, &pool.series_count.to_le_bytes()], bump)]
    pub watcher: Account<'info, Watcher>,
    /// CHECK: the asset's Pyth push feed (checked in oracle::base_price)
    pub price_feed: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

/// Hand the watcher to the ER validator.
pub fn handle_delegate_watcher(ctx: Context<DelegateWatcher>, series_id: u64) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ADMIN, ParaError::NotAdmin);
    let idb = series_id.to_le_bytes();
    let (pda, _) = Pubkey::find_program_address(&[WATCH_SEED, &idb], &crate::ID);
    require_keys_eq!(ctx.accounts.watcher.key(), pda, ParaError::BadAccount);
    let validator = ctx.accounts.validator.key();
    ctx.accounts.delegate_watcher(&ctx.accounts.admin, &[WATCH_SEED, &idb], DelegateConfig { validator: Some(validator), ..Default::default() })?;
    Ok(())
}

#[delegate]
#[derive(Accounts)]
pub struct DelegateWatcher<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    /// CHECK: the watcher PDA (checked in the handler)
    #[account(mut, del)]
    pub watcher: UncheckedAccount<'info>,
    /// CHECK: ER validator identity
    pub validator: UncheckedAccount<'info>,
}
