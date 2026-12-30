//! Starly's policy treasury.
//!
//! A team deposits dollars, writes the rules, and names an agent. The agent can
//! put idle money to work, bring it back and pay on other networks, and nothing else:
//!
//! * it only reaches **places the owner allowed** (Blend pools, DeFindex vaults);
//! * it only pays **payees the owner approved**. A payee is a network and a wallet,
//!   approved once and never edited, and the burn on Circle's CCTP is made here, so
//!   the agent never holds the money;
//! * each payment is at most **`max_payment`**, with a delivery fee of at most
//!   **`max_fee`**, and the same reference is never paid twice to the same payee;
//! * it can also pay an approved Stellar account directly, which is how it buys from
//!   paid services with **x402**. There the treasury is the payer and any x402 client
//!   works, but the token asks this contract first, and the same limits decide;
//! * places and payments together take out at most **`cap` per `period`**, and always
//!   leave `min_idle` in the treasury;
//! * if a dollar is worth less than **`min_price`**, or its price is old, the agent
//!   stops moving money out by itself;
//! * the owner can **pause** it in one call, and can always bring money back and
//!   withdraw, paused or not.
//!
//! The rules live here and not in the agent, so a buggy, tricked or stolen agent
//! key is held to the same limits. The contract emits an event for every move, with the
//! agent's reason, except when it signs a transfer on Stellar: there the token's own
//! event is the record (see `__check_auth`). The contract cannot be upgraded.
#![no_std]

mod cctp;
mod oracle;
mod venues;

use soroban_sdk::{
    address_payload::AddressPayload,
    auth::{
        Context, ContractContext, CustomAccountInterface, InvokerContractAuthEntry,
        SubContractInvocation,
    },
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    panic_with_error, token, vec, Address, BytesN, Env, IntoVal, Map, String, Symbol, TryFromVal,
    Vec,
};
use oracle::{OracleClient, MAX_AGE};
use cctp::{ExchangeClient, MessengerClient, SOLANA, STANDARD, STELLAR};
use venues::{
    BlendClient, Request, VaultClient, BLEND_RATE, BLEND_SUPPLY, BLEND_WITHDRAW,
};

const DAY: u32 = 17_280;
const MAX_VENUES: u32 = 8;
const MAX_REASON: u32 = 200;
const MAX_PAYEES: u32 = 16;
const MAX_LABEL: u32 = 64;
const DOLLAR: i128 = 10_000_000;

#[contracttype]
enum Key {
    Owner,
    Agent,
    Asset,
    Policy,
    Window,
    Paused,
    Venues,
    Cctp,
    /// The SEP-40 oracle that prices the dollar.
    Oracle,
    Payees,
    /// A payment already made: network, wallet and reference.
    Paid(u32, BytesN<32>, String),
    /// The ready money that came in through a function of this contract.
    Booked,
    /// Deposits minus owner withdrawals and payments. Total value above it is what was earned.
    Principal,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Policy {
    /// Most the agent may send to places within one period.
    pub cap: i128,
    /// Length of the period in seconds.
    pub period: u64,
    /// Amount the agent must always leave in the treasury.
    pub min_idle: i128,
    /// Most the agent may send in one payment. Zero means it cannot pay.
    pub max_payment: i128,
    /// Most Circle may keep from one payment for delivering it.
    pub max_fee: i128,
    /// The agent sends nothing out while a dollar is worth less than this, in dollars
    /// with seven decimals. Zero turns the check off.
    pub min_price: i128,
}

/// How payments leave Stellar. Fixed when the treasury is created.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cctp {
    /// Circle's `TokenMessengerMinter`.
    pub messenger: Address,
    /// The dollar Circle burns.
    pub usdc: Address,
    /// Testnet only, where the treasury's dollar is not Circle's.
    pub exchange: Option<Address>,
}

