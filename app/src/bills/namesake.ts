import type { Payee } from "../../../agent/src/treasury/rules";

const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
/**
 * Somebody already approved with this name and another address. It is how fake bills work: the
 * supplier you know, "with a new account". Accents, spaces, dots and capitals do not hide it.
 */
export const namesake = (name: string, at: { domain: number; wallet: string }, payees: Payee[]): Payee | undefined =>
  plain(name) ? payees.find((p) => plain(p.name) === plain(name) && p.wallet !== at.wallet) : undefined;
