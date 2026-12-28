//! Testnet only. Blend and Circle use two different test dollars. This gives one of
//! Circle's for each one of Blend's, and passes Blend's on to the demo dispenser. On
//! mainnet both are the same USDC and this contract does not exist.
#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, panic_with_error, token, Address, Env};

const DAY: u32 = 17_280;

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadAmount = 201,
    Empty = 202,
}

#[contract]
pub struct TestExchange;

#[contractimpl]
impl TestExchange {
    pub fn __constructor(env: Env, takes: Address, gives: Address, dispenser: Address) {
        env.storage().instance().set(&0u32, &(takes, gives, dispenser));
    }

    pub fn swap(env: Env, from: Address, amount: i128) {
        from.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        let (takes, gives, dispenser): (Address, Address, Address) =
            env.storage().instance().get(&0u32).unwrap();
        let me = env.current_contract_address();
        let out = token::TokenClient::new(&env, &gives);
        if out.balance(&me) < amount {
            panic_with_error!(&env, Error::Empty);
        }
        env.storage().instance().extend_ttl(30 * DAY, 90 * DAY);
        let paid = token::TokenClient::new(&env, &takes);
        paid.transfer(&from, &me, &amount);
        paid.transfer(&me, &dispenser, &amount);
        out.transfer(&me, &from, &amount);
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, token::TokenClient};

    #[test]
    fn one_for_one_until_it_runs_out() {
        let env = Env::default();
        env.mock_all_auths();
        let sac = || env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
        let (takes, gives) = (sac(), sac());
        let (who, dispenser) = (Address::generate(&env), Address::generate(&env));
        let id = env.register(TestExchange, (takes.clone(), gives.clone(), dispenser.clone()));
        StellarAssetClient::new(&env, &takes).mint(&who, &100);
        StellarAssetClient::new(&env, &gives).mint(&id, &60);
        let c = TestExchangeClient::new(&env, &id);
        c.swap(&who, &60);
        assert_eq!(TokenClient::new(&env, &gives).balance(&who), 60);
        assert_eq!(TokenClient::new(&env, &takes).balance(&dispenser), 60);
        assert_eq!(c.try_swap(&who, &1), Err(Ok(Error::Empty.into())));
        assert_eq!(c.try_swap(&who, &0), Err(Ok(Error::BadAmount.into())));
    }
}