/// Someone the agent may pay. Only `allowed` can ever change.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payee {
    /// Circle's number for the network. 27 is Stellar itself, paid without Circle.
    pub domain: u32,
    pub wallet: BytesN<32>,
    /// Where the dollars land: the wallet itself, or on Solana its USDC account.
    pub account: BytesN<32>,
    pub name: String,
    pub allowed: bool,
}

/// What the agent has sent out in the current period.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Window {
    pub start: u64,
    pub used: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum VenueKind {
    Blend,
    Defindex,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Venue {
    pub kind: VenueKind,
    pub address: Address,
    /// Money can only go in while this is true. It can always come out.
    pub allowed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct State {
    pub owner: Address,
    pub agent: Address,
    pub asset: Address,
    pub policy: Policy,
    pub window: Window,
    pub paused: bool,
    pub venues: Map<Symbol, Venue>,
    pub payees: Vec<Payee>,
    pub cctp: Cctp,
    pub oracle: Address,
    pub idle: i128,
    pub principal: i128,
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadAmount = 1,
    BadPolicy = 2,
    Paused = 3,
    VenueNotAllowed = 4,
    OverCap = 5,
    BelowMinIdle = 6,
    UnknownVenue = 7,
    VenueAddressFixed = 8,
    TooManyVenues = 9,
    NotEnough = 10,
    ReasonTooLong = 11,
    VenueMismatch = 12,
    // From 20 on, to stay clear of the numbers the token contract uses.
    PayeeNotApproved = 20,
    OverMaxPayment = 21,
    FeeTooHigh = 22,
    AlreadyPaid = 23,
    PayeeFixed = 24,
    BadPayee = 25,
    TooManyPayees = 26,
    BurnMismatch = 27,
    BadText = 28,
    PriceTooLow = 29,
    NoFreshPrice = 30,
    NotAPayment = 31,
}

/// A signature as Stellar accounts write it, so any standard x402 client can pay from here.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentSignature {
    pub public_key: BytesN<32>,
    pub signature: BytesN<64>,
}

#[contractevent]
pub struct Deposited {
    #[topic]
    pub from: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

/// The agent sent money to a place, and why.
#[contractevent]
pub struct Allocated {
    #[topic]
    pub venue: Symbol,
    pub amount: i128,
    pub used: i128,
    pub cap: i128,
    pub reason: String,
}

/// Money came back from a place. `by` is the agent or the owner.
#[contractevent]
pub struct Recalled {
    #[topic]
    pub venue: Symbol,
    pub by: Address,
    pub amount: i128,
    pub reason: String,
}

/// Dollars that arrived on their own are now part of the books.
#[contractevent]
pub struct Collected {
    pub amount: i128,
}

/// The agent paid someone on another network. Circle delivers `amount` minus its fee.
#[contractevent]
pub struct Paid {
    #[topic]
    pub domain: u32,
    #[topic]
    pub wallet: BytesN<32>,
    pub amount: i128,
    pub max_fee: i128,
    pub used: i128,
    pub cap: i128,
    pub reference: String,
    pub reason: String,
}

#[contractevent]
pub struct PayeeSet {
    #[topic]
    pub domain: u32,
    #[topic]
    pub wallet: BytesN<32>,
    pub name: String,
    pub allowed: bool,
}

#[contractevent]
pub struct PolicySet {
    pub cap: i128,
    pub period: u64,
    pub min_idle: i128,
    pub max_payment: i128,
    pub max_fee: i128,
    pub min_price: i128,
}

#[contractevent]
pub struct VenueSet {
    #[topic]
    pub venue: Symbol,
    pub address: Address,
    pub allowed: bool,
}

#[contractevent]
pub struct PausedSet {
    pub paused: bool,
}

#[contractevent]
pub struct AgentSet {
    pub agent: Address,
}

#[contract]
pub struct PolicyTreasury;

#[contractimpl]
impl PolicyTreasury {
    pub fn __constructor(
        env: Env,
        owner: Address,
        agent: Address,
        asset: Address,
        policy: Policy,
        venues: Map<Symbol, Venue>,
        cctp: Cctp,
        oracle: Address,
    ) {
        check_policy(&env, &policy);
        if venues.len() > MAX_VENUES {
            panic_with_error!(&env, Error::TooManyVenues);
        }
        // Without an exchange, the treasury must hold the dollar that Circle burns.
        if cctp.exchange.is_none() && cctp.usdc != asset {
            panic_with_error!(&env, Error::BadPolicy);
        }
        let s = env.storage().instance();
        s.set(&Key::Owner, &owner);
        s.set(&Key::Agent, &agent);
        s.set(&Key::Asset, &asset);
        s.set(&Key::Policy, &policy);
        s.set(&Key::Window, &Window { start: env.ledger().timestamp(), used: 0 });
        s.set(&Key::Paused, &false);
        s.set(&Key::Venues, &venues);
        s.set(&Key::Cctp, &cctp);
        s.set(&Key::Oracle, &oracle);
        s.set(&Key::Payees, &Vec::<Payee>::new(&env));
        s.set(&Key::Principal, &0i128);
        s.set(&Key::Booked, &0i128);
        keep_alive(&env);
    }

    // ------------------------------------------------------------- money in/out

    /// Anyone may add money. It becomes the treasury's.
    pub fn deposit(env: Env, from: Address, amount: i128) {
        from.require_auth();
        positive(&env, amount);
        let me = env.current_contract_address();
        asset(&env).transfer(&from, &me, &amount);
        add_principal(&env, amount);
        book(&env, amount);
        keep_alive(&env);
        Deposited { from, amount }.publish(&env);
    }

    /// Owner only, and never blocked by the pause or the cap.
    pub fn withdraw(env: Env, to: Address, amount: i128) {
        owner(&env).require_auth();
        positive(&env, amount);
        if amount > idle(&env) {
            panic_with_error!(&env, Error::NotEnough);
        }
        asset(&env).transfer(&env.current_contract_address(), &to, &amount);
        add_principal(&env, -amount);
        book(&env, -amount);
        keep_alive(&env);
        Withdrawn { to, amount }.publish(&env);
    }

    /// Book dollars that arrived on their own, such as a transfer from another network
    /// that Circle delivered here. Without this they would look like interest. Anyone may
    /// call it: the money is already in the treasury and can only be counted.
    pub fn collect(env: Env) -> i128 {
        let c: Cctp = get(&env, &Key::Cctp);
        if let Some(exchange) = &c.exchange {
            let me = env.current_contract_address();
            let arrived = token::TokenClient::new(&env, &c.usdc).balance(&me);
            if arrived > 0 {
                swap(&env, exchange, &c.usdc, arrived);
            }
        }
        let amount = idle(&env) - get::<i128>(&env, &Key::Booked);
        positive(&env, amount);
        add_principal(&env, amount);
        book(&env, amount);
        keep_alive(&env);
        Collected { amount }.publish(&env);
        amount
    }

    // -------------------------------------------------------------------- agent

    /// Agent only: put `amount` to work in an allowed place, inside the policy.
    pub fn allocate(env: Env, venue: Symbol, amount: i128, reason: String) {
        get::<Address>(&env, &Key::Agent).require_auth();
        positive(&env, amount);
        check_reason(&env, &reason);
        if get::<bool>(&env, &Key::Paused) {
            panic_with_error!(&env, Error::Paused);
        }
        let v = match venues(&env).get(venue.clone()) {
            Some(v) if v.allowed => v,
            _ => panic_with_error!(&env, Error::VenueNotAllowed),
        };
        let policy: Policy = get(&env, &Key::Policy);
        let before = idle(&env);
        let used = spend(&env, &policy, before, amount);

        put(&env, &v, amount);
        // The place must take exactly what the policy approved.
        if before - idle(&env) != amount {
            panic_with_error!(&env, Error::VenueMismatch);
        }
        book(&env, -amount);
        keep_alive(&env);
        Allocated { venue, amount, used, cap: policy.cap, reason }.publish(&env);
    }

    /// Agent only: pay an approved wallet on another network through Circle's CCTP.
    ///
    /// The agent names the network, the wallet and the amount. Everything else that
    /// could divert the money (token, contract, delivery hook) is fixed in here.
    #[allow(clippy::too_many_arguments)]
    pub fn pay(
        env: Env,
        domain: u32,
        wallet: BytesN<32>,
        amount: i128,
        max_fee: i128,
        reference: String,
        reason: String,
    ) {
        get::<Address>(&env, &Key::Agent).require_auth();
        positive(&env, amount);
        // Circle counts six decimals and Stellar seven: a leftover digit would stay behind.
        if amount % 10 != 0 || max_fee < 0 || max_fee >= amount {
            panic_with_error!(&env, Error::BadAmount);
        }
        check_reason(&env, &reason);
        check_label(&env, &reference);
        if get::<bool>(&env, &Key::Paused) {
            panic_with_error!(&env, Error::Paused);
        }
        let payee = match find_payee(&payees(&env), domain, &wallet) {
            // Someone on Stellar is paid directly, never through a burn.
            Some((_, p)) if p.allowed && domain != STELLAR => p,
            _ => panic_with_error!(&env, Error::PayeeNotApproved),
        };
        let policy: Policy = get(&env, &Key::Policy);
        if amount > policy.max_payment {
            panic_with_error!(&env, Error::OverMaxPayment);
        }
        if max_fee > policy.max_fee {
            panic_with_error!(&env, Error::FeeTooHigh);
        }
        let key = Key::Paid(domain, wallet.clone(), reference.clone());
        if env.storage().persistent().has(&key) {
            panic_with_error!(&env, Error::AlreadyPaid);
        }
        let before = idle(&env);
        let used = spend(&env, &policy, before, amount);
        env.storage().persistent().set(&key, &true);
        env.storage().persistent().extend_ttl(&key, 30 * DAY, 90 * DAY);
        add_principal(&env, -amount);
        book(&env, -amount);

        burn(&env, &payee, amount, max_fee);
        if before - idle(&env) != amount {
            panic_with_error!(&env, Error::BurnMismatch);
        }
        keep_alive(&env);
        Paid { domain, wallet, amount, max_fee, used, cap: policy.cap, reference, reason }
            .publish(&env);
    }

    /// Agent only: bring money back to the treasury. Stops with the pause.
    /// Returns what arrived.
    pub fn recall(env: Env, venue: Symbol, amount: i128, reason: String) -> i128 {
        let agent: Address = get(&env, &Key::Agent);
        agent.require_auth();
        if get::<bool>(&env, &Key::Paused) {
            panic_with_error!(&env, Error::Paused);
        }
        bring_back(&env, agent, venue, amount, reason)
    }

    // -------------------------------------------------------------------- owner

    /// Owner only: bring money back from any place, paused or not.
    pub fn owner_recall(env: Env, venue: Symbol, amount: i128, reason: String) -> i128 {
        let o = owner(&env);
        o.require_auth();
        bring_back(&env, o, venue, amount, reason)
    }

    /// New limits apply at once. What was already used in the period still counts.
    pub fn set_policy(env: Env, policy: Policy) {
        owner(&env).require_auth();
        check_policy(&env, &policy);
        let old: Policy = get(&env, &Key::Policy);
        let w = current_window(&env, &old);
        env.storage().instance().set(&Key::Window, &w);
        env.storage().instance().set(&Key::Policy, &policy);
        keep_alive(&env);
        PolicySet {
            cap: policy.cap,
            period: policy.period,
            min_idle: policy.min_idle,
            max_payment: policy.max_payment,
            max_fee: policy.max_fee,
            min_price: policy.min_price,
        }
        .publish(&env);
    }

    /// Approve someone the agent may pay. It is done once: the network, the wallet, the
    /// account and the name can never be edited, only switched off and on.
    pub fn approve_payee(
        env: Env,
        domain: u32,
        wallet: BytesN<32>,
        account: BytesN<32>,
        name: String,
    ) {
        owner(&env).require_auth();
        check_label(&env, &name);
        check_wallet(&env, domain, &wallet, &account);
        let mut all = payees(&env);
        if find_payee(&all, domain, &wallet).is_some() {
            panic_with_error!(&env, Error::PayeeFixed);
        }
        if all.len() >= MAX_PAYEES {
            panic_with_error!(&env, Error::TooManyPayees);
        }
        all.push_back(Payee {
            domain,
            wallet: wallet.clone(),
            account,
            name: name.clone(),
            allowed: true,
        });
        env.storage().instance().set(&Key::Payees, &all);
        keep_alive(&env);
        PayeeSet { domain, wallet, name, allowed: true }.publish(&env);
    }

    /// Switch an approved payee off or on.
    pub fn set_payee(env: Env, domain: u32, wallet: BytesN<32>, allowed: bool) {
        owner(&env).require_auth();
        let mut all = payees(&env);
        let (i, mut p) = match find_payee(&all, domain, &wallet) {
            Some(x) => x,
            None => panic_with_error!(&env, Error::PayeeNotApproved),
        };
        p.allowed = allowed;
        let name = p.name.clone();
        all.set(i, p);
        env.storage().instance().set(&Key::Payees, &all);
        keep_alive(&env);
        PayeeSet { domain, wallet, name, allowed }.publish(&env);
    }

    /// Add a place, or turn one on or off. The address behind a name never
    /// changes, so money already there can always be found.
    pub fn set_venue(env: Env, id: Symbol, venue: Venue) {
        owner(&env).require_auth();
        let mut all = venues(&env);
        match all.get(id.clone()) {
            Some(old) if old.address != venue.address || old.kind != venue.kind => {
                panic_with_error!(&env, Error::VenueAddressFixed)
            }
            None if all.len() >= MAX_VENUES => panic_with_error!(&env, Error::TooManyVenues),
            _ => {}
        }
        all.set(id.clone(), venue.clone());
        env.storage().instance().set(&Key::Venues, &all);
        keep_alive(&env);
        VenueSet { venue: id, address: venue.address, allowed: venue.allowed }.publish(&env);
    }

    pub fn set_paused(env: Env, paused: bool) {
        owner(&env).require_auth();
        env.storage().instance().set(&Key::Paused, &paused);
        keep_alive(&env);
        PausedSet { paused }.publish(&env);
    }

    pub fn set_agent(env: Env, agent: Address) {
        owner(&env).require_auth();
        env.storage().instance().set(&Key::Agent, &agent);
        keep_alive(&env);
        AgentSet { agent }.publish(&env);
    }

    // -------------------------------------------------------------------- reads

    pub fn state(env: Env) -> State {
        let policy: Policy = get(&env, &Key::Policy);
        State {
            owner: owner(&env),
            agent: get(&env, &Key::Agent),
            asset: get(&env, &Key::Asset),
            window: current_window(&env, &policy),
            policy,
            paused: get(&env, &Key::Paused),
            venues: venues(&env),
            payees: payees(&env),
            cctp: get(&env, &Key::Cctp),
            oracle: get(&env, &Key::Oracle),
            idle: idle(&env),
            principal: get(&env, &Key::Principal),
        }
    }

    /// What the treasury holds in a place right now, interest included.
    pub fn venue_value(env: Env, venue: Symbol) -> i128 {
        value(&env, &known(&env, venue))
    }

    /// Whether this reference was already paid to this payee.
    pub fn is_paid(env: Env, domain: u32, wallet: BytesN<32>, reference: String) -> bool {
        env.storage().persistent().has(&Key::Paid(domain, wallet, reference))
    }
}

// ---------------------------------------------------------------------- x402

/// The treasury as the payer of an x402 service: the agent signs, the service's
/// facilitator sends the transaction and pays its fee, and the token asks here whether the
/// treasury agrees. It agrees to one thing only: one transfer of its dollar, to a Stellar
/// account the owner approved, inside the same limits as any other payment.
///
/// It runs inside the token's own `transfer`. So it cannot ask the token for the balance and
/// goes by the books, which never count more than there is. It emits no event because x402
/// facilitators refuse any but the transfer's, which already says who, to whom and how much.
#[contractimpl]
impl CustomAccountInterface for PolicyTreasury {
    type Signature = Vec<AgentSignature>;
    type Error = Error;

    #[allow(non_snake_case)]
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: Vec<AgentSignature>,
        auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        // The agent's own key, and nobody else's. The host stops on a bad signature.
        let signed = match (signature.len(), signature.get(0)) {
            (1, Some(s)) => s,
            _ => return Err(Error::NotAPayment),
        };
        match get::<Address>(&env, &Key::Agent).to_payload() {
            Some(AddressPayload::AccountIdPublicKeyEd25519(k)) if k == signed.public_key => {}
            _ => return Err(Error::NotAPayment),
        }
        env.crypto().ed25519_verify(
            &signed.public_key,
            &signature_payload.to_bytes().into(),
            &signed.signature,
        );

        let (to, amount) = match (auth_contexts.len(), auth_contexts.get(0)) {
            (1, Some(Context::Contract(c))) => one_transfer(&env, &c).ok_or(Error::NotAPayment)?,
            _ => return Err(Error::NotAPayment),
        };
        positive(&env, amount);
        if get::<bool>(&env, &Key::Paused) {
            return Err(Error::Paused);
        }
        let wallet = match to.to_payload() {
            Some(AddressPayload::AccountIdPublicKeyEd25519(k)) => k,
            _ => return Err(Error::PayeeNotApproved),
        };
        match find_payee(&payees(&env), STELLAR, &wallet) {
            Some((_, p)) if p.allowed => {}
            _ => return Err(Error::PayeeNotApproved),
        }
        let policy: Policy = get(&env, &Key::Policy);
        if amount > policy.max_payment {
            return Err(Error::OverMaxPayment);
        }
        spend(&env, &policy, get(&env, &Key::Booked), amount);
        add_principal(&env, -amount);
        book(&env, -amount);
        Ok(())
    }
}

/// Who and how much, if this is a transfer of the treasury's dollar out of the treasury.
fn one_transfer(env: &Env, c: &ContractContext) -> Option<(Address, i128)> {
    let ours = c.contract == get(env, &Key::Asset)
        && c.fn_name == Symbol::new(env, "transfer")
        && c.args.len() == 3
        && Address::try_from_val(env, &c.args.get(0)?).ok()? == env.current_contract_address();
    if !ours {
        return None;
    }
    let to = Address::try_from_val(env, &c.args.get(1)?).ok()?;
    let amount = i128::try_from_val(env, &c.args.get(2)?).ok()?;
    Some((to, amount))
}

// ------------------------------------------------------------------- internals

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key) -> T {
    env.storage().instance().get(key).unwrap()
}

