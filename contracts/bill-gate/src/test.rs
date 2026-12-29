#![cfg(test)]
//! The gate in front of the real treasury contract. Circle and the price are small stand-ins;
//! the real ones are exercised on testnet by `npm run bill:e2e`, where the supplier signs with
//! viem, the library that Ethereum apps use.
extern crate std;
use super::*;
use k256::ecdsa::SigningKey;
use policy_treasury::{
    Cctp, Error as Refusal, Policy, PolicyTreasury, PolicyTreasuryClient, Venue,
};
use soroban_sdk::{
    contracttype,
    testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    IntoVal, Map,
};

const U: i128 = 10_000_000;
const CENT: i128 = 10_000;
const BASE: u32 = 6;
const NOW: u64 = 1_000_000;

#[contract]
struct Circle;
#[contractimpl]
impl Circle {
    #[allow(clippy::too_many_arguments)]
    pub fn deposit_for_burn_with_hook(
        env: Env,
        caller: Address,
        amount: i128,
        _destination_domain: u32,
        _mint_recipient: BytesN<32>,
        burn_token: Address,
        _destination_caller: BytesN<32>,
        _max_fee: i128,
        _min_finality_threshold: u32,
        _hook_data: Bytes,
    ) {
        caller.require_auth();
        let me = env.current_contract_address();
        TokenClient::new(&env, &burn_token).transfer_from(&me, &caller, &me, &amount);
    }
}

#[contracttype]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}
#[contract]
struct Oracle;
#[contractimpl]
impl Oracle {
    pub fn decimals(_env: Env) -> u32 {
        14
    }
    pub fn lastprice(env: Env, _asset: Asset) -> Option<PriceData> {
        Some(PriceData { price: 100_000_000_000_000, timestamp: env.ledger().timestamp() })
    }
}

/// Only writes down what it was told, to check that nothing changes on the way.
#[contract]
struct Notes;
#[contractimpl]
impl Notes {
    pub fn allocate(env: Env, venue: Symbol, amount: i128, reason: String) {
        env.storage().instance().set(&0u32, &(venue, amount, reason));
    }
    pub fn recall(env: Env, venue: Symbol, amount: i128, reason: String) -> i128 {
        env.storage().instance().set(&0u32, &(venue, amount, reason));
        amount - 1
    }
    pub fn last(env: Env) -> (Symbol, i128, String) {
        env.storage().instance().get(&0u32).unwrap()
    }
}

struct Setup {
    env: Env,
    gate: BillGateClient<'static>,
    treasury: PolicyTreasuryClient<'static>,
    agent: Address,
    /// The supplier the owner approved on Base.
    supplier: SigningKey,
}

fn key(n: u8) -> SigningKey {
    SigningKey::from_slice(&[n; 32]).unwrap()
}
fn address(env: &Env, k: &SigningKey) -> BytesN<32> {
    let public = k.verifying_key().to_encoded_point(false);
    let hash = env.crypto().keccak256(&Bytes::from_slice(env, &public.as_bytes()[1..])).to_array();
    let mut a = [0u8; 32];
    a[12..].copy_from_slice(&hash[12..]);
    BytesN::from_array(env, &a)
}
fn text(env: &Env, t: &str) -> String {
    String::from_str(env, t)
}

/// 1,000 dollars; 250 a day; at most 100 at once; the gate is the treasury's agent.
fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(NOW);
    let (owner, agent) = (Address::generate(&env), Address::generate(&env));
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    StellarAssetClient::new(&env, &asset).mint(&owner, &(1_000 * U));
    let cctp = Cctp { messenger: env.register(Circle, ()), usdc: asset.clone(), exchange: None };
    let policy = Policy {
        cap: 250 * U,
        period: 86_400,
        min_idle: 50 * U,
        max_payment: 100 * U,
        max_fee: U / 2,
        min_price: U * 98 / 100,
    };
    let id = env.register(
        PolicyTreasury,
        (&owner, &agent, &asset, policy, Map::<Symbol, Venue>::new(&env), cctp, env.register(Oracle, ())),
    );
    let treasury = PolicyTreasuryClient::new(&env, &id);
    let gate = BillGateClient::new(&env, &env.register(BillGate, (&agent, &id)));
    treasury.set_agent(&gate.address);
    treasury.deposit(&owner, &(1_000 * U));
    let supplier = key(7);
    let w = address(&env, &supplier);
    treasury.approve_payee(&BASE, &w, &w, &text(&env, "Design studio"));
    Setup { env, gate, treasury, agent, supplier }
}

