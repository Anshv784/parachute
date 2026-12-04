use anchor_lang::prelude::*;

#[error_code]
pub enum ParaError {
    #[msg("Only the admin can do this")]
    NotAdmin,
    #[msg("Wrong account")]
    BadAccount,
    #[msg("Bad parameters")]
    BadParams,
    #[msg("Price feed is stale")]
    StaleFeed,
    #[msg("Sales are closed for this series")]
    SalesClosed,
    #[msg("SOL is at the barrier right now: sales are paused")]
    AtBarrier,
    #[msg("Not enough cover capacity left in this series")]
    NoCapacity,
    #[msg("Premium is above your limit")]
    Slippage,
    #[msg("Not enough balance")]
    Insufficient,
    #[msg("All cover slots are in use; claim settled ones first")]
    SlotsFull,
    #[msg("Not settled yet")]
    NotSettled,
    #[msg("Too early")]
    TooEarly,
    #[msg("Not enough free liquidity in the pool")]
    PoolLiquidity,
    #[msg("Faucet cooldown")]
    FaucetCooldown,
    #[msg("Math overflow")]
    Overflow,
    #[msg("Crank scheduling failed")]
    CrankFailed,
    #[msg("Cover too expensive: a touch is near certain")]
    TooLikely,
    #[msg("Close your open SOL-PERP position first")]
    PositionOpen,
    #[msg("No open position")]
    NoPosition,
    #[msg("Above max leverage")]
    Leverage,
    #[msg("Not liquidatable")]
    Healthy,
    #[msg("Not enough perp capacity in the pool")]
    PerpCapacity,
    #[msg("Not authorised: sign with the wallet or an active session key")]
    NotAuthorized,
    #[msg("Trigger price is on the wrong side of the market")]
    BadTrigger,
}
