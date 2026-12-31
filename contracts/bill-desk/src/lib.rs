//! Starly's desk for suppliers on Stellar. **Experimental.**
//!
//! The [bill gate](../../bill-gate) makes the agent's key useless on its own: it only pays a
//! bill that the supplier signed. It pays through Circle, so it cannot pay someone on Stellar.
//! This contract does that part, and neither the gate nor the treasury had to change.
//!
//! * To the treasury this is one more **place** where the owner lets it put money. So what goes
//!   in is held to the same daily limit, the same reserve, the same price check and the same
//!   pause as everything else, and the treasury can always take it back.
//! * The money comes out in only two ways: back to the treasury, or to a supplier who
//!   **authorized that exact payment with their own Stellar account**: this treasury's desk, how
//!   much, which bill, and until when.
//! * The network checks that authorization, with the account's own signers and thresholds. There
//!   is no signature code of ours in here. It is what x402 asks of whoever pays on Stellar, and
//!   here whoever gets paid gives it.
//! * The supplier has to be someone the owner approved in the treasury. The desk asks it each time.
//!
//! There is no owner here and nothing to change: the owner stops it by pausing, or taking the money back.
#![no_std]

use soroban_sdk::{
    address_payload::AddressPayload, contract, contractclient, contracterror, contractevent,
    contractimpl, contracttype, panic_with_error, token::TokenClient, vec, Address, BytesN, Env,
    Map, String, Symbol, TryFromVal, Val, Vec,
};

const DAY: u32 = 17_280;
/// Stellar itself in the treasury's list of who can be paid.
const STELLAR: u32 = 27;

/// All we ask of the treasury: its rules and who it may pay, as they are right now.
#[allow(dead_code)]
#[contractclient(name = "TreasuryClient")]
trait Treasury {
    fn state(env: Env) -> Map<Symbol, Val>;
}

#[contracttype]
enum Key {
    Treasury,
    /// The treasury's dollar.
    Asset,
    /// Everything that was ever paid from here.
    Total,
    /// A bill already paid: who and which one.
    Paid(Address, String),
}

/// They go on from the gate's, so that no two refusals share a number.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// The last day to pay it has gone by.
    BillExpired = 101,
    BadBill = 102,
    BillAlreadyPaid = 103,
    SupplierNotApproved = 104,
    BillOverMaxPayment = 105,
    TreasuryPaused = 106,
    OnlyTheTreasury = 107,
}

/// The desk paid a bill that the supplier signed.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BillPaid {
    #[topic]
    pub supplier: Address,
    pub amount: i128,
    pub number: String,
}

#[contract]
pub struct BillDesk;

#[contractimpl]
impl BillDesk {
    pub fn __constructor(env: Env, treasury: Address) {
        let asset: Address = read(&env, &TreasuryClient::new(&env, &treasury).state(), "asset");
        let s = env.storage().instance();
        s.set(&Key::Treasury, &treasury);
        s.set(&Key::Asset, &asset);
        s.set(&Key::Total, &0i128);
    }

    /// Pay a bill to the supplier who authorized it. Anyone can hand it in: it is the supplier's
    /// signature that moves the money, and only the treasury's agent can have put it here.
    pub fn pay(env: Env, supplier: Address, amount: i128, number: String, due: u64) {
        supplier.require_auth();
        if env.ledger().timestamp() > due {
            panic_with_error!(&env, Error::BillExpired);
        }
        if amount <= 0 || number.is_empty() || number.len() > 64 {
            panic_with_error!(&env, Error::BadBill);
        }
        let s = env.storage().instance();
        let treasury: Address = s.get(&Key::Treasury).unwrap();
        let now = TreasuryClient::new(&env, &treasury).state();
        if read::<bool>(&env, &now, "paused") {
            panic_with_error!(&env, Error::TreasuryPaused);
        }
        if !approved(&env, &now, &supplier) {
            panic_with_error!(&env, Error::SupplierNotApproved);
        }
        let policy: Map<Symbol, Val> = read(&env, &now, "policy");
        if amount > read::<i128>(&env, &policy, "max_payment") {
            panic_with_error!(&env, Error::BillOverMaxPayment);
        }
        let key = Key::Paid(supplier.clone(), number.clone());
        let kept = env.storage().persistent();
        if kept.has(&key) {
            panic_with_error!(&env, Error::BillAlreadyPaid);
        }
        kept.set(&key, &true);
        kept.extend_ttl(&key, 30 * DAY, 90 * DAY);
        s.set(&Key::Total, &(Self::paid(env.clone()) + amount));
        s.extend_ttl(30 * DAY, 90 * DAY);

        dollar(&env).transfer(&env.current_contract_address(), &supplier, &amount);
        BillPaid { supplier, amount, number }.publish(&env);
    }

