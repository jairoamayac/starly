#![cfg(test)]
//! The desk with the real treasury and the real gate in front of it. The dollar and the price
//! are small stand-ins. The network's own check of the supplier's account is exercised on
//! testnet by `npm run desk:e2e`.
extern crate std;
use super::*;
use bill_gate::{BillGate, BillGateClient};
use policy_treasury::{
    Cctp, Error as Refusal, Policy, PolicyTreasury, PolicyTreasuryClient, Venue, VenueKind,
};
use soroban_sdk::{
    symbol_short,
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, Ledger as _},
    IntoVal,
};

const U: i128 = 10_000_000;
const NOW: u64 = 1_000_000;
const DUE: u64 = NOW + 3_600;

/// A dollar that needs no trustline, because these accounts only exist here.
#[contract]
struct Dollar;
#[contractimpl]
impl Dollar {
    pub fn mint(env: Env, to: Address, amount: i128) {
        let s = env.storage().persistent();
        s.set(&to, &(s.get(&to).unwrap_or(0) + amount));
    }
    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&id).unwrap_or(0)
    }
    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        let left = Self::balance(env.clone(), from.clone()) - amount;
        assert!(amount >= 0 && left >= 0);
        env.storage().persistent().set(&from, &left);
        Self::mint(env, to, amount);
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

struct Setup {
    env: Env,
    desk: BillDeskClient<'static>,
    gate: BillGateClient<'static>,
    treasury: PolicyTreasuryClient<'static>,
    dollar: DollarClient<'static>,
    supplier: Address,
}

fn account(env: &Env, n: u8) -> (BytesN<32>, Address) {
    // Any ed25519 public key will do. These come from the seeds [n; 32].
    let key = ed25519_dalek::SigningKey::from_bytes(&[n; 32]).verifying_key().to_bytes();
    let key = BytesN::from_array(env, &key);
    (key.clone(), AddressPayload::AccountIdPublicKeyEd25519(key).to_address(env))
}
fn text(env: &Env, t: &str) -> String {
    String::from_str(env, t)
}
fn bills() -> Symbol {
    symbol_short!("bills")
}

/// 1,000 dollars; 250 a day; at most 100 at once. The gate is the agent, and the desk a place.
fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(NOW);
    let (owner, agent) = (Address::generate(&env), Address::generate(&env));
    let dollar = DollarClient::new(&env, &env.register(Dollar, ()));
    dollar.mint(&owner, &(1_000 * U));
    let policy = Policy {
        cap: 250 * U,
        period: 86_400,
        min_idle: 50 * U,
        max_payment: 100 * U,
        max_fee: U / 2,
        min_price: U * 98 / 100,
    };
    let cctp = Cctp { messenger: agent.clone(), usdc: dollar.address.clone(), exchange: None };
    let id = env.register(
        PolicyTreasury,
        (
            &owner,
            &agent,
            &dollar.address,
            policy,
            Map::<Symbol, Venue>::new(&env),
            cctp,
            env.register(Oracle, ()),
        ),
    );
    let treasury = PolicyTreasuryClient::new(&env, &id);
    let gate = BillGateClient::new(&env, &env.register(BillGate, (&agent, &id)));
    let desk = BillDeskClient::new(&env, &env.register(BillDesk, (&id,)));
    treasury.set_venue(
        &bills(),
        &Venue { kind: VenueKind::Defindex, address: desk.address.clone(), allowed: true },
    );
    treasury.set_agent(&gate.address);
    treasury.deposit(&owner, &(1_000 * U));
    let (key, supplier) = account(&env, 7);
    treasury.approve_payee(&STELLAR, &key, &key, &text(&env, "Design studio"));
    Setup { env, desk, gate, treasury, dollar, supplier }
}