fn bill(s: &Setup, dollars: i128, number: &str) -> Bill {
    Bill { network: BASE, amount: dollars * 100 * CENT, number: text(&s.env, number), due: NOW + 3_600 }
}
fn sign(s: &Setup, who: &SigningKey, b: &Bill) -> (BytesN<64>, u32) {
    let hash = s.env.crypto().keccak256(&s.gate.hash(b)).to_array();
    let (signature, recovery) = who.sign_prehash_recoverable(&hash).unwrap();
    (BytesN::from_array(&s.env, &signature.to_bytes().into()), recovery.to_byte().into())
}
/// The agent, or whoever has its key, hands in `b` with `signature`.
fn hand_in(s: &Setup, b: &Bill, (signature, recovery): &(BytesN<64>, u32)) -> Result<(), u32> {
    match s.gate.try_pay(b, signature, recovery, &0, &text(&s.env, "Bill")) {
        Ok(_) => Ok(()),
        Err(Ok(e)) => Err(e.get_code()),
        Err(Err(e)) => panic!("{e:?}"),
    }
}
const STRANGER: Result<(), u32> = Err(Refusal::PayeeNotApproved as u32);

#[test]
fn a_bill_signed_by_the_supplier_is_paid_once() {
    let s = setup();
    let b = bill(&s, 40, "INV-1");
    let signed = sign(&s, &s.supplier, &b);
    assert_eq!(hand_in(&s, &b, &signed), Ok(()));
    assert_eq!(s.treasury.state().idle, 960 * U);
    assert!(s.treasury.is_paid(&BASE, &address(&s.env, &s.supplier), &b.number));
    assert_eq!(hand_in(&s, &b, &signed), Err(Refusal::AlreadyPaid as u32));
    assert_eq!(s.treasury.state().idle, 960 * U);
}

#[test]
fn a_thief_cannot_invent_a_bill() {
    let s = setup();
    let b = bill(&s, 40, "FAKE-1");
    assert_eq!(hand_in(&s, &b, &sign(&s, &key(66), &b)), STRANGER);
    assert_eq!(s.treasury.state().idle, 1_000 * U);
}

#[test]
fn a_real_bill_cannot_be_edited() {
    let s = setup();
    let b = bill(&s, 40, "INV-1");
    let signed = sign(&s, &s.supplier, &b);
    for edited in [
        Bill { amount: 90 * 100 * CENT, ..b.clone() },
        Bill { number: text(&s.env, "INV-2"), ..b.clone() },
        Bill { network: 3, ..b.clone() },
        Bill { due: b.due + 1, ..b.clone() },
    ] {
        assert_eq!(hand_in(&s, &edited, &signed), STRANGER);
    }
    assert_eq!(s.treasury.state().idle, 1_000 * U);
    assert_eq!(hand_in(&s, &b, &signed), Ok(()));
}

#[test]
fn a_bill_for_another_treasury_is_worth_nothing_here() {
    let (s, other) = (setup(), setup());
    // Same supplier and same bill. Only the treasury's address is different.
    let extra = s.env.register(Notes, ());
    let gate = BillGateClient::new(&s.env, &s.env.register(BillGate, (&s.agent, &extra)));
    let b = bill(&s, 40, "INV-1");
    let hash = s.env.crypto().keccak256(&gate.hash(&b)).to_array();
    let (signature, recovery) = other.supplier.sign_prehash_recoverable(&hash).unwrap();
    let signed = (BytesN::from_array(&s.env, &signature.to_bytes().into()), recovery.to_byte().into());
    assert_eq!(hand_in(&s, &b, &signed), STRANGER);
}

#[test]
fn a_bill_has_a_last_day() {
    let s = setup();
    let b = bill(&s, 40, "INV-1");
    let signed = sign(&s, &s.supplier, &b);
    s.env.ledger().set_timestamp(b.due + 1);
    assert_eq!(hand_in(&s, &b, &signed), Err(Error::BillExpired as u32));
    s.env.ledger().set_timestamp(b.due);
    assert_eq!(hand_in(&s, &b, &signed), Ok(()));
}

