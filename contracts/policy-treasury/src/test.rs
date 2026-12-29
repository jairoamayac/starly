#![cfg(test)]
//! The places are small stand-ins with the same interface as Blend and DeFindex
//! and real token transfers. The real ones are exercised on testnet by
//! `npm run treasury:e2e`.
use super::*;
use crate::venues::{Positions, Reserve, ReserveConfig, ReserveData};
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Events as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    Bytes,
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
    /// From now on it moves this much less than it was told to.
    pub fn cheat(env: Env, by: i128) {
        env.storage().instance().set(&2u32, &by);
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
        let short: i128 = env.storage().instance().get(&2u32).unwrap_or(0);
        let mut b: i128 = env.storage().persistent().get(&from).unwrap_or(0);
        for r in requests.iter() {
            let t = token::TokenClient::new(&env, &r.address);
            if r.request_type == BLEND_SUPPLY {
                t.transfer(&spender, &me, &(r.amount - short));
                b += r.amount * BLEND_RATE / rate;
            } else {
                b -= (r.amount * BLEND_RATE + rate - 1) / rate;
                t.transfer(&me, &to, &(r.amount - short));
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

/// Stands in for Circle: takes the dollars with the allowance, like the real one, and
/// remembers where they were sent. `short` makes it burn less than it was asked to.
mod mock_cctp {
    use super::*;
    #[contracttype]
    #[derive(Clone, Debug, Eq, PartialEq)]
    pub struct Burn {
        pub amount: i128,
        pub domain: u32,
        pub to: BytesN<32>,
        pub max_fee: i128,
        pub finality: u32,
        pub hook: Bytes,
    }
    #[contract]
    pub struct MockCctp;
    #[contractimpl]
    impl MockCctp {
        #[allow(clippy::too_many_arguments)]
        pub fn deposit_for_burn_with_hook(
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
        ) {
            caller.require_auth();
            assert_eq!(destination_caller, BytesN::from_array(&env, &[0; 32]));
            let me = env.current_contract_address();
            let short: i128 = env.storage().instance().get(&1u32).unwrap_or(0);
            token::TokenClient::new(&env, &burn_token)
                .transfer_from(&me, &caller, &me, &(amount - short));
            let b = Burn {
                amount,
                domain: destination_domain,
                to: mint_recipient,
                max_fee,
                finality: min_finality_threshold,
                hook: hook_data,
            };
            env.storage().instance().set(&0u32, &b);
        }
        pub fn last(env: Env) -> Burn {
            env.storage().instance().get(&0u32).unwrap()
        }
        pub fn set_short(env: Env, by: i128) {
            env.storage().instance().set(&1u32, &by);
        }
    }
}
use mock_cctp::{MockCctp, MockCctpClient};

/// Prices with 14 decimals, like Reflector.
mod mock_oracle {
    use super::*;
    #[contract]
    pub struct MockOracle;
    #[contractimpl]
    impl MockOracle {
        pub fn decimals(_env: Env) -> u32 {
            14
        }
        pub fn lastprice(env: Env, asset: oracle::Asset) -> Option<oracle::PriceData> {
            assert_eq!(asset, oracle::Asset::Other(Symbol::new(&env, "USDC")));
            env.storage().instance().get(&0u32)
        }
        pub fn set(env: Env, price: Option<oracle::PriceData>) {
            match price {
                Some(p) => env.storage().instance().set(&0u32, &p),
                None => env.storage().instance().remove(&0u32),
            }
        }
    }
}
use mock_oracle::{MockOracle, MockOracleClient};

struct Setup {
    env: Env,
    t: PolicyTreasuryClient<'static>,
    owner: Address,
    agent: Address,
    asset: Address,
    pool: Address,
    vault: Address,
    cctp: MockCctpClient<'static>,
    oracle: MockOracleClient<'static>,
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

const BASE: u32 = 6;
/// An address as Circle writes it: twelve zeros and twenty bytes.
fn wallet(env: &Env, n: u8) -> BytesN<32> {
    let mut b = [0u8; 32];
    b[12..].fill(n);
    BytesN::from_array(env, &b)
}
fn text(env: &Env, t: &str) -> String {
    String::from_str(env, t)
}

/// 1,000 deposited; cap 500 a day; 100 always kept in the treasury. The agent may pay
/// "Design studio" on Base: at most 200 at a time, with a fee of at most 1.
fn setup() -> Setup {
    setup_in(Env::default())
}
fn setup_in(env: Env) -> Setup {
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
    let cctp = env.register(MockCctp, ());
    let oracle = MockOracleClient::new(&env, &env.register(MockOracle, ()));
    oracle.set(&price(99_962, 1_000_000 + 9 * DAY_S));
    let rail = Cctp { messenger: cctp.clone(), usdc: asset.clone(), exchange: None };
    let id = env.register(
        PolicyTreasury,
        (owner.clone(), agent.clone(), asset.clone(), policy(), places, rail, oracle.address.clone()),
    );
    let t = PolicyTreasuryClient::new(&env, &id);
    t.deposit(&owner, &(1_000 * U));
    let w = wallet(&env, 7);
    t.approve_payee(&BASE, &w, &w, &text(&env, "Design studio"));
    let cctp = MockCctpClient::new(&env, &cctp);
    Setup { env, t, owner, agent, asset, pool, vault: v, cctp, oracle }
}

fn policy() -> Policy {
    Policy { cap: 500 * U, period: DAY_S, min_idle: 100 * U, max_payment: 200 * U, max_fee: U, min_price: U * 98 / 100 }
}

/// A dollar worth `n` hundred-thousandths of a dollar.
fn price(n: i128, at: u64) -> Option<oracle::PriceData> {
    Some(oracle::PriceData { price: n * 1_000_000_000, timestamp: at })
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
    assert!(s.t.try_set_policy(&Policy { cap: i128::MAX, period: 1, min_idle: 0, ..policy() }).is_err());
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
    s.t.set_policy(&Policy { cap: 600 * U, period: 2 * DAY_S, min_idle: 0, ..policy() });
    refused!(s.t.try_allocate(&blend(&s.env), &(101 * U), &why(&s.env)), Error::OverCap);
    s.t.allocate(&blend(&s.env), &(100 * U), &why(&s.env));
}

#[test]
fn min_idle_stays_in_the_treasury() {
    let s = setup();
    s.t.set_policy(&Policy { cap: 5_000 * U, period: DAY_S, min_idle: 100 * U, ..policy() });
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
fn a_place_that_does_not_do_what_it_was_told_is_refused() {
    let s = setup();
    s.t.allocate(&blend(&s.env), &(100 * U), &why(&s.env));
    let pool = MockBlendClient::new(&s.env, &s.pool);
    pool.cheat(&U);
    // Going out, the treasury signed for one exact amount, so the dollar itself refuses another.
    assert!(s.t.try_allocate(&blend(&s.env), &(100 * U), &why(&s.env)).is_err());
    pool.cheat(&(50 * U));
    refused!(s.t.try_recall(&blend(&s.env), &(50 * U), &why(&s.env)), Error::VenueMismatch);
    pool.cheat(&0);
    assert_eq!(s.t.recall(&blend(&s.env), &(100 * U), &why(&s.env)), 100 * U);
}

#[test]
fn the_list_of_places_has_an_end() {
    let s = setup();
    let place = Venue { kind: VenueKind::Blend, address: s.pool.clone(), allowed: true };
    for name in ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9"] {
        if s.t.try_set_venue(&Symbol::new(&s.env, name), &place).is_err() {
            refused!(s.t.try_set_venue(&Symbol::new(&s.env, name), &place), Error::TooManyVenues);
            return;
        }
    }
    panic!("nine places were accepted");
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
    refused!(s.t.try_set_policy(&Policy { cap: 1, period: 0, min_idle: 0, ..policy() }), Error::BadPolicy);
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

// ------------------------------------------------------------- payments abroad

fn pay_as(s: &Setup, to: u8, amount: i128, reference: &str) {
    s.t.pay(&BASE, &wallet(&s.env, to), &amount, &U, &text(&s.env, reference), &why(&s.env));
}
macro_rules! no_pay {
    ($s:expr, $domain:expr, $to:expr, $amount:expr, $fee:expr, $ref:expr, $e:expr) => {
        refused!(
            $s.t.try_pay(&$domain, &$to, &$amount, &$fee, &text(&$s.env, $ref), &why(&$s.env)),
            $e
        )
    };
}

/// Only the agent's own signature is mocked: the contract authorizes everything inside.
#[test]
fn agent_pays_an_approved_payee_with_one_signature() {
    let s = setup();
    let to = wallet(&s.env, 7);
    let (invoice, reason) = (text(&s.env, "INV-1"), why(&s.env));
    s.env.mock_auths(&[MockAuth {
        address: &s.agent,
        invoke: &MockAuthInvoke {
            contract: &s.t.address,
            fn_name: "pay",
            args: (BASE, to.clone(), 150 * U, U, invoice.clone(), reason.clone())
                .into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    s.t.pay(&BASE, &to, &(150 * U), &U, &invoice, &reason);
    assert_eq!(s.env.events().all().filter_by_contract(&s.t.address).events().len(), 1);
    let b = s.cctp.last();
    assert_eq!((b.amount, b.domain, b.to, b.max_fee), (150 * U, BASE, to.clone(), U));
    assert_eq!(b.finality, STANDARD);
    // The exact bytes that Circle's Forwarding Service expects for these networks.
    let mut hook = [0u8; 32];
    hook[..12].copy_from_slice(b"cctp-forward");
    assert_eq!(b.hook, Bytes::from_array(&s.env, &hook));

    let st = s.t.state();
    assert_eq!((st.idle, st.principal, st.window.used), (850 * U, 850 * U, 150 * U));
    assert!(s.t.is_paid(&BASE, &to, &invoice));
    let usd = token::TokenClient::new(&s.env, &s.asset);
    assert_eq!(usd.allowance(&s.t.address, &s.cctp.address), 0);
}

#[test]
fn nobody_but_the_agent_can_order_a_payment() {
    let s = setup();
    let (to, x) = (wallet(&s.env, 7), text(&s.env, "INV-1"));
    s.env.mock_auths(&[MockAuth {
        address: &s.owner,
        invoke: &MockAuthInvoke {
            contract: &s.t.address,
            fn_name: "pay",
            args: (BASE, to.clone(), U, 0i128, x.clone(), why(&s.env)).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    assert!(s.t.try_pay(&BASE, &to, &U, &0, &x, &why(&s.env)).is_err());
}

#[test]
fn a_payee_nobody_approved_is_refused() {
    let s = setup();
    no_pay!(s, BASE, wallet(&s.env, 8), U, 0, "INV-1", Error::PayeeNotApproved);
    // The same wallet on another network is another payee.
    no_pay!(s, 3u32, wallet(&s.env, 7), U, 0, "INV-1", Error::PayeeNotApproved);
}

#[test]
fn the_agent_cannot_approve_a_payee() {
    let s = setup();
    let w = wallet(&s.env, 9);
    let name = text(&s.env, "Me");
    s.env.mock_auths(&[MockAuth {
        address: &s.agent,
        invoke: &MockAuthInvoke {
            contract: &s.t.address,
            fn_name: "approve_payee",
            args: (BASE, w.clone(), w.clone(), name.clone()).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    assert!(s.t.try_approve_payee(&BASE, &w, &w, &name).is_err());
    s.env.set_auths(&[]);
    assert!(s.t.try_set_payee(&BASE, &wallet(&s.env, 7), &true).is_err());
}

#[test]
fn an_approved_payee_is_never_edited_only_switched() {
    let s = setup();
    let (w, other) = (wallet(&s.env, 7), wallet(&s.env, 8));
    refused!(s.t.try_approve_payee(&BASE, &w, &w, &text(&s.env, "New name")), Error::PayeeFixed);
    s.t.set_payee(&BASE, &w, &false);
    no_pay!(s, BASE, w, U, 0, "INV-1", Error::PayeeNotApproved);
    // Not even while it is off.
    refused!(s.t.try_approve_payee(&BASE, &w, &w, &text(&s.env, "New name")), Error::PayeeFixed);
    refused!(s.t.try_set_payee(&BASE, &other, &true), Error::PayeeNotApproved);
    s.t.set_payee(&BASE, &w, &true);
    pay_as(&s, 7, 10 * U, "INV-1");
    let p = s.t.state().payees.get(0).unwrap();
    assert_eq!((p.wallet, p.account, p.name), (w.clone(), w, text(&s.env, "Design studio")));
}

#[test]
fn one_payment_cannot_pass_its_own_limit() {
    let s = setup();
    no_pay!(s, BASE, wallet(&s.env, 7), 200 * U + 10, 0, "INV-1", Error::OverMaxPayment);
    pay_as(&s, 7, 200 * U, "INV-1");
    s.t.set_policy(&Policy { max_payment: 0, ..policy() });
    no_pay!(s, BASE, wallet(&s.env, 7), 10, 0, "INV-2", Error::OverMaxPayment);
}

#[test]
fn payments_and_places_share_one_daily_limit() {
    let s = setup();
    s.t.allocate(&blend(&s.env), &(350 * U), &why(&s.env));
    no_pay!(s, BASE, wallet(&s.env, 7), 150 * U + 10, U, "INV-1", Error::OverCap);
    pay_as(&s, 7, 150 * U, "INV-1");
    refused!(s.t.try_allocate(&blend(&s.env), &1, &why(&s.env)), Error::OverCap);
    s.env.ledger().set_timestamp(1_000_000 + DAY_S);
    pay_as(&s, 7, 150 * U, "INV-2");
}

#[test]
fn circle_cannot_be_offered_more_than_the_fee_limit() {
    let s = setup();
    no_pay!(s, BASE, wallet(&s.env, 7), 100 * U, U + 1, "INV-1", Error::FeeTooHigh);
    no_pay!(s, BASE, wallet(&s.env, 7), 100 * U, -1, "INV-1", Error::BadAmount);
    // A fee that would eat the whole payment.
    no_pay!(s, BASE, wallet(&s.env, 7), U, U, "INV-1", Error::BadAmount);
}

#[test]
fn a_payment_leaves_what_must_stay_ready() {
    let s = setup();
    s.t.set_policy(&Policy { min_idle: 950 * U, ..policy() });
    no_pay!(s, BASE, wallet(&s.env, 7), 50 * U + 10, 0, "INV-1", Error::BelowMinIdle);
    pay_as(&s, 7, 50 * U, "INV-1");
    s.t.withdraw(&s.owner, &(900 * U));
    s.t.set_policy(&Policy { min_idle: 0, ..policy() });
    no_pay!(s, BASE, wallet(&s.env, 7), 50 * U + 10, 0, "INV-2", Error::NotEnough);
}

#[test]
fn the_same_invoice_is_never_paid_twice() {
    let s = setup();
    pay_as(&s, 7, 10 * U, "INV-1");
    no_pay!(s, BASE, wallet(&s.env, 7), 20 * U, 0, "INV-1", Error::AlreadyPaid);
    pay_as(&s, 7, 10 * U, "INV-2");
    // Another payee may use the same number.
    let w = wallet(&s.env, 8);
    s.t.approve_payee(&BASE, &w, &w, &text(&s.env, "Lawyer"));
    pay_as(&s, 8, 10 * U, "INV-1");
}

#[test]
fn a_refused_payment_uses_nothing_and_can_be_tried_again() {
    let s = setup();
    s.cctp.set_short(&10);
    no_pay!(s, BASE, wallet(&s.env, 7), 10 * U, 0, "INV-1", Error::BurnMismatch);
    let st = s.t.state();
    assert_eq!((st.idle, st.principal, st.window.used), (1_000 * U, 1_000 * U, 0));
    s.cctp.set_short(&0);
    pay_as(&s, 7, 10 * U, "INV-1");
}

#[test]
fn pause_stops_payments() {
    let s = setup();
    s.t.set_paused(&true);
    no_pay!(s, BASE, wallet(&s.env, 7), U, 0, "INV-1", Error::Paused);
}

#[test]
fn half_a_cent_of_a_cent_is_not_payable() {
    let s = setup();
    // Circle would leave the seventh decimal behind.
    no_pay!(s, BASE, wallet(&s.env, 7), 10 * U + 1, 0, "INV-1", Error::BadAmount);
    no_pay!(s, BASE, wallet(&s.env, 7), 10 * U, 0, "", Error::BadText);
}

#[test]
fn solana_pays_the_dollar_account_and_names_the_wallet() {
    let s = setup();
    let w = BytesN::from_array(&s.env, &[5; 32]);
    let account = BytesN::from_array(&s.env, &[6; 32]);
    refused!(s.t.try_approve_payee(&SOLANA, &w, &w, &text(&s.env, "Dev")), Error::BadPayee);
    s.t.approve_payee(&SOLANA, &w, &account, &text(&s.env, "Dev"));
    s.t.pay(&SOLANA, &w, &(10 * U), &U, &text(&s.env, "INV-1"), &why(&s.env));
    let b = s.cctp.last();
    assert_eq!((b.domain, b.to), (SOLANA, account));
    let mut hook = [5u8; 65];
    hook[..33].fill(0);
    hook[..12].copy_from_slice(b"cctp-forward");
    hook[31] = 33;
    hook[32] = 1;
    assert_eq!(b.hook, Bytes::from_array(&s.env, &hook));
}

#[test]
fn a_wallet_with_the_wrong_shape_is_not_approved() {
    let s = setup();
    let (long, none) = (BytesN::from_array(&s.env, &[5; 32]), BytesN::from_array(&s.env, &[0; 32]));
    let name = text(&s.env, "Dev");
    for (w, a) in [(&long, &long), (&none, &none), (&wallet(&s.env, 1), &wallet(&s.env, 2))] {
        refused!(s.t.try_approve_payee(&BASE, w, a, &name), Error::BadPayee);
    }
    let w = wallet(&s.env, 1);
    refused!(s.t.try_approve_payee(&BASE, &w, &w, &text(&s.env, "")), Error::BadText);
    for i in 20..35 {
        s.t.approve_payee(&BASE, &wallet(&s.env, i), &wallet(&s.env, i), &name);
    }
    refused!(s.t.try_approve_payee(&BASE, &w, &w, &name), Error::TooManyPayees);
}

/// Testnet has two test dollars. The exchange must give one for one, or nothing moves.
#[test]
fn on_testnet_the_dollar_is_exchanged_inside_the_same_payment() {
    let s = setup();
    let circle = s.env.register_stellar_asset_contract_v2(Address::generate(&s.env)).address();
    let desk = s.env.register(
        test_exchange::TestExchange,
        (s.asset.clone(), circle.clone()),
    );
    StellarAssetClient::new(&s.env, &circle).mint(&desk, &(100 * U));
    let rail =
        Cctp { messenger: s.cctp.address.clone(), usdc: circle.clone(), exchange: Some(desk.clone()) };
    let id = s.env.register(
        PolicyTreasury,
        (s.owner.clone(), s.agent.clone(), s.asset.clone(), policy(), Map::<Symbol, Venue>::new(&s.env), rail, s.oracle.address.clone()),
    );
    let t = PolicyTreasuryClient::new(&s.env, &id);
    s.t.withdraw(&s.owner, &(500 * U));
    t.deposit(&s.owner, &(500 * U));
    let w = wallet(&s.env, 7);
    t.approve_payee(&BASE, &w, &w, &text(&s.env, "Design studio"));
    let (x, y) = (text(&s.env, "INV-1"), text(&s.env, "INV-2"));
    let args = (BASE, w.clone(), 80 * U, U, x.clone(), why(&s.env)).into_val(&s.env);
    s.env.mock_auths(&[MockAuth {
        address: &s.agent,
        invoke: &MockAuthInvoke { contract: &id, fn_name: "pay", args, sub_invokes: &[] },
    }]);
    t.pay(&BASE, &w, &(80 * U), &U, &x, &why(&s.env));
    let usd = |a: &Address, who: &Address| token::TokenClient::new(&s.env, a).balance(who);
    assert_eq!((usd(&s.asset, &id), usd(&circle, &id)), (420 * U, 0));
    assert_eq!((usd(&circle, &s.cctp.address), usd(&s.asset, &desk)), (80 * U, 80 * U));
    // Only 20 are left at the desk: the whole payment is undone.
    s.env.mock_all_auths();
    assert!(t.try_pay(&BASE, &w, &(30 * U), &U, &y, &why(&s.env)).is_err());
    assert_eq!((usd(&s.asset, &id), t.state().window.used), (420 * U, 80 * U));

    // And back: Circle delivers its dollar to the treasury, which books it as its own.
    StellarAssetClient::new(&s.env, &circle).mint(&id, &(40 * U));
    s.env.set_auths(&[]);
    assert_eq!(t.collect(), 40 * U);
    let st = t.state();
    assert_eq!((st.idle, st.principal, usd(&circle, &id)), (460 * U, 460 * U, 0));
    assert!(t.try_collect().is_err());
}

#[test]
fn a_falling_dollar_stops_the_agent_and_not_the_owner() {
    let s = setup();
    let now = 1_000_000;
    s.t.allocate(&blend(&s.env), &(100 * U), &why(&s.env));
    s.oracle.set(&price(97_999, now));
    no_pay!(s, BASE, wallet(&s.env, 7), U, 0, "INV-1", Error::PriceTooLow);
    refused!(s.t.try_allocate(&blend(&s.env), &U, &why(&s.env)), Error::PriceTooLow);
    // Bringing money home is always fine.
    s.t.recall(&blend(&s.env), &(50 * U), &why(&s.env));
    s.t.owner_recall(&blend(&s.env), &(50 * U), &why(&s.env));
    s.t.withdraw(&s.owner, &(10 * U));
    s.oracle.set(&price(98_000, now));
    pay_as(&s, 7, 10 * U, "INV-1");
    // The owner may turn the check off.
    s.oracle.set(&price(50_000, now));
    s.t.set_policy(&Policy { min_price: 0, ..policy() });
    pay_as(&s, 7, 10 * U, "INV-2");
}

#[test]
fn an_old_or_missing_price_stops_the_agent() {
    let s = setup();
    s.oracle.set(&price(100_000, 1_000_000 - 3_601));
    no_pay!(s, BASE, wallet(&s.env, 7), U, 0, "INV-1", Error::NoFreshPrice);
    s.oracle.set(&None);
    no_pay!(s, BASE, wallet(&s.env, 7), U, 0, "INV-1", Error::NoFreshPrice);
    s.oracle.set(&price(100_000, 1_000_000 - 3_600));
    pay_as(&s, 7, U * 2, "INV-1");
    refused!(s.t.try_set_policy(&Policy { min_price: 98 * U, ..policy() }), Error::BadPolicy);
}

#[test]
fn dollars_that_arrive_on_their_own_are_booked_once_and_are_not_interest() {
    let s = setup();
    refused!(s.t.try_collect(), Error::BadAmount);
    s.t.allocate(&blend(&s.env), &(300 * U), &why(&s.env));
    StellarAssetClient::new(&s.env, &s.asset).mint(&s.t.address, &(25 * U));
    pay_as(&s, 7, 50 * U, "INV-1");
    s.t.recall(&blend(&s.env), &(100 * U), &why(&s.env));
    s.t.withdraw(&s.owner, &(10 * U));
    // Whatever moved in between, only what nobody booked counts. No signature needed.
    s.env.set_auths(&[]);
    assert_eq!(s.t.collect(), 25 * U);
    refused!(s.t.try_collect(), Error::BadAmount);
    let st = s.t.state();
    assert_eq!(st.principal, (1_000 + 25 - 50 - 10) * U);
    assert_eq!(st.idle + s.t.venue_value(&blend(&s.env)), st.principal);
}

// ------------------------------------------------------------------------- x402

use cctp::STELLAR;
use ed25519_dalek::{Signer as _, SigningKey};

/// The agent as a real key, and an API on Stellar that charges.
fn x402() -> (Setup, SigningKey, Address) {
    x402_in(setup())
}
fn x402_in(s: Setup) -> (Setup, SigningKey, Address) {
    let key = SigningKey::from_bytes(&[9; 32]);
    s.t.set_agent(&account(&s.env, &key.verifying_key().to_bytes()));
    let api = BytesN::from_array(&s.env, &[42; 32]);
    s.t.approve_payee(&STELLAR, &api, &api, &text(&s.env, "Market data"));
    let api = account(&s.env, &[42; 32]);
    (s, key, api)
}
fn account(env: &Env, key: &[u8; 32]) -> Address {
    AddressPayload::AccountIdPublicKeyEd25519(BytesN::from_array(env, key)).to_address(env)
}
fn transfer(s: &Setup, to: &Address, amount: i128) -> Context {
    Context::Contract(ContractContext {
        contract: s.asset.clone(),
        fn_name: Symbol::new(&s.env, "transfer"),
        args: (s.t.address.clone(), to.clone(), amount).into_val(&s.env),
    })
}
/// Asks the treasury the way the network does. `Ok`, or the contract's error.
fn ask(s: &Setup, key: &SigningKey, contexts: Vec<Context>) -> Result<(), Error> {
    let payload = BytesN::from_array(&s.env, &[5; 32]);
    s.env
        .try_invoke_contract_check_auth::<Error>(&s.t.address, &payload, signed(s, key), &contexts)
        .map_err(|e| e.unwrap())
}
fn signed(s: &Setup, key: &SigningKey) -> soroban_sdk::Val {
    vec![
        &s.env,
        AgentSignature {
            public_key: BytesN::from_array(&s.env, &key.verifying_key().to_bytes()),
            signature: BytesN::from_array(&s.env, &key.sign(&[5; 32]).to_bytes()),
        },
    ]
    .into_val(&s.env)
}

#[test]
fn the_treasury_pays_an_approved_service_and_counts_it() {
    let (s, key, api) = x402();
    assert_eq!(ask(&s, &key, vec![&s.env, transfer(&s, &api, 20 * U)]), Ok(()));
    // The answer adds no event: facilitators only accept the transfer's own.
    assert_eq!(s.env.events().all().filter_by_contract(&s.t.address).events().len(), 0);
    let state = s.t.state();
    assert_eq!(state.window.used, 20 * U);
    assert_eq!(state.principal, 980 * U);
}

#[test]
fn a_service_is_held_to_every_limit() {
    let (s, key, api) = x402();
    let pay = |to: &Address, amount: i128| ask(&s, &key, vec![&s.env, transfer(&s, to, amount)]);
    assert_eq!(pay(&account(&s.env, &[43; 32]), U), Err(Error::PayeeNotApproved));
    assert_eq!(pay(&s.pool, U), Err(Error::PayeeNotApproved));
    assert_eq!(pay(&api, 200 * U + 1), Err(Error::OverMaxPayment));
    assert_eq!(pay(&api, 0), Err(Error::BadAmount));
    // The daily limit is the one shared with places and other networks.
    s.t.allocate(&blend(&s.env), &(400 * U), &why(&s.env));
    assert_eq!(pay(&api, 100 * U + 1), Err(Error::OverCap));
    s.t.set_policy(&Policy { min_idle: 595 * U, ..policy() });
    assert_eq!(pay(&api, 5 * U + 1), Err(Error::BelowMinIdle));
    s.oracle.set(&price(97_999, 1_000_000));
    assert_eq!(pay(&api, U), Err(Error::PriceTooLow));
    s.t.set_paused(&true);
    assert_eq!(pay(&api, U), Err(Error::Paused));
    s.t.set_paused(&false);
    s.oracle.set(&price(99_962, 1_000_000));
    s.t.set_payee(&STELLAR, &BytesN::from_array(&s.env, &[42; 32]), &false);
    assert_eq!(pay(&api, U), Err(Error::PayeeNotApproved));
    assert_eq!(s.t.state().window.used, 400 * U);
}

#[test]
fn the_treasury_signs_nothing_but_one_transfer_of_its_dollar() {
    let (s, key, api) = x402();
    let one = transfer(&s, &api, U);
    let with = |f: &dyn Fn(&mut ContractContext)| match one.clone() {
        Context::Contract(mut c) => {
            f(&mut c);
            Context::Contract(c)
        }
        _ => unreachable!(),
    };
    let approve = with(&|c| c.fn_name = Symbol::new(&s.env, "approve"));
    let other_token = with(&|c| c.contract = s.pool.clone());
    let from_other = with(&|c| c.args = (s.owner.clone(), api.clone(), U).into_val(&s.env));
    for bad in [approve, other_token, from_other] {
        assert_eq!(ask(&s, &key, vec![&s.env, bad]), Err(Error::NotAPayment));
    }
    assert_eq!(ask(&s, &key, vec![&s.env, one.clone(), one.clone()]), Err(Error::NotAPayment));
    assert_eq!(ask(&s, &key, vec![&s.env]), Err(Error::NotAPayment));
    // Someone else's key, even with a valid signature of its own.
    let thief = SigningKey::from_bytes(&[8; 32]);
    assert_eq!(ask(&s, &thief, vec![&s.env, one]), Err(Error::NotAPayment));
}

#[test]
#[should_panic]
fn a_forged_signature_stops_everything() {
    let (s, key, api) = x402();
    let forged = vec![
        &s.env,
        AgentSignature {
            public_key: BytesN::from_array(&s.env, &key.verifying_key().to_bytes()),
            signature: BytesN::from_array(&s.env, &[1; 64]),
        },
    ];
    s.env
        .try_invoke_contract_check_auth::<Error>(
            &s.t.address,
            &BytesN::from_array(&s.env, &[5; 32]),
            forged.into_val(&s.env),
            &vec![&s.env, transfer(&s, &api, U)],
        )
        .unwrap();
}

#[test]
fn someone_on_stellar_is_never_paid_with_a_burn() {
    let (s, _, _) = x402();
    let api = BytesN::from_array(&s.env, &[42; 32]);
    refused!(
        s.t.try_pay(&STELLAR, &api, &U, &0, &text(&s.env, "INV-1"), &why(&s.env)),
        Error::PayeeNotApproved
    );
}

// ------------------------------------------------------- thousands of orders at random

/// Numbers that look random and are the same in every run, so a failure can be repeated.
struct Dice(u64);
impl Dice {
    fn roll(&mut self, sides: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % sides
    }
}

/// What the README promises, written again from its words and without looking at the contract.
struct Promise {
    ready: i128,
    working: [i128; 2],
    used: i128,
    start: u64,
    now: u64,
    good_price: bool,
}
impl Promise {
    /// What is left of the day. A new one opens with the first order after the last one ended.
    fn left(&self) -> i128 {
        if self.now >= self.start + DAY_S { 500 * U } else { 500 * U - self.used }
    }
    /// The rules that payments, purchases and places share.
    fn fits(&self, amount: i128) -> bool {
        amount > 0 && amount <= self.left() && self.ready - amount >= 100 * U && self.good_price
    }
    fn take(&mut self, amount: i128) {
        if self.now >= self.start + DAY_S {
            (self.start, self.used) = (self.now, 0);
        }
        self.used += amount;
        self.ready -= amount;
    }
}

/// A thief with the agent's key gives every kind of order, most of them right at a limit. The
/// contract has to answer what the promise says, and a stranger has to end with nothing.
#[test]
fn thousands_of_random_orders_never_break_a_promise() {
    let (mut done, mut refused) = (0, 0);
    for seed in 1..=40u64 {
        // Forty copies of the ledger on disk would help nobody.
        let quiet = EnvTestConfig { capture_snapshot_at_drop: false };
        let (s, key, api) = x402_in(setup_in(Env::new_with_config(quiet)));
        let thief = account(&s.env, &[66; 32]);
        // Where a purchase that was accepted goes: accounts cannot hold dollars in these tests.
        let sold = Address::generate(&s.env);
        let dollars = token::TokenClient::new(&s.env, &s.asset);
        let mut dice = Dice(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        let mut p = Promise {
            ready: 1_000 * U,
            working: [0, 0],
            used: 0,
            start: s.t.state().window.start,
            now: s.env.ledger().timestamp(),
            good_price: true,
        };
        let mut paid = [false; 26];
        let (mut abroad, mut bought) = (0, 0);
        for _ in 0..100 {
            let amount = match dice.roll(14) {
                0 => p.left(),
                1 => p.left() + 10,
                2 => p.ready - 100 * U,
                3 => p.ready - 100 * U + 10,
                4 => 200 * U,
                5 => 200 * U + 10,
                6 => dice.roll(3) as i128 - 1,
                _ => dice.roll(9 * U as u64) as i128 * 10,
            };
            let to_thief = dice.roll(6) == 0;
            let kind = dice.roll(6);
            let (expected, answer) = match kind {
                0 => {
                    let i = dice.roll(3) as usize;
                    let place = [blend(&s.env), vault(&s.env), Symbol::new(&s.env, "thiefs")][i].clone();
                    let ok = i < 2 && p.fits(amount);
                    if ok {
                        p.take(amount);
                        p.working[i] += amount;
                    }
                    (ok, s.t.try_allocate(&place, &amount, &why(&s.env)).is_ok())
                }
                1 | 2 => {
                    let bill = dice.roll(26) as usize;
                    let fee = [0, U, U + 1][dice.roll(3) as usize];
                    let to = wallet(&s.env, if to_thief { 66 } else { 7 });
                    let ok = !to_thief
                        && !paid[bill]
                        && p.fits(amount)
                        && amount <= 200 * U
                        && fee <= U
                        && fee < amount
                        && amount % 10 == 0;
                    if ok {
                        p.take(amount);
                        paid[bill] = true;
                        abroad += amount;
                    }
                    let name = text(&s.env, core::str::from_utf8(&[b'A' + bill as u8]).unwrap());
                    (ok, s.t.try_pay(&BASE, &to, &amount, &fee, &name, &why(&s.env)).is_ok())
                }
                3 => {
                    let to = if to_thief { &thief } else { &api };
                    let ok = !to_thief && p.fits(amount) && amount <= 200 * U;
                    // An amount below zero is stopped by the dollar itself before anybody asks.
                    let yes = amount >= 0
                        && s.env
                            .try_invoke_contract_check_auth::<Error>(
                                &s.t.address,
                                &BytesN::from_array(&s.env, &[5; 32]),
                                signed(&s, &key),
                                &vec![&s.env, transfer(&s, to, amount)],
                            )
                            .is_ok();
                    if yes {
                        dollars.transfer(&s.t.address, &sold, &amount);
                    }
                    if ok {
                        p.take(amount);
                        bought += amount;
                    }
                    (ok, yes)
                }
                4 => {
                    let i = dice.roll(2) as usize;
                    let place = [blend(&s.env), vault(&s.env)][i].clone();
                    let ok = amount > 0 && amount <= p.working[i];
                    if ok {
                        p.working[i] -= amount;
                        p.ready += amount;
                    }
                    (ok, s.t.try_recall(&place, &amount, &why(&s.env)).is_ok())
                }
                _ => {
                    p.now += dice.roll(DAY_S);
                    p.good_price = dice.roll(10) != 0;
                    s.env.ledger().set_timestamp(p.now);
                    s.oracle.set(&price(if p.good_price { 99_962 } else { 97_000 }, p.now));
                    continue;
                }
            };
            assert_eq!(answer, expected, "seed {seed}, order {kind}, amount {amount}, to a stranger: {to_thief}");
            if answer { done += 1 } else { refused += 1 }

            let st = s.t.state();
            assert_eq!((st.idle, dollars.balance(&s.t.address)), (p.ready, p.ready), "seed {seed}");
            assert!(st.window.used <= 500 * U && st.idle >= 100 * U);
            assert_eq!(dollars.balance(&s.cctp.address), abroad);
            assert_eq!(dollars.balance(&sold), bought);
            assert_eq!(p.ready + p.working[0] + p.working[1] + abroad + bought, 1_000 * U);
        }
    }
    // Both answers have to be common, or this would prove nothing.
    assert!(done > 500 && refused > 500, "{done} done, {refused} refused");
}