/// The agent puts money on the desk, through the gate.
fn put(s: &Setup, dollars: i128) -> Result<(), u32> {
    code(s.gate.try_allocate(&bills(), &(dollars * U), &text(&s.env, "INV-1")).map(|_| ()))
}
fn pay(s: &Setup, who: &Address, dollars: i128, number: &str, due: u64) -> Result<(), u32> {
    code(s.desk.try_pay(who, &(dollars * U), &text(&s.env, number), &due).map(|_| ()))
}
fn code<T>(r: Result<T, Result<soroban_sdk::Error, soroban_sdk::InvokeError>>) -> Result<T, u32> {
    match r {
        Ok(v) => Ok(v),
        Err(Ok(e)) => Err(e.get_code()),
        Err(Err(e)) => panic!("{e:?}"),
    }
}

#[test]
fn a_bill_the_supplier_signed_is_paid_once() {
    let s = setup();
    assert_eq!(put(&s, 40), Ok(()));
    // Until the supplier's bill comes in, the money is still the treasury's.
    assert_eq!(s.treasury.venue_value(&bills()), 40 * U);
    assert_eq!(pay(&s, &s.supplier, 40, "INV-1", DUE), Ok(()));
    assert_eq!(s.dollar.balance(&s.supplier), 40 * U);
    assert_eq!(s.treasury.venue_value(&bills()), 0);
    assert_eq!(s.treasury.state().idle, 960 * U);
    assert_eq!(s.desk.paid(), 40 * U);
    assert!(s.desk.is_paid(&s.supplier, &text(&s.env, "INV-1")));

    assert_eq!(put(&s, 40), Ok(()));
    assert_eq!(
        pay(&s, &s.supplier, 40, "INV-1", DUE),
        Err(Error::BillAlreadyPaid as u32)
    );
    assert_eq!(s.dollar.balance(&s.supplier), 40 * U);
}

#[test]
fn the_supplier_authorizes_that_exact_payment_and_nothing_else() {
    let s = setup();
    assert_eq!(put(&s, 100), Ok(()));
    assert_eq!(pay(&s, &s.supplier, 40, "INV-1", DUE), Ok(()));
    // Who, how much, which bill and until when, at this desk. Change one and it is another signature.
    let asked = AuthorizedInvocation {
        function: AuthorizedFunction::Contract((
            s.desk.address.clone(),
            Symbol::new(&s.env, "pay"),
            (&s.supplier, 40 * U, text(&s.env, "INV-1"), DUE).into_val(&s.env),
        )),
        sub_invocations: std::vec![],
    };
    assert_eq!(s.env.auths(), std::vec![(s.supplier.clone(), asked)]);
}

#[test]
fn without_the_suppliers_signature_nothing_leaves() {
    let s = setup();
    assert_eq!(put(&s, 100), Ok(()));
    s.env.set_auths(&[]);
    assert!(s.desk.try_pay(&s.supplier, &(40 * U), &text(&s.env, "INV-1"), &DUE).is_err());
    assert_eq!(s.dollar.balance(&s.supplier), 0);
    assert_eq!(s.treasury.venue_value(&bills()), 100 * U);
}

#[test]
fn a_thief_who_signs_their_own_bill_was_never_approved() {
    let s = setup();
    assert_eq!(put(&s, 100), Ok(()));
    let (_, thief) = account(&s.env, 66);
    assert_eq!(pay(&s, &thief, 40, "FAKE-1", DUE), Err(Error::SupplierNotApproved as u32));
    // A contract is never approved either: the treasury only knows accounts.
    let contract = Address::generate(&s.env);
    assert_eq!(pay(&s, &contract, 40, "FAKE-1", DUE), Err(Error::SupplierNotApproved as u32));
    assert_eq!(s.treasury.venue_value(&bills()), 100 * U);
}

#[test]
fn someone_approved_on_another_network_is_not_approved_here() {
    let s = setup();
    assert_eq!(put(&s, 100), Ok(()));
    let (key, same) = account(&s.env, 9);
    // Solana (5) has the same kind of key, and the dollars go to another account of theirs.
    let (dollars, _) = account(&s.env, 10);
    s.treasury.approve_payee(&5, &key, &dollars, &text(&s.env, "On Solana"));
    assert_eq!(pay(&s, &same, 40, "INV-1", DUE), Err(Error::SupplierNotApproved as u32));
}