#[test]
fn an_empty_or_broken_bill_is_refused() {
    let s = setup();
    for amount in [0, -1, i128::MAX] {
        let b = Bill { amount, ..bill(&s, 1, "INV-1") };
        assert_eq!(hand_in(&s, &b, &sign(&s, &s.supplier, &b)), Err(Error::BadBill as u32));
    }
    let b = bill(&s, 40, "INV-1");
    let (signature, _) = sign(&s, &s.supplier, &b);
    assert_eq!(hand_in(&s, &b, &(signature, 2)), Err(Error::BadBill as u32));
    // Not a signature at all: the network stops it by itself.
    assert!(s.gate.try_pay(&b, &BytesN::from_array(&s.env, &[0; 64]), &0, &0, &b.number).is_err());
    assert_eq!(s.treasury.state().idle, 1_000 * U);
}

/// If the supplier helps the thief, the treasury's limits are what is left.
#[test]
fn the_treasury_keeps_its_own_limits() {
    let s = setup();
    let pay = |dollars, number: &str| {
        let b = bill(&s, dollars, number);
        hand_in(&s, &b, &sign(&s, &s.supplier, &b))
    };
    assert_eq!(pay(101, "A"), Err(Refusal::OverMaxPayment as u32));
    assert_eq!((pay(100, "A"), pay(100, "B")), (Ok(()), Ok(())));
    assert_eq!(pay(51, "C"), Err(Refusal::OverCap as u32));
    s.treasury.set_payee(&BASE, &address(&s.env, &s.supplier), &false);
    assert_eq!(pay(10, "D"), STRANGER);
    s.treasury.set_payee(&BASE, &address(&s.env, &s.supplier), &true);
    s.treasury.set_paused(&true);
    assert_eq!(pay(10, "D"), Err(Refusal::Paused as u32));
    assert_eq!(s.treasury.state().idle, 800 * U);
}

/// The key that worked before the gate moves nothing on its own.
#[test]
fn the_agents_key_no_longer_reaches_the_treasury() {
    let s = setup();
    let (w, number) = (address(&s.env, &s.supplier), text(&s.env, "FAKE-1"));
    let auth = MockAuth {
        address: &s.agent,
        invoke: &MockAuthInvoke {
            contract: &s.treasury.address,
            fn_name: "pay",
            args: (BASE, w.clone(), 40 * U, 0i128, number.clone(), number.clone()).into_val(&s.env),
            sub_invokes: &[],
        },
    };
    let direct = s.treasury.mock_auths(&[auth]).try_pay(&BASE, &w, &(40 * U), &0, &number, &number);
    assert!(direct.is_err());
    assert_eq!(s.treasury.state().idle, 1_000 * U);
}

#[test]
fn nobody_but_the_agent_hands_in_a_bill() {
    let s = setup();
    let b = bill(&s, 40, "INV-1");
    let (signature, recovery) = sign(&s, &s.supplier, &b);
    let why = text(&s.env, "Bill");
    assert!(s.gate.mock_auths(&[]).try_pay(&b, &signature, &recovery, &0, &why).is_err());
    let place = Symbol::new(&s.env, "blend");
    assert!(s.gate.mock_auths(&[]).try_allocate(&place, &U, &why).is_err());
    assert!(s.gate.mock_auths(&[]).try_recall(&place, &U, &why).is_err());
    // With the agent's signature, and no other, the same bill goes through.
    let auth = MockAuth {
        address: &s.agent,
        invoke: &MockAuthInvoke {
            contract: &s.gate.address,
            fn_name: "pay",
            args: (b.clone(), signature.clone(), recovery, 0i128, why.clone()).into_val(&s.env),
            sub_invokes: &[],
        },
    };
    s.gate.mock_auths(&[auth]).pay(&b, &signature, &recovery, &0, &why);
    assert_eq!(s.treasury.state().idle, 960 * U);
}

#[test]
fn moves_among_places_go_through_as_they_are() {
    let env = Env::default();
    env.mock_all_auths();
    let notes = NotesClient::new(&env, &env.register(Notes, ()));
    let gate = BillGateClient::new(
        &env,
        &env.register(BillGate, (Address::generate(&env), &notes.address)),
    );
    let (place, why) = (Symbol::new(&env, "blend"), text(&env, "Best allowed rate"));
    gate.allocate(&place, &(5 * U), &why);
    assert_eq!(notes.last(), (place.clone(), 5 * U, why.clone()));
    assert_eq!(gate.recall(&place, &(3 * U), &why), 3 * U - 1);
    assert_eq!(notes.last(), (place, 3 * U, why));
}