    /// Whether this supplier was already paid that bill here.
    pub fn is_paid(env: Env, supplier: Address, number: String) -> bool {
        env.storage().persistent().has(&Key::Paid(supplier, number))
    }

    /// Everything that was ever paid from here. The treasury counts its own payments, not these.
    pub fn paid(env: Env) -> i128 {
        env.storage().instance().get(&Key::Total).unwrap()
    }

    // ------------------------------------- what the treasury asks of any place (DeFindex's shape)

    /// Treasury only: money for the bills to come. One share is one unit of the dollar.
    pub fn deposit(
        env: Env,
        amounts_desired: Vec<i128>,
        _amounts_min: Vec<i128>,
        from: Address,
        _invest: bool,
    ) -> (Vec<i128>, i128, Option<Vec<i128>>) {
        treasury_only(&env, &from);
        let amount = amounts_desired.get(0).unwrap_or(0);
        dollar(&env).transfer(&from, &env.current_contract_address(), &amount);
        (vec![&env, amount], amount, None)
    }

    /// Treasury only: what was not used goes back to it.
    pub fn withdraw(
        env: Env,
        withdraw_shares: i128,
        _min_amounts_out: Vec<i128>,
        from: Address,
    ) -> Vec<i128> {
        treasury_only(&env, &from);
        dollar(&env).transfer(&env.current_contract_address(), &from, &withdraw_shares);
        vec![&env, withdraw_shares]
    }

    /// All that is here belongs to the treasury, even if somebody else sent it.
    pub fn balance(env: Env, id: Address) -> i128 {
        if id == env.storage().instance().get::<_, Address>(&Key::Treasury).unwrap() {
            dollar(&env).balance(&env.current_contract_address())
        } else {
            0
        }
    }

    pub fn get_asset_amounts_per_shares(env: Env, vault_shares: i128) -> Vec<i128> {
        vec![&env, vault_shares]
    }
}

fn dollar(env: &Env) -> TokenClient<'_> {
    TokenClient::new(env, &env.storage().instance().get(&Key::Asset).unwrap())
}

fn treasury_only(env: &Env, from: &Address) {
    if *from != env.storage().instance().get::<_, Address>(&Key::Treasury).unwrap() {
        panic_with_error!(env, Error::OnlyTheTreasury);
    }
    from.require_auth();
}

/// Whether the owner approved this account in the treasury and has not switched it off.
fn approved(env: &Env, state: &Map<Symbol, Val>, supplier: &Address) -> bool {
    let wallet = match supplier.to_payload() {
        Some(AddressPayload::AccountIdPublicKeyEd25519(k)) => k,
        _ => return false,
    };
    read::<Vec<Map<Symbol, Val>>>(env, state, "payees").iter().any(|p| {
        read::<u32>(env, &p, "domain") == STELLAR
            && read::<BytesN<32>>(env, &p, "wallet") == wallet
            && read::<bool>(env, &p, "allowed")
    })
}

/// One field of what the treasury answered.
fn read<T: TryFromVal<Env, Val>>(env: &Env, from: &Map<Symbol, Val>, field: &str) -> T {
    match from.get(Symbol::new(env, field)).map(|v| T::try_from_val(env, &v)) {
        Some(Ok(v)) => v,
        _ => panic_with_error!(env, Error::BadBill),
    }
}

mod test;
