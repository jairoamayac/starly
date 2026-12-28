#![cfg(test)]
//! The places are small stand-ins with the same interface as Blend and DeFindex
//! and real token transfers. The real ones are exercised on testnet by
//! `npm run treasury:e2e`.
use super::*;
use crate::venues::{Positions, Reserve, ReserveConfig, ReserveData};
use soroban_sdk::{
    testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    Vec,
};

const U: i128 = 10_000_000;
const DAY_S: u64 = 86_400;

#[contract]
struct MockBlend;
#[contractimpl]
impl MockBlend {
    pub fn __constructor(env: Env, asset: Address) {
        env.storage().instance().set(&0u32, &asset);
        env.storage().instance().set(&1u32, &BLEND_RATE);
    }
    pub fn set_rate(env: Env, rate: i128) {
        env.storage().instance().set(&1u32, &rate);
    }
    pub fn submit(
        env: Env,
        from: Address,
        spender: Address,
        to: Address,
        requests: Vec<Request>,
    ) -> Positions {
        spender.require_auth();
        if from != spender {
            from.require_auth();
        }
        let me = env.current_contract_address();
        let rate: i128 = env.storage().instance().get(&1u32).unwrap();
        let mut b: i128 = env.storage().persistent().get(&from).unwrap_or(0);
        for r in requests.iter() {
            let t = token::TokenClient::new(&env, &r.address);
            if r.request_type == BLEND_SUPPLY {
                t.transfer(&spender, &me, &r.amount);
                b += r.amount * BLEND_RATE / rate;
            } else {
                b -= (r.amount * BLEND_RATE + rate - 1) / rate;
                t.transfer(&me, &to, &r.amount);
            }
        }
        env.storage().persistent().set(&from, &b);
        Self::get_positions(env, from)
    }
    pub fn get_positions(env: Env, address: Address) -> Positions {
        let b: i128 = env.storage().persistent().get(&address).unwrap_or(0);
        let mut supply = Map::new(&env);
        if b > 0 {
            supply.set(3, b);
        }
        Positions { collateral: Map::new(&env), liabilities: Map::new(&env), supply }
    }
    pub fn get_reserve(env: Env, asset: Address) -> Reserve {
        Reserve {
            asset,
            config: ReserveConfig {
                c_factor: 0, decimals: 7, enabled: true, index: 3, l_factor: 0, max_util: 0,
                r_base: 0, r_one: 0, r_three: 0, r_two: 0, reactivity: 0, supply_cap: 0, util: 0,
            },
            data: ReserveData {
                b_rate: env.storage().instance().get(&1u32).unwrap(),
                b_supply: 0, backstop_credit: 0, d_rate: 0, d_supply: 0, ir_mod: 0, last_time: 0,
            },
            scalar: U,
        }
    }
}

