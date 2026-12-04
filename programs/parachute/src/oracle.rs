//! Price reads. Both feeds use the Pyth PriceUpdateV2 layout: price i64 @73 (1e-8 for SOL),
//! publish_time i64 @93 (unix seconds).
use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ParaError;

fn read(ai: &AccountInfo) -> Result<(i64, i64)> {
    let d = ai.try_borrow_data()?;
    require!(d.len() >= 101, ParaError::BadAccount);
    let price = i64::from_le_bytes(d[73..81].try_into().unwrap());
    let pt = i64::from_le_bytes(d[93..101].try_into().unwrap());
    require!(price > 0, ParaError::StaleFeed);
    Ok((price, pt))
}

/// SOL/USD inside the ER (MagicBlock pricing oracle).
pub fn er_sol(ai: &AccountInfo) -> Result<(i64, i64)> {
    er_price(ai, 0)
}

/// An asset's USD price inside the ER (MagicBlock pricing oracle, Pyth Lazer).
pub fn er_price(ai: &AccountInfo, asset: u8) -> Result<(i64, i64)> {
    require!(asset < N_ASSETS, ParaError::BadParams);
    require_keys_eq!(ai.key(), ER_FEEDS[asset as usize], ParaError::BadAccount);
    require_keys_eq!(*ai.owner, PRICE_PROGRAM, ParaError::BadAccount);
    read(ai)
}

/// The second opinion for a touch: Pyth Core's SOL/USD push feed (Wormhole-verified, a separate
/// delivery path from Lazer), readable inside the ER as a cloned account. Returns the price only
/// if it is the right account and fresh.
pub fn cross_check(ai: &AccountInfo, now: i64, asset: u8) -> Option<i64> {
    if asset >= N_ASSETS || ai.key() != BASE_FEEDS[asset as usize] || *ai.owner != PYTH_RECEIVER {
        return None;
    }
    let (price, pt) = read(ai).ok()?;
    (now - pt <= MAX_XCHECK_AGE_SECS).then_some(price)
}

/// An asset's USD price on Solana (Pyth push oracle), checked for freshness.
pub fn base_price(ai: &AccountInfo, now: i64, asset: u8) -> Result<i64> {
    require!(asset < N_ASSETS, ParaError::BadParams);
    require_keys_eq!(ai.key(), BASE_FEEDS[asset as usize], ParaError::BadAccount);
    require_keys_eq!(*ai.owner, PYTH_RECEIVER, ParaError::BadAccount);
    let (price, pt) = read(ai)?;
    require!(now - pt <= MAX_BASE_FEED_AGE_SECS, ParaError::StaleFeed);
    Ok(price)
}
