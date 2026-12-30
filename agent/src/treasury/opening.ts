/** Opening a treasury: test money, the contract, and the note on the owner's account that finds it again. */
import { Address, Asset, Keypair, Operation, StrKey, xdr } from "@stellar/stellar-sdk";
import { again, sleep, type Net, type Sent, type Signer } from "./network.ts";
import { addr, fromHex, fromUnits, i128, none, policyVal, struct, toUnits, u64, venueVal } from "./values.ts";
import type { TreasuryConfig } from "./config.ts";

export function createOpening(cfg: TreasuryConfig, net: Net) {
  const { server, read, send, call } = net,
    usdc = new Asset(cfg.asset.code, cfg.asset.issuer);

  async function fund(a: string) {
    // Asking twice for the same account is a 400, which here is a yes.
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`${cfg.friendbot}?addr=${a}`, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (r?.ok || r?.status === 400) return;
      await sleep(1000 * 2 ** i);
    }
    throw new Error("The test network's faucet did not answer. Try again in a minute.");
  }

  /**
   * Test dollars for a new account: a fixed amount from our dispenser or, if it is empty,
   * the faucet's test XLM swapped on Soroswap for the token Blend uses on testnet.
   */
  async function getTestDollars(kp: Signer, xlm: number): Promise<Sent & { amount: number }> {
    await send(kp, Operation.changeTrust({ asset: usdc }));
    try {
      const r = await call(kp, cfg.testDollars, "claim", addr(kp.publicKey()));
      return { ...r, amount: fromUnits(r.result) };
    } catch {
      /* empty: swap instead */
    }
    const path = xdr.ScVal.scvVec([addr(cfg.xlm), addr(cfg.asset.contract)]);
    // Others may be swapping at the same time, and then the price moves: ask again and take the new one.
    for (let left = 2; ; left--) {
      const out = (await read(cfg.swapRouter, "router_get_amounts_out", i128(toUnits(xlm)), path)) as bigint[];
      const min = (out[1] * 80n) / 100n; // it is test money: a worse price is better than no demo
      try {
        const r = await call(
          kp,
          cfg.swapRouter,
          "swap_exact_tokens_for_tokens",
          i128(toUnits(xlm)),
          i128(min),
          path,
          addr(kp.publicKey()),
          u64(Math.floor(Date.now() / 1000) + 600),
        );
        return { ...r, amount: fromUnits(r.result[1]) };
      } catch (e) {
        if (!left) throw e;
      }
    }
  }

  /** Whether an account can hold the treasury's dollar. On Stellar each one has to accept it first. */
  const accepts = (who: string): Promise<boolean> =>
    read(cfg.asset.contract, "balance", addr(who)).then(
      () => true,
      (e) => {
        if (/Error\(Contract/.test(e.message)) return false;
        throw e;
      },
    );
  const give = (kp: Signer, to: string, amount: number) =>
    call(kp, cfg.asset.contract, "transfer", addr(kp.publicKey()), addr(to), i128(toUnits(amount)));
  const dollarsOf = async (who: string) => fromUnits(await read(cfg.asset.contract, "balance", addr(who)));

  async function deploy(
    deployer: Keypair,
    owner: string,
    agent: string,
    policy = cfg.policy,
  ): Promise<Sent & { id: string }> {
    const salt = Keypair.random().rawPublicKey();
    const places = cfg.venues.filter((v) => v.allowed);
    const r = await send(
      deployer,
      Operation.createCustomContract({
        address: new Address(deployer.publicKey()),
        wasmHash: fromHex(cfg.wasmHash) as any,
        salt: salt as any,
        constructorArgs: [
          addr(owner),
          addr(agent),
          addr(cfg.asset.contract),
          policyVal(policy),
          struct(Object.fromEntries(places.map((v) => [v.id, venueVal(v)]))),
          struct({
            messenger: addr(cfg.cctp.messenger),
            usdc: addr(cfg.cctp.usdc),
            exchange: cfg.cctp.exchange ? addr(cfg.cctp.exchange) : none,
          }),
          addr(cfg.oracle),
        ],
      }),
    );
    return { ...r, id: String(r.result) };
  }

  /**
   * The treasuries of an account, written on the account itself: the contract and the ledger
   * where it began. That is how a person finds them from another computer, with no server of ours.
   * The notes keep the product's first name, Upbeat: with another one, nobody would find theirs again.
   */
  const NOTES = Array.from({ length: 10 }, (_, i) => `upbeat.${i + 1}`);
  async function treasuriesOf(account: string): Promise<{ id: string; fromLedger: number; note: string }[]> {
    const accountId = Keypair.fromPublicKey(account).xdrPublicKey();
    const keys = NOTES.map((n) => xdr.LedgerKey.data(new xdr.LedgerKeyData({ accountId, dataName: n })));
    const { entries } = await again(() => server.getLedgerEntries(...keys));
    return entries
      .map((e) => {
        const { dataName, dataValue } = (e.val as any).data,
          v = Uint8Array.from(dataValue.value);
        return {
          id: StrKey.encodeContract(v.slice(0, 32) as any),
          fromLedger: new DataView(v.buffer).getUint32(32),
          note: String(dataName),
        };
      })
      .sort((a, b) => b.fromLedger - a.fromLedger);
  }
  /** Writes it down, and lets the account receive the treasury's dollar: one approval for both. */
  async function remember(owner: Signer, id: string, fromLedger: number): Promise<void> {
    const all = await treasuriesOf(owner.publicKey());
    if (all.some((x) => x.id === id)) return;
    // With no room left, the oldest gives up its place: it still exists, but it is not on the list.
    const name = NOTES.find((n) => all.every((x) => x.note !== n)) ?? all.at(-1)!.note,
      value = new Uint8Array(36);
    value.set(StrKey.decodeContract(id));
    new DataView(value.buffer).setUint32(32, fromLedger);
    await send(owner, Operation.changeTrust({ asset: usdc }), Operation.manageData({ name, value: value as any }));
  }
  /** Any other contract of ours, whose constructor only takes addresses. */
  async function deployContract(kp: Keypair, wasmHash: string, addresses: string[]): Promise<Sent & { id: string }> {
    const r = await send(
      kp,
      Operation.createCustomContract({
        address: new Address(kp.publicKey()),
        wasmHash: fromHex(wasmHash) as any,
        salt: Keypair.random().rawPublicKey() as any,
        constructorArgs: addresses.map(addr),
      }),
    );
    return { ...r, id: String(r.result) };
  }

  return { fund, getTestDollars, accepts, give, dollarsOf, deploy, treasuriesOf, remember, deployContract };
}
