//! Pricing for the crash markets.
//!
//! A YES share pays $1 if SOL trades at or below the barrier B at any moment before expiry. Model
//! log(SOL) as a driftless Brownian motion with volatility sigma. By the reflection principle, the
//! chance that it reaches a level `d` below where it starts within time T is
//!
//! ```text
//! P(touch) = 2 * N(-d / (sigma * sqrt(T))) = erfc(d / (sigma * sqrt(2T)))
//! ```
//!
//! where d = ln(S / B) and N is the standard normal CDF. That is the fair price of YES. The pool
//! sells YES at fair + margin and buys it back at fair - margin/2.
use anchor_lang::prelude::*;

use crate::constants::BPS;
use crate::error::ParaError;

/// Floor on the sell price, so far-out cover is never free.
pub const MIN_PRICE_BPS: u64 = 10;
/// Above this the touch is close to certain: the pool stops selling.
pub const MAX_PRICE_BPS: u64 = 9_000;

const YEAR_SECS: f64 = 365.0 * 86_400.0;

/// Fair YES price in bps for spot `s` and barrier `b` (both 1e8), annual vol `vol_bps`, `secs` left.
pub fn touch_fair_bps(s: i64, b: i64, vol_bps: u32, secs: i64) -> Result<u64> {
    require!(s > 0 && b > 0 && b < s && secs > 0 && vol_bps > 0, ParaError::BadParams);
    let d = libm::log(s as f64 / b as f64); // > 0: how far, in log terms, SOL has to fall
    let sigma_t = (vol_bps as f64 / BPS as f64) * libm::sqrt(secs as f64 / YEAR_SECS);
    let p = libm::erfc(d / (sigma_t * core::f64::consts::SQRT_2));
    Ok((p.clamp(0.0, 1.0) * BPS as f64) as u64)
}

/// The pool's sell price for YES: fair plus `margin_bps` of fair, floored, refused near certainty.
pub fn quote_bps(fair: u64, margin_bps: u16) -> Result<u64> {
    let ask = fair + fair * margin_bps as u64 / BPS;
    require!(ask <= MAX_PRICE_BPS, ParaError::TooLikely);
    Ok(ask.max(MIN_PRICE_BPS))
}

/// The pool's buy-back price for YES: fair minus half the margin. Always below the sell price,
/// so buying and selling straight back can never take money out of the pool.
pub fn bid_bps(fair: u64, margin_bps: u16) -> u64 {
    fair.saturating_sub(fair * margin_bps as u64 / (2 * BPS))
}

/// Cost of `cover` (USDC, 6dp) at `ask` bps, rounded up.
pub fn premium_for(cover: u64, ask: u64) -> Result<u64> {
    u64::try_from((cover as u128 * ask as u128).div_ceil(BPS as u128)).map_err(|_| ParaError::Overflow.into())
}

/// Refund for selling `cover` back at `bid` bps, rounded down.
pub fn refund_for(cover: u64, bid: u64) -> Result<u64> {
    u64::try_from(cover as u128 * bid as u128 / BPS as u128).map_err(|_| ParaError::Overflow.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    const WEEK: i64 = 7 * 86_400;
    const S: i64 = 100_00000000;

    #[test]
    fn deeper_floors_cost_less() {
        let f = |b: i64| touch_fair_bps(S, b, 7_000, WEEK).unwrap();
        let (p10, p20, p30) = (f(90_00000000), f(80_00000000), f(70_00000000));
        assert!(p10 > p20 && p20 > p30, "{p10} {p20} {p30}");
        // at 70% vol a -10% touch inside a week is roughly one in three
        assert!((2_500..4_500).contains(&p10), "{p10}");
    }

    #[test]
    fn more_time_costs_more() {
        let b = 90_00000000;
        assert!(touch_fair_bps(S, b, 7_000, 86_400).unwrap() < touch_fair_bps(S, b, 7_000, WEEK).unwrap());
    }

    #[test]
    fn matches_the_closed_form() {
        // d = ln(100/90) = 0.10536, sigma*sqrt(T) = 0.7*sqrt(7/365) = 0.09694
        // P = erfc(0.10536 / (0.09694 * 1.41421)) = erfc(0.76853) = 0.2772
        let p = touch_fair_bps(S, 90_00000000, 7_000, WEEK).unwrap();
        assert!((2_760..2_785).contains(&p), "{p}");
    }

    #[test]
    fn bad_inputs_refused() {
        assert!(touch_fair_bps(S, S, 7_000, WEEK).is_err());
        assert!(touch_fair_bps(S, 90_00000000, 7_000, 0).is_err());
    }

    #[test]
    fn quotes_and_spread() {
        assert_eq!(quote_bps(1_000, 2_000).unwrap(), 1_200);
        assert_eq!(quote_bps(1, 2_000).unwrap(), MIN_PRICE_BPS);
        assert!(quote_bps(8_000, 2_000).is_err());
        assert_eq!(premium_for(100_000_000, 1_200).unwrap(), 12_000_000);
        assert_eq!(bid_bps(1_000, 2_000), 900);
        assert_eq!(refund_for(100_000_000, 900).unwrap(), 9_000_000);
        for fair in [0u64, 1, 37, 1_000, 7_499] {
            assert!(bid_bps(fair, 2_000) <= quote_bps(fair, 2_000).unwrap());
        }
    }
}