mod mock_vault {
    use super::*;
    #[contract]
    pub struct MockVault;
    #[contractimpl]
    impl MockVault {
        pub fn __constructor(env: Env, asset: Address) {
            env.storage().instance().set(&0u32, &asset);
            env.storage().instance().set(&1u32, &0i128);
        }
        fn t(env: &Env) -> token::TokenClient<'_> {
            token::TokenClient::new(env, &env.storage().instance().get(&0u32).unwrap())
        }
        pub fn deposit(
            env: Env,
            amounts_desired: Vec<i128>,
            _amounts_min: Vec<i128>,
            from: Address,
            _invest: bool,
        ) -> (Vec<i128>, i128, Option<Vec<i128>>) {
            from.require_auth();
            let me = env.current_contract_address();
            let a = amounts_desired.get(0).unwrap();
            let supply: i128 = env.storage().instance().get(&1u32).unwrap();
            let total = Self::t(&env).balance(&me);
            let shares = if supply == 0 { a } else { a * supply / total };
            Self::t(&env).transfer(&from, &me, &a);
            let b = Self::balance(env.clone(), from.clone());
            env.storage().persistent().set(&from, &(b + shares));
            env.storage().instance().set(&1u32, &(supply + shares));
            (amounts_desired, shares, None)
        }
        pub fn withdraw(env: Env, withdraw_shares: i128, min_amounts_out: Vec<i128>, from: Address) -> Vec<i128> {
            from.require_auth();
            let out = Self::get_asset_amounts_per_shares(env.clone(), withdraw_shares);
            assert!(out.get(0).unwrap() >= min_amounts_out.get(0).unwrap());
            let b = Self::balance(env.clone(), from.clone());
            assert!(b >= withdraw_shares);
            env.storage().persistent().set(&from, &(b - withdraw_shares));
            let supply: i128 = env.storage().instance().get(&1u32).unwrap();
            env.storage().instance().set(&1u32, &(supply - withdraw_shares));
            Self::t(&env).transfer(&env.current_contract_address(), &from, &out.get(0).unwrap());
            out
        }
        pub fn balance(env: Env, id: Address) -> i128 {
            env.storage().persistent().get(&id).unwrap_or(0)
        }
        pub fn get_asset_amounts_per_shares(env: Env, vault_shares: i128) -> Vec<i128> {
            let supply: i128 = env.storage().instance().get(&1u32).unwrap();
            let total = Self::t(&env).balance(&env.current_contract_address());
            vec![&env, vault_shares * total / supply]
        }
    }
}

struct Setup {
    env: Env,
    t: PolicyTreasuryClient<'static>,
    owner: Address,
    agent: Address,
    asset: Address,
    pool: Address,
    vault: Address,
}

fn blend(env: &Env) -> Symbol {
    Symbol::new(env, "blend")
}
fn vault(env: &Env) -> Symbol {
    Symbol::new(env, "defindex")
}
fn why(env: &Env) -> String {
    String::from_str(env, "Best allowed rate")
}

/// 1,000 deposited; cap 500 a day; 100 always kept in the treasury.
fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let owner = Address::generate(&env);
    let agent = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    StellarAssetClient::new(&env, &asset).mint(&owner, &(1_000 * U));
    let pool = env.register(MockBlend, (asset.clone(),));
    let v = env.register(mock_vault::MockVault, (asset.clone(),));
    let mut places = Map::new(&env);
    places.set(blend(&env), Venue { kind: VenueKind::Blend, address: pool.clone(), allowed: true });
    places.set(vault(&env), Venue { kind: VenueKind::Defindex, address: v.clone(), allowed: true });
    let policy = Policy { cap: 500 * U, period: DAY_S, min_idle: 100 * U };
    let id = env.register(
        PolicyTreasury,
        (owner.clone(), agent.clone(), asset.clone(), policy, places),
    );
    let t = PolicyTreasuryClient::new(&env, &id);
    t.deposit(&owner, &(1_000 * U));
    Setup { env, t, owner, agent, asset, pool, vault: v }
}

macro_rules! refused {
    ($call:expr, $err:expr) => {
        assert_eq!($call.err().unwrap().unwrap(), $err.into())
    };
}

#[test]
fn agent_allocates_and_recalls_in_both_kinds_of_place() {
    let s = setup();
    for id in [blend(&s.env), vault(&s.env)] {
        s.t.allocate(&id, &(200 * U), &why(&s.env));
        assert_eq!(s.t.venue_value(&id), 200 * U);
        assert_eq!(s.t.state().idle, 800 * U);
        assert_eq!(s.t.recall(&id, &(200 * U), &why(&s.env)), 200 * U);
        assert_eq!(s.t.venue_value(&id), 0);
        assert_eq!(s.t.state().idle, 1_000 * U);
    }
}