fn owner(env: &Env) -> Address {
    get(env, &Key::Owner)
}

fn venues(env: &Env) -> Map<Symbol, Venue> {
    get(env, &Key::Venues)
}

fn payees(env: &Env) -> Vec<Payee> {
    get(env, &Key::Payees)
}

fn find_payee(all: &Vec<Payee>, domain: u32, wallet: &BytesN<32>) -> Option<(u32, Payee)> {
    (0u32..).zip(all.iter()).find(|(_, p)| p.domain == domain && p.wallet == *wallet)
}

fn known(env: &Env, id: Symbol) -> Venue {
    match venues(env).get(id) {
        Some(v) => v,
        None => panic_with_error!(env, Error::UnknownVenue),
    }
}

fn asset(env: &Env) -> token::TokenClient<'_> {
    token::TokenClient::new(env, &get(env, &Key::Asset))
}

fn idle(env: &Env) -> i128 {
    asset(env).balance(&env.current_contract_address())
}

fn book(env: &Env, delta: i128) {
    let b: i128 = get(env, &Key::Booked);
    env.storage().instance().set(&Key::Booked, &(b + delta));
}

fn add_principal(env: &Env, delta: i128) {
    let p: i128 = get(env, &Key::Principal);
    env.storage().instance().set(&Key::Principal, &(p + delta));
}

