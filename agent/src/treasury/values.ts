/** How numbers, addresses and rules travel to a contract and back. */
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type { Rules, VenueKind } from "./rules.ts";

export const UNIT = 1e7;
export const toUnits = (n: number) => BigInt(Math.round(n * UNIT));
export const fromUnits = (v: bigint | number) => Number(v) / UNIT;

export const sym = (s: string) => xdr.ScVal.scvSymbol(s);
export const addr = (a: string) => new Address(a).toScVal();
export const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
export const u64 = (v: number) => nativeToScVal(v, { type: "u64" });
export const str = (s: string) => nativeToScVal(s, { type: "string" });
/** Contract structs travel as maps with their keys in order. */
export const struct = (o: Record<string, xdr.ScVal>) =>
  xdr.ScVal.scvMap(
    Object.keys(o)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: sym(k), val: o[k] })),
  );
export const venueVal = (v: { kind: VenueKind; address: string; allowed: boolean }) =>
  struct({ kind: xdr.ScVal.scvVec([sym(v.kind)]), address: addr(v.address), allowed: xdr.ScVal.scvBool(v.allowed) });
export const policyVal = (p: Rules) =>
  struct({
    cap: i128(toUnits(p.cap)),
    period: u64(p.periodSeconds),
    min_idle: i128(toUnits(p.minIdle)),
    ...("maxPayment" in p && {
      max_payment: i128(toUnits(p.maxPayment)),
      max_fee: i128(toUnits(p.maxFee)),
      min_price: i128(toUnits(p.minPrice)),
    }),
  });
export const none = xdr.ScVal.scvVoid();
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));