/// Only the agent's own signature is mocked here, so this fails if the contract
/// does not authorize the inner transfer itself, or if it needs anyone else.
#[test]
fn one_agent_signature_is_enough_to_allocate() {
    let s = setup();
    for id in [blend(&s.env), vault(&s.env)] {
        let args = (id.clone(), 50 * U, why(&s.env)).into_val(&s.env);
        s.env.mock_auths(&[MockAuth {
            address: &s.agent,
            invoke: &MockAuthInvoke {
                contract: &s.t.address,
                fn_name: "allocate",
                args,
                sub_invokes: &[],
            },
        }]);
        s.t.allocate(&id, &(50 * U), &why(&s.env));
    }
}

#[test]
fn agent_cannot_use_owner_functions() {
    let s = setup();
    let args = (s.agent.clone(), 10 * U).into_val(&s.env);
    s.env.mock_auths(&[MockAuth {
        address: &s.agent,
        invoke: &MockAuthInvoke {
            contract: &s.t.address,
            fn_name: "withdraw",
            args,
            sub_invokes: &[],
        },
    }]);
    assert!(s.t.try_withdraw(&s.agent, &(10 * U)).is_err());
    s.env.set_auths(&[]);
    assert!(s.t.try_set_paused(&false).is_err());
    assert!(s.t.try_set_agent(&s.agent).is_err());
    assert!(s.t.try_owner_recall(&blend(&s.env), &U, &why(&s.env)).is_err());
    assert!(s.t.try_set_policy(&Policy { cap: i128::MAX, period: 1, min_idle: 0 }).is_err());
    assert!(s.t.try_allocate(&blend(&s.env), &U, &why(&s.env)).is_err());
}

#[test]
fn cap_adds_up_across_places_and_resets_with_the_period() {
    let s = setup();
    s.t.allocate(&blend(&s.env), &(300 * U), &why(&s.env));
    refused!(s.t.try_allocate(&vault(&s.env), &(200 * U + 1), &why(&s.env)), Error::OverCap);
    // Bringing money back does not give the allowance back.
    s.t.recall(&blend(&s.env), &(300 * U), &why(&s.env));
    refused!(s.t.try_allocate(&vault(&s.env), &(200 * U + 1), &why(&s.env)), Error::OverCap);
    s.t.allocate(&vault(&s.env), &(200 * U), &why(&s.env));
    refused!(s.t.try_allocate(&vault(&s.env), &i128::MAX, &why(&s.env)), Error::OverCap);

    s.env.ledger().set_timestamp(1_000_000 + DAY_S);
    assert_eq!(s.t.state().window.used, 0);
    s.t.allocate(&vault(&s.env), &(500 * U), &why(&s.env));
}

#[test]
fn changing_the_policy_does_not_reset_what_was_used() {
    let s = setup();
    s.t.allocate(&blend(&s.env), &(500 * U), &why(&s.env));
    s.t.set_policy(&Policy { cap: 600 * U, period: 2 * DAY_S, min_idle: 0 });
    refused!(s.t.try_allocate(&blend(&s.env), &(101 * U), &why(&s.env)), Error::OverCap);
    s.t.allocate(&blend(&s.env), &(100 * U), &why(&s.env));
}

#[test]
fn min_idle_stays_in_the_treasury() {
    let s = setup();
    s.t.set_policy(&Policy { cap: 5_000 * U, period: DAY_S, min_idle: 100 * U });
    refused!(s.t.try_allocate(&blend(&s.env), &(900 * U + 1), &why(&s.env)), Error::BelowMinIdle);
    s.t.allocate(&blend(&s.env), &(900 * U), &why(&s.env));
}

#[test]
fn unlisted_and_switched_off_places_are_refused_but_money_comes_back() {
    let s = setup();
    refused!(
        s.t.try_allocate(&Symbol::new(&s.env, "blend_v2"), &U, &why(&s.env)),
        Error::VenueNotAllowed
    );
    s.t.allocate(&blend(&s.env), &(100 * U), &why(&s.env));
    let off = Venue { kind: VenueKind::Blend, address: s.pool.clone(), allowed: false };
    s.t.set_venue(&blend(&s.env), &off);
    refused!(s.t.try_allocate(&blend(&s.env), &U, &why(&s.env)), Error::VenueNotAllowed);
    assert_eq!(s.t.recall(&blend(&s.env), &(100 * U), &why(&s.env)), 100 * U);
}