fn keep_alive(env: &Env) {
    env.storage().instance().extend_ttl(30 * DAY, 90 * DAY);
}

fn positive(env: &Env, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, Error::BadAmount);
    }
}

fn check_policy(env: &Env, p: &Policy) {
    let amounts = [p.cap, p.min_idle, p.max_payment, p.max_fee, p.min_price];
    // A floor above $2 is a typing mistake, not a rule.
    if p.period == 0 || amounts.iter().any(|a| *a < 0) || p.min_price > 2 * DOLLAR {
        panic_with_error!(env, Error::BadPolicy);
    }
}

fn check_reason(env: &Env, reason: &String) {
    if reason.len() > MAX_REASON {
        panic_with_error!(env, Error::ReasonTooLong);
    }
}

fn check_label(env: &Env, text: &String) {
    if text.is_empty() || text.len() > MAX_LABEL {
        panic_with_error!(env, Error::BadText);
    }
}

/// An address has 20 bytes everywhere but on Stellar, where it has 32, and on Solana, where
/// the dollars also go to a separate account. A wrong shape would burn money that nobody can collect.
fn check_wallet(env: &Env, domain: u32, wallet: &BytesN<32>, account: &BytesN<32>) {
    let zero = [0u8; 32];
    let (w, a) = (wallet.to_array(), account.to_array());
    let ok = if domain == SOLANA {
        w != zero && a != zero && a != w
    } else {
        w != zero && a == w && (domain == STELLAR || w[..12] == zero[..12])
    };
    if !ok {
        panic_with_error!(env, Error::BadPayee);
    }
}

