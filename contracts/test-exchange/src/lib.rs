//! Testnet only. Blend and Circle use two different test dollars. This desk changes one
//! for the other, always one to one. On mainnet both are the same USDC and this contract
//! does not exist. Anyone refills it by sending it either token.
#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, panic_with_error, token, Address, Env};

const DAY: u32 = 17_280;

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadAmount = 201,
    Empty = 202,
    UnknownToken = 203,
}

#[contract]
pub struct TestExchange;

#[contractimpl]
impl TestExchange {
    pub fn __constructor(env: Env, a: Address, b: Address) {
        env.storage().instance().set(&0u32, &(a, b));
    }

    pub fn swap(env: Env, from: Address, token_in: Address, amount: i128) {
        from.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        let (a, b): (Address, Address) = env.storage().instance().get(&0u32).unwrap();
        let token_out = if token_in == a {
            b
        } else if token_in == b {
            a
        } else {
            panic_with_error!(&env, Error::UnknownToken);
        };
        let me = env.current_contract_address();
        let out = token::TokenClient::new(&env, &token_out);
        if out.balance(&me) < amount {
            panic_with_error!(&env, Error::Empty);
        }
        env.storage().instance().extend_ttl(30 * DAY, 90 * DAY);
        token::TokenClient::new(&env, &token_in).transfer(&from, &me, &amount);
        out.transfer(&me, &from, &amount);
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, token::TokenClient};

    #[test]
    fn one_for_one_both_ways_until_it_runs_out() {
        let env = Env::default();
        env.mock_all_auths();
        let sac = || env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
        let (a, b, other) = (sac(), sac(), sac());
        let who = Address::generate(&env);
        let id = env.register(TestExchange, (a.clone(), b.clone()));
        StellarAssetClient::new(&env, &a).mint(&who, &100);
        StellarAssetClient::new(&env, &b).mint(&id, &60);
        let c = TestExchangeClient::new(&env, &id);
        c.swap(&who, &a, &60);
        assert_eq!(TokenClient::new(&env, &b).balance(&who), 60);
        assert_eq!(c.try_swap(&who, &a, &1), Err(Ok(Error::Empty.into())));
        c.swap(&who, &b, &10);
        assert_eq!(TokenClient::new(&env, &a).balance(&who), 50);
        assert_eq!(c.try_swap(&who, &a, &0), Err(Ok(Error::BadAmount.into())));
        assert_eq!(c.try_swap(&who, &other, &1), Err(Ok(Error::UnknownToken.into())));
    }
}
