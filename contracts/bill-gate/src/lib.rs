//! Starly's bill gate. **Experimental.**
//!
//! A treasury cannot tell its agent from a thief who has the agent's key: both sign the same
//! way. So here the key is not enough to send money out. This contract takes the agent's place
//! in a treasury, and it only orders a payment with **a bill signed by the wallet that gets
//! paid**.
//!
//! * The owner approves a supplier once, as always. Their address is all we need: nobody
//!   registers a key.
//! * The supplier signs the bill with that wallet (EIP-712, which any Ethereum wallet shows
//!   field by field): treasury, network, amount, number and last day.
//! * The agent hands it in. The signature gives back the address that made it, and **that
//!   address is the one we pay**. A forged or edited bill gives back some other address, which
//!   the owner never approved, so the treasury refuses it.
//! * The treasury keeps every other rule, and it is the one that never pays a bill twice.
//!
//! The agent can also move money among the places the owner allowed, which never takes it out.
//! There is no owner here and nothing to change: to stop using it, the owner names another agent
//! in the treasury.
//!
//! What it does not do: a supplier who works with the thief can sign false bills, up to the
//! treasury's limits. It needs a wallet with a key of its own on an EVM network, so it cannot
//! pay a contract wallet, an exchange's deposit address, Solana, Stellar or x402.
#![no_std]

use soroban_sdk::{
    address_payload::AddressPayload, contract, contractclient, contracterror, contractimpl,
    contracttype, panic_with_error, Address, Bytes, BytesN, Env, InvokeError, String, Symbol,
};

const DAY: u32 = 17_280;

/// What this contract asks of the treasury.
#[allow(dead_code)]
#[contractclient(name = "TreasuryClient")]
trait Treasury {
    #[allow(clippy::too_many_arguments)]
    fn pay(
        env: Env,
        domain: u32,
        wallet: BytesN<32>,
        amount: i128,
        max_fee: i128,
        reference: String,
        reason: String,
    );
    fn allocate(env: Env, venue: Symbol, amount: i128, reason: String);
    fn recall(env: Env, venue: Symbol, amount: i128, reason: String) -> i128;
}

#[contracttype]
enum Key {
    Agent,
    Treasury,
}

/// What the supplier signs, together with the treasury that owes it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Bill {
    /// Circle's number for the network where they want the money.
    pub network: u32,
    /// In millionths of a dollar, as USDC counts on their network.
    pub amount: i128,
    pub number: String,
    /// The last moment it can be paid, in seconds.
    pub due: u64,
}

/// They start at 101, so that they are never confused with the treasury's own.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// The last day to pay it has gone by.
    BillExpired = 101,
    BadBill = 102,
}

#[contract]
pub struct BillGate;

#[contractimpl]
impl BillGate {
    pub fn __constructor(env: Env, agent: Address, treasury: Address) {
        env.storage().instance().set(&Key::Agent, &agent);
        env.storage().instance().set(&Key::Treasury, &treasury);
    }

    /// Agent only: pay a bill to whoever signed it, if the owner approved them.
    pub fn pay(
        env: Env,
        bill: Bill,
        signature: BytesN<64>,
        recovery: u32,
        max_fee: i128,
        reason: String,
    ) {
        let treasury = agent_only(&env);
        if env.ledger().timestamp() > bill.due {
            panic_with_error!(&env, Error::BillExpired);
        }
        // Stellar counts seven decimals and the bill six.
        let amount = match bill.amount.checked_mul(10) {
            Some(a) if a > 0 && recovery < 2 => a,
            _ => panic_with_error!(&env, Error::BadBill),
        };
        let wallet = signer(&env, &Self::hash(env.clone(), bill.clone()), &signature, recovery);
        keep(&env, treasury.try_pay(&bill.network, &wallet, &amount, &max_fee, &bill.number, &reason));
    }

    /// Agent only: put money to work in a place the owner allowed.
    pub fn allocate(env: Env, venue: Symbol, amount: i128, reason: String) {
        keep(&env, agent_only(&env).try_allocate(&venue, &amount, &reason));
    }

    /// Agent only: bring it back to the treasury.
    pub fn recall(env: Env, venue: Symbol, amount: i128, reason: String) -> i128 {
        keep(&env, agent_only(&env).try_recall(&venue, &amount, &reason))
    }

    /// What the supplier's wallet signs for this bill (EIP-712), before the last hash.
    pub fn hash(env: Env, bill: Bill) -> Bytes {
        let treasury: Address = env.storage().instance().get(&Key::Treasury).unwrap();
        let id = match treasury.to_payload() {
            Some(AddressPayload::ContractIdHash(id)) => id,
            _ => panic_with_error!(&env, Error::BadBill),
        };
        let mut domain = keccak(&env, b"EIP712Domain(string name,string version)");
        domain.append(&keccak(&env, b"Upbeat"));
        domain.append(&keccak(&env, b"1"));

        let mut fields = keccak(
            &env,
            b"Bill(bytes32 treasury,uint32 network,uint256 amount,string number,uint64 due)",
        );
        fields.append(&id.into());
        fields.append(&word(&env, bill.network.into()));
        fields.append(&word(&env, bill.amount as u128));
        fields.append(&env.crypto().keccak256(&bill.number.to_bytes()).to_bytes().into());
        fields.append(&word(&env, bill.due.into()));

        let mut all = Bytes::from_array(&env, &[0x19, 0x01]);
        all.append(&env.crypto().keccak256(&domain).to_bytes().into());
        all.append(&env.crypto().keccak256(&fields).to_bytes().into());
        all
    }
}

/// The treasury, once the agent has signed.
fn agent_only(env: &Env) -> TreasuryClient<'_> {
    let s = env.storage().instance();
    s.get::<_, Address>(&Key::Agent).unwrap().require_auth();
    s.extend_ttl(30 * DAY, 90 * DAY);
    TreasuryClient::new(env, &s.get(&Key::Treasury).unwrap())
}

/// The Ethereum address that made this signature, as Circle writes it: twelve zeros and twenty bytes.
fn signer(env: &Env, message: &Bytes, signature: &BytesN<64>, recovery: u32) -> BytesN<32> {
    let hash = env.crypto().keccak256(message);
    let key = env.crypto().secp256k1_recover(&hash, signature, recovery);
    // The first byte only says how the key is written.
    let hashed = env.crypto().keccak256(&Bytes::from(key).slice(1..)).to_array();
    let mut wallet = [0u8; 32];
    wallet[12..].copy_from_slice(&hashed[12..]);
    BytesN::from_array(env, &wallet)
}

fn keccak(env: &Env, text: &[u8]) -> Bytes {
    env.crypto().keccak256(&Bytes::from_slice(env, text)).to_bytes().into()
}

/// A number as Ethereum packs it, in 32 bytes.
fn word(env: &Env, n: u128) -> Bytes {
    let mut b = [0u8; 32];
    b[16..].copy_from_slice(&n.to_be_bytes());
    Bytes::from_array(env, &b)
}

/// If the treasury refuses, the answer is the treasury's, with its own number.
fn keep<T, E>(env: &Env, r: Result<Result<T, E>, Result<soroban_sdk::Error, InvokeError>>) -> T {
    match r {
        Ok(Ok(v)) => v,
        Err(Ok(e)) => panic_with_error!(env, e),
        _ => panic_with_error!(env, Error::BadBill),
    }
}

mod test;