#[test]
fn the_owners_rules_hold_at_the_desk() {
    let s = setup();
    assert_eq!(put(&s, 150), Ok(()));
    assert_eq!(
        pay(&s, &s.supplier, 101, "INV-1", DUE),
        Err(Error::BillOverMaxPayment as u32)
    );
    assert_eq!(pay(&s, &s.supplier, 40, "INV-1", NOW - 1), Err(Error::BillExpired as u32));
    assert_eq!(pay(&s, &s.supplier, 0, "INV-1", DUE), Err(Error::BadBill as u32));
    assert_eq!(pay(&s, &s.supplier, 40, "", DUE), Err(Error::BadBill as u32));

    s.treasury.set_paused(&true);
    assert_eq!(pay(&s, &s.supplier, 40, "INV-1", DUE), Err(Error::TreasuryPaused as u32));
    s.treasury.set_paused(&false);

    let (key, _) = account(&s.env, 7);
    s.treasury.set_payee(&STELLAR, &key, &false);
    assert_eq!(pay(&s, &s.supplier, 40, "INV-1", DUE), Err(Error::SupplierNotApproved as u32));
    s.treasury.set_payee(&STELLAR, &key, &true);
    assert_eq!(pay(&s, &s.supplier, 40, "INV-1", DUE), Ok(()));
}

#[test]
fn what_goes_to_the_desk_uses_the_same_daily_limit() {
    let s = setup();
    assert_eq!(put(&s, 200), Ok(()));
    assert_eq!(put(&s, 51), Err(Refusal::OverCap as u32));
    assert_eq!(put(&s, 50), Ok(()));
    s.env.ledger().set_timestamp(NOW + 86_400);
    assert_eq!(put(&s, 1), Ok(()));
}

#[test]
fn what_was_not_used_goes_back_to_the_treasury() {
    let s = setup();
    assert_eq!(put(&s, 100), Ok(()));
    assert_eq!(pay(&s, &s.supplier, 40, "INV-1", DUE), Ok(()));
    // The agent brings some back, and the owner the rest, even with everything stopped.
    s.gate.recall(&bills(), &(20 * U), &text(&s.env, "Not needed"));
    s.treasury.set_paused(&true);
    s.treasury.owner_recall(&bills(), &(40 * U), &text(&s.env, "Not needed"));
    assert_eq!(s.treasury.state().idle, 960 * U);
    assert_eq!(s.dollar.balance(&s.desk.address), 0);
}

#[test]
fn only_the_treasury_puts_in_and_takes_out() {
    let s = setup();
    assert_eq!(put(&s, 100), Ok(()));
    let who = Address::generate(&s.env);
    let some = vec![&s.env, 10 * U];
    let no = Err(Error::OnlyTheTreasury as u32);
    assert_eq!(code(s.desk.try_withdraw(&(10 * U), &some, &who).map(|_| ())), no);
    assert_eq!(code(s.desk.try_deposit(&some, &some, &who, &false).map(|_| ())), no);
    assert_eq!(s.desk.balance(&who), 0);
    // And with the treasury's name but not its consent, nothing moves.
    s.env.set_auths(&[]);
    assert!(s.desk.try_withdraw(&(10 * U), &some, &s.treasury.address).is_err());
}

#[test]
fn what_somebody_else_sends_here_belongs_to_the_treasury() {
    let s = setup();
    s.dollar.mint(&s.desk.address, &(5 * U));
    assert_eq!(s.treasury.venue_value(&bills()), 5 * U);
    s.treasury.owner_recall(&bills(), &(5 * U), &text(&s.env, "A gift"));
    assert_eq!(s.treasury.state().idle, 1_005 * U);
}
