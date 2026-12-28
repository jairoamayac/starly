//! What a dollar is worth, as published on Stellar by a SEP-40 oracle such as Reflector.
use soroban_sdk::{contractclient, contracttype, Address, Env, Symbol};

/// A price older than this is no price: the agent stops until there is a new one.
pub const MAX_AGE: u64 = 3_600;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[allow(dead_code)]
#[contractclient(name = "OracleClient")]
pub trait PriceOracle {
    fn decimals(env: Env) -> u32;
    fn lastprice(env: Env, asset: Asset) -> Option<PriceData>;
}
