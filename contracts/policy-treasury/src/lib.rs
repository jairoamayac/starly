//! Confluence policy treasury.
//!
//! A team deposits dollars, writes the rules, and names an agent. The agent can
//! put idle money to work and bring it back, and nothing else:
//!
//! * it only reaches **places the owner allowed** (Blend pools, DeFindex vaults);
//! * it moves out at most **`cap` per `period`**, and always leaves `min_idle`
//!   in the treasury, ready to spend;
//! * it has **no function that pays anyone**: every move is treasury <-> place;
//! * the owner can **pause** it in one call, and can always bring money back and
//!   withdraw, paused or not.
//!
//! The rules live here and not in the agent, so a buggy, tricked or stolen agent
//! key is held to the same limits. Every move emits an event with the agent's
//! reason. The contract cannot be upgraded.
#![no_std]

mod venues;

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    vec, Address, Env, IntoVal, Map, String, Symbol,
};
use venues::{
    BlendClient, Request, VaultClient, BLEND_RATE, BLEND_SUPPLY, BLEND_WITHDRAW,
};

const DAY: u32 = 17_280;
const MAX_VENUES: u32 = 8;
const MAX_REASON: u32 = 200;

#[contracttype]
enum Key {
    Owner,
    Agent,
    Asset,
    Policy,
    Window,
    Paused,
    Venues,
    /// Deposits minus owner withdrawals. Total value above it is what was earned.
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

#[contractevent]
pub struct PolicySet {
    pub cap: i128,
    pub period: u64,
    pub min_idle: i128,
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
    ) {
        check_policy(&env, &policy);
        if venues.len() > MAX_VENUES {
            panic_with_error!(&env, Error::TooManyVenues);
        }
        let s = env.storage().instance();
        s.set(&Key::Owner, &owner);
        s.set(&Key::Agent, &agent);
        s.set(&Key::Asset, &asset);
        s.set(&Key::Policy, &policy);
        s.set(&Key::Window, &Window { start: env.ledger().timestamp(), used: 0 });
        s.set(&Key::Paused, &false);
        s.set(&Key::Venues, &venues);
        s.set(&Key::Principal, &0i128);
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
        keep_alive(&env);
        Withdrawn { to, amount }.publish(&env);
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
        let mut w = current_window(&env, &policy);
        let used = w.used.checked_add(amount);
        match used {
            Some(u) if u <= policy.cap => w.used = u,
            _ => panic_with_error!(&env, Error::OverCap),
        }
        let before = idle(&env);
        if amount > before {
            panic_with_error!(&env, Error::NotEnough);
        }
        if before - amount < policy.min_idle {
            panic_with_error!(&env, Error::BelowMinIdle);
        }
        env.storage().instance().set(&Key::Window, &w);

        put(&env, &v, amount);
        // The place must take exactly what the policy approved.
        if before - idle(&env) != amount {
            panic_with_error!(&env, Error::VenueMismatch);
        }
        keep_alive(&env);
        Allocated { venue, amount, used: w.used, cap: policy.cap, reason }.publish(&env);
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
        PolicySet { cap: policy.cap, period: policy.period, min_idle: policy.min_idle }
            .publish(&env);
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
            idle: idle(&env),
            principal: get(&env, &Key::Principal),
        }
    }

    /// What the treasury holds in a place right now, interest included.
    pub fn venue_value(env: Env, venue: Symbol) -> i128 {
        value(&env, &known(&env, venue))
    }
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
    if p.cap < 0 || p.min_idle < 0 || p.period == 0 {
        panic_with_error!(env, Error::BadPolicy);
    }
}

fn check_reason(env: &Env, reason: &String) {
    if reason.len() > MAX_REASON {
        panic_with_error!(env, Error::ReasonTooLong);
    }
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

fn put(env: &Env, v: &Venue, amount: i128) {
    let me = env.current_contract_address();
    let usd: Address = get(env, &Key::Asset);
    // Authorize this one transfer, for this amount, to this place.
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: usd.clone(),
                fn_name: Symbol::new(env, "transfer"),
                args: (me.clone(), v.address.clone(), amount).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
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
