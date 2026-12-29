/** What the agent signs for a paid service is what it reviewed. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Networks } from "@stellar/stellar-sdk";
import { signedBy } from "./core.ts";
import { liveTooLong, onlyOffer } from "./x402.ts";

/** Made by the official x402 client on 28 December 2026, for a real purchase on testnet. */
const TREASURY = "CA5QUNCYAIZ6UIEN53XNBVWHNQYY4U4TH6XIYJ2ZIOR365P7L5C22SLB";
const PAYMENT =
  "AAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARucAAAAAAAAAAQAAAAEAAAAAAAAAAAAAAABrMpWtAAAAAAAAAAEAAAAAAAAAGAAAAAAAAAABICLVbgq6ZFFvbmJgTSliMr6GT/37hNWGE+dCPKzgKygAAAAIdHJhbnNmZXIAAAADAAAAEgAAAAE7CjRYAjPqII3u7tDWx2wxjlOTP66MJ1lDo791/19FrQAAABIAAAAAAAAAANCXZN1LdUQ+vMiVKRp/DlauwR83Jf/W9jHoJbiCiKfMAAAACgAAAAAAAAAAAAAAAAAmJaAAAAABAAAAAgAAAAE7CjRYAjPqII3u7tDWx2wxjlOTP66MJ1lDo791/19FrUS0ZeJcD40DAGMKWQAAABAAAAABAAAAAQAAABEAAAABAAAAAgAAAA8AAAAKcHVibGljX2tleQAAAAAADQAAACAjKXLSf26CYld9sAPh8CePP1FXbyE69/G1BYG20e0zAgAAAA8AAAAJc2lnbmF0dXJlAAAAAAAADQAAAEBJzp6CkligPueNJ6Cic0SQG/YYRv6mZ0RanAUrSaIF800I2DSpBlpFqdW6tD3uf0+ThRQapTf4dWWpyIhvKoAEAAAAAAAAAAEgItVuCrpkUW9uYmBNKWIyvoZP/fuE1YYT50I8rOArKAAAAAh0cmFuc2ZlcgAAAAMAAAASAAAAATsKNFgCM+ogje7u0NbHbDGOU5M/rownWUOjv3X/X0WtAAAAEgAAAAAAAAAA0Jdk3Ut1RD68yJUpGn8OVq7BHzcl/9b2MegluIKIp8wAAAAKAAAAAAAAAAAAAAAAACYloAAAAAAAAAABAAAAAAAAAAQAAAAGAAAAASAi1W4KumRRb25iYE0pYjK+hk/9+4TVhhPnQjys4CsoAAAAFAAAAAEAAAAGAAAAAbDspE55t8WuEPt1zFws+tftR+5rM7N62QAw8PXYU5iYAAAAFAAAAAEAAAAHJfwwYGXLubBUYdt47CWYAsuRYFO6Wzq5EbCnLdGoFDkAAAAH92AR6QkXRZ+5PegNCe5b5Qg28Sn7VYUv6y0SX4JlIbkAAAAEAAAAAQAAAADQl2TdS3VEPrzIlSkafw5WrsEfNyX/1vYx6CW4goinzAAAAAFVU0RDAAAAACYFzNOyHT8GgwiyzcOOhwLtCctwM/RiSnrFp7JOe8xeAAAABgAAAAEgItVuCrpkUW9uYmBNKWIyvoZP/fuE1YYT50I8rOArKAAAABAAAAABAAAAAgAAAA8AAAAHQmFsYW5jZQAAAAASAAAAATsKNFgCM+ogje7u0NbHbDGOU5M/rownWUOjv3X/X0WtAAAAAQAAAAYAAAABOwo0WAIz6iCN7u7Q1sdsMY5Tkz+ujCdZQ6O/df9fRa0AAAAUAAAAAQAAAAYAAAABOwo0WAIz6iCN7u7Q1sdsMY5Tkz+ujCdZQ6O/df9fRa0AAAAVRLRl4lwPjQMAAAAAADeBwAAAAHQAAAgcAAAAAAAARoMAAAAA";

test("finds what the treasury signed in a payment from the official x402 client", () => {
  const { nonce, last } = signedBy(TREASURY, PAYMENT, Networks.TESTNET);
  assert.equal(nonce, 4950693913268555011n);
  assert.equal(last, 6490713);
});
test("and nothing when somebody else signed it", () => {
  assert.throws(
    () => signedBy("CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K", PAYMENT, Networks.TESTNET),
    /does not carry/,
  );
});
test("signs only the offer it reviewed, however many the service lists", () => {
  const offer = (scheme: string, amount: string, more = {}) => ({
    scheme,
    network: "stellar:testnet",
    asset: "DOLLAR",
    amount,
    payTo: "G",
    maxTimeoutSeconds: 60,
    extra: {},
    ...more,
  });
  const asked = (...accepts: object[]) =>
    ({ x402Version: 2, resource: { url: "http://x" }, accepts }) as unknown as Parameters<typeof onlyOffer>[0];
  // A cheap offer that the client cannot sign comes first: the real one is the second.
  const got = onlyOffer(asked(offer("upto", "1000"), offer("exact", "10000000"), offer("exact", "5")), "DOLLAR");
  assert.deepEqual(
    got?.accepts.map((o) => [o.scheme, o.amount]),
    [["exact", "10000000"]],
  );
  const odd = onlyOffer(
    asked(
      offer("exact", "1000", { extra: { paymentFlow: "weird" } }),
      offer("exact", "7", { extra: { paymentFlow: "authorization" } }),
    ),
    "DOLLAR",
  );
  assert.equal(odd?.accepts[0].amount, "7");
  assert.equal(
    onlyOffer(
      asked(
        offer("upto", "1"),
        offer("exact", "1", { asset: "OTHER" }),
        offer("exact", "1", { network: "stellar:pubnet" }),
      ),
      "DOLLAR",
    ),
    null,
  );
});
test("refuses signatures that live for hours, or for no time", () => {
  assert.deepEqual([60, 300, 301, 86_400, 0, -1, NaN].map(liveTooLong), [false, false, true, true, true, true, true]);
});
