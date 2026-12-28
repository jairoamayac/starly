//! Circle's CCTP, as seen from the treasury: burn dollars here, mint them there.
//!
//! The interface is that of Circle's `TokenMessengerMinter` on Stellar. The hook asks
//! Circle's Forwarding Service to deliver on the other network, so whoever receives
//! needs no gas and nobody in between holds the money.
use soroban_sdk::{contractclient, Address, Bytes, BytesN, Env};

/// Circle's number for Solana, the one network where dollars sit in an account other
/// than the wallet itself.
pub const SOLANA: u32 = 5;
/// And for Stellar, where no burn is needed.
pub const STELLAR: u32 = 27;
/// Stellar is always final: Circle treats every burn from here as standard.
pub const STANDARD: u32 = 2_000;

#[allow(dead_code)]
#[contractclient(name = "MessengerClient")]
pub trait TokenMessengerMinter {
    #[allow(clippy::too_many_arguments)]
    fn deposit_for_burn_with_hook(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
        hook_data: Bytes,
    );
}

#[allow(dead_code)]
#[contractclient(name = "ExchangeClient")]
pub trait Exchange {
    fn swap(env: Env, from: Address, token_in: Address, amount: i128);
}

/// "cctp-forward" padded to 24 bytes, a version and the length of what follows. For
/// Solana, what follows asks Circle to open the wallet's dollar account if it has none.
pub fn forward_hook(env: &Env, domain: u32, wallet: &BytesN<32>) -> Bytes {
    let mut hook = Bytes::from_array(
        env,
        b"cctp-forward\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0",
    );
    if domain == SOLANA {
        hook.push_back(33);
        hook.push_back(1);
        hook.append(&wallet.into());
    } else {
        hook.push_back(0);
    }
    hook
}