/// A dollar that is losing its value is the moment to stop and ask a person.
fn check_price(env: &Env, policy: &Policy) {
    if policy.min_price == 0 {
        return;
    }
    let oracle = OracleClient::new(env, &get(env, &Key::Oracle));
    let last = oracle.lastprice(&oracle::Asset::Other(Symbol::new(env, "USDC")));
    let now = env.ledger().timestamp();
    let price = match last {
        Some(p) if p.timestamp.saturating_add(MAX_AGE) >= now => p.price,
        _ => panic_with_error!(env, Error::NoFreshPrice),
    };
    if price * DOLLAR < policy.min_price * 10i128.pow(oracle.decimals()) {
        panic_with_error!(env, Error::PriceTooLow);
    }
}

/// The rules shared by places and payments. Returns what the period has used.
fn spend(env: &Env, policy: &Policy, idle: i128, amount: i128) -> i128 {
    let mut w = current_window(env, policy);
    match w.used.checked_add(amount) {
        Some(u) if u <= policy.cap => w.used = u,
        _ => panic_with_error!(env, Error::OverCap),
    }
    if amount > idle {
        panic_with_error!(env, Error::NotEnough);
    }
    if idle - amount < policy.min_idle {
        panic_with_error!(env, Error::BelowMinIdle);
    }
    check_price(env, policy);
    env.storage().instance().set(&Key::Window, &w);
    w.used
}

