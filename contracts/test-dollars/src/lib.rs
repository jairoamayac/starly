//! Testnet only. Gives each account a fixed amount of test dollars, once, so every
//! demo treasury starts the same. Anyone refills it by sending it the token.
#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, panic_with_error, token, Address, Env};

const DAY: u32 = 17_280;

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    AlreadyClaimed = 101,
    Empty = 102,
}

#[contract]
pub struct TestDollars;

#[contractimpl]
impl TestDollars {
    pub fn __constructor(env: Env, asset: Address, amount: i128) {
        env.storage().instance().set(&0u32, &(asset, amount));
    }

    pub fn claim(env: Env, to: Address) -> i128 {
        to.require_auth();
        let (asset, amount): (Address, i128) = env.storage().instance().get(&0u32).unwrap();
        let t = token::TokenClient::new(&env, &asset);
        if env.storage().temporary().has(&to) {
            panic_with_error!(&env, Error::AlreadyClaimed);
        }
        if t.balance(&env.current_contract_address()) < amount {
            panic_with_error!(&env, Error::Empty);
        }
        env.storage().temporary().set(&to, &true);
        env.storage().temporary().extend_ttl(&to, DAY, 7 * DAY);
        env.storage().instance().extend_ttl(30 * DAY, 90 * DAY);
        t.transfer(&env.current_contract_address(), &to, &amount);
        amount
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, token::StellarAssetClient};

    #[test]
    fn one_claim_per_account_until_it_runs_out() {
        let env = Env::default();
        env.mock_all_auths();
        let asset = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
        let id = env.register(TestDollars, (asset.clone(), 500i128));
        StellarAssetClient::new(&env, &asset).mint(&id, &900);
        let c = TestDollarsClient::new(&env, &id);
        let (a, b) = (Address::generate(&env), Address::generate(&env));
        assert_eq!(c.claim(&a), 500);
        assert_eq!(token::TokenClient::new(&env, &asset).balance(&a), 500);
        assert_eq!(c.try_claim(&a), Err(Ok(Error::AlreadyClaimed.into())));
        assert_eq!(c.try_claim(&b), Err(Ok(Error::Empty.into())));
    }
}