#[test]
fn a_place_name_cannot_be_pointed_elsewhere() {
    let s = setup();
    let other = Venue { kind: VenueKind::Blend, address: s.vault.clone(), allowed: true };
    refused!(s.t.try_set_venue(&blend(&s.env), &other), Error::VenueAddressFixed);
}

#[test]
fn pause_stops_the_agent_and_not_the_owner() {
    let s = setup();
    s.t.allocate(&blend(&s.env), &(300 * U), &why(&s.env));
    s.t.set_paused(&true);
    refused!(s.t.try_allocate(&blend(&s.env), &U, &why(&s.env)), Error::Paused);
    refused!(s.t.try_recall(&blend(&s.env), &U, &why(&s.env)), Error::Paused);
    s.t.owner_recall(&blend(&s.env), &(300 * U), &why(&s.env));
    s.t.withdraw(&s.owner, &(1_000 * U));
    assert_eq!(token::TokenClient::new(&s.env, &s.asset).balance(&s.owner), 1_000 * U);
    assert_eq!(s.t.state().principal, 0);
}

#[test]
fn interest_shows_up_and_can_be_recalled() {
    let s = setup();
    s.t.allocate(&blend(&s.env), &(400 * U), &why(&s.env));
    s.t.allocate(&vault(&s.env), &(100 * U), &why(&s.env));
    MockBlendClient::new(&s.env, &s.pool).set_rate(&(BLEND_RATE * 11 / 10));
    StellarAssetClient::new(&s.env, &s.asset).mint(&s.pool, &(40 * U));
    StellarAssetClient::new(&s.env, &s.asset).mint(&s.vault, &(5 * U));
    assert_eq!(s.t.venue_value(&blend(&s.env)), 440 * U);
    assert_eq!(s.t.venue_value(&vault(&s.env)), 105 * U);
    s.t.recall(&blend(&s.env), &(440 * U), &why(&s.env));
    let partial = s.t.recall(&vault(&s.env), &(50 * U), &why(&s.env));
    assert!(partial >= 50 * U - 1 && partial <= 50 * U + 2);
    let st = s.t.state();
    assert_eq!(st.idle + s.t.venue_value(&vault(&s.env)) - st.principal, 45 * U);
}

#[test]
fn bad_inputs_are_refused() {
    let s = setup();
    refused!(s.t.try_deposit(&s.owner, &0), Error::BadAmount);
    refused!(s.t.try_allocate(&blend(&s.env), &-1, &why(&s.env)), Error::BadAmount);
    refused!(s.t.try_withdraw(&s.owner, &(1_001 * U)), Error::NotEnough);
    refused!(s.t.try_recall(&blend(&s.env), &U, &why(&s.env)), Error::NotEnough);
    refused!(s.t.try_recall(&Symbol::new(&s.env, "nope"), &U, &why(&s.env)), Error::UnknownVenue);
    refused!(s.t.try_set_policy(&Policy { cap: 1, period: 0, min_idle: 0 }), Error::BadPolicy);
    let long = String::from_bytes(&s.env, &[b'a'; 201]);
    refused!(s.t.try_allocate(&blend(&s.env), &U, &long), Error::ReasonTooLong);
}

#[test]
fn every_agent_move_is_an_event_with_its_reason() {
    let s = setup();
    s.t.allocate(&blend(&s.env), &(100 * U), &why(&s.env));
    let ours = s.env.events().all().filter_by_contract(&s.t.address);
    assert_eq!(ours.events().len(), 1);
}