fn current_window(env: &Env, policy: &Policy) -> Window {
    let w: Window = get(env, &Key::Window);
    let now = env.ledger().timestamp();
    if now >= w.start.saturating_add(policy.period) {
        Window { start: now, used: 0 }
    } else {
        w
    }
}

/// Authorize one transfer out, for this amount, inside the next call only.
fn allow_transfer(env: &Env, usd: &Address, to: &Address, amount: i128) {
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: usd.clone(),
                fn_name: Symbol::new(env, "transfer"),
                args: (env.current_contract_address(), to.clone(), amount).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
}

/// Testnet only: the exchange takes this one transfer and gives back the same amount.
fn swap(env: &Env, exchange: &Address, token_in: &Address, amount: i128) {
    allow_transfer(env, token_in, exchange, amount);
    ExchangeClient::new(env, exchange).swap(&env.current_contract_address(), token_in, &amount);
}

/// Burn on Stellar so that Circle mints for the payee. Nothing may stay half way.
fn burn(env: &Env, payee: &Payee, amount: i128, max_fee: i128) {
    let me = env.current_contract_address();
    let c: Cctp = get(env, &Key::Cctp);
    let usdc = token::TokenClient::new(env, &c.usdc);
    let start = usdc.balance(&me);
    let mut left = start - amount;
    if let Some(exchange) = &c.exchange {
        swap(env, exchange, &get(env, &Key::Asset), amount);
        if usdc.balance(&me) - start != amount {
            panic_with_error!(env, Error::BurnMismatch);
        }
        left = start;
    }
    // Exactly this amount, and only until this ledger closes.
    usdc.approve(&me, &c.messenger, &amount, &env.ledger().sequence());
    MessengerClient::new(env, &c.messenger).deposit_for_burn_with_hook(
        &me,
        &amount,
        &payee.domain,
        &payee.account,
        &c.usdc,
        &BytesN::from_array(env, &[0; 32]),
        &max_fee,
        &STANDARD,
        &cctp::forward_hook(env, payee.domain, &payee.wallet),
    );
    if usdc.balance(&me) != left {
        panic_with_error!(env, Error::BurnMismatch);
    }
}

fn put(env: &Env, v: &Venue, amount: i128) {
    let me = env.current_contract_address();
    let usd: Address = get(env, &Key::Asset);
    allow_transfer(env, &usd, &v.address, amount);
    match v.kind {
        VenueKind::Blend => {
            let request = Request { address: usd, amount, request_type: BLEND_SUPPLY };
            BlendClient::new(env, &v.address).submit(&me, &me, &me, &vec![env, request]);
        }
        VenueKind::Defindex => {
            VaultClient::new(env, &v.address).deposit(
                &vec![env, amount],
                &vec![env, amount],
                &me,
                &false,
            );
        }
    }
}

fn bring_back(env: &Env, by: Address, id: Symbol, amount: i128, reason: String) -> i128 {
    positive(env, amount);
    check_reason(env, &reason);
    let v = known(env, id.clone());
    let held = value(env, &v);
    if amount > held {
        panic_with_error!(env, Error::NotEnough);
    }
    let me = env.current_contract_address();
    let before = idle(env);
    match v.kind {
        VenueKind::Blend => {
            let usd: Address = get(env, &Key::Asset);
            let request = Request { address: usd, amount, request_type: BLEND_WITHDRAW };
            BlendClient::new(env, &v.address).submit(&me, &me, &me, &vec![env, request]);
        }
        VenueKind::Defindex => {
            let vault = VaultClient::new(env, &v.address);
            let shares = vault.balance(&me);
            // Round up so the treasury gets at least what it asked for, never past its shares.
            let burn = ((amount * shares + held - 1) / held).min(shares);
            vault.withdraw(&burn, &vec![env, amount - 1], &me);
        }
    }
    let got = idle(env) - before;
    if got <= 0 {
        panic_with_error!(env, Error::VenueMismatch);
    }
    book(env, got);
    keep_alive(env);
    Recalled { venue: id, by, amount: got, reason }.publish(env);
    got
}

fn value(env: &Env, v: &Venue) -> i128 {
    let me = env.current_contract_address();
    match v.kind {
        VenueKind::Blend => {
            let pool = BlendClient::new(env, &v.address);
            let reserve = pool.get_reserve(&get(env, &Key::Asset));
            let b_tokens = pool.get_positions(&me).supply.get(reserve.config.index).unwrap_or(0);
            b_tokens * reserve.data.b_rate / BLEND_RATE
        }
        VenueKind::Defindex => {
            let vault = VaultClient::new(env, &v.address);
            let shares = vault.balance(&me);
            if shares == 0 {
                return 0;
            }
            vault.get_asset_amounts_per_shares(&shares).get(0).unwrap_or(0)
        }
    }
}

#[cfg(test)]
mod test;
