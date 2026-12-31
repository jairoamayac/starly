/**
 * What somebody typed as an amount of dollars. A thousand is 1,200 in English and 1.200 in Spanish,
 * and both have to mean the same here: groups of three digits are thousands, and anything else after
 * the mark is cents. What cannot be read in only one way is not a number, so no field takes it.
 */
export function amountOf(typed: string): number {
  const x = typed.replace(/[\s$]/g, "");
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(x)) return Number(x.replaceAll(",", ""));
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(x)) return Number(x.replaceAll(".", "").replace(",", "."));
  return /^(\d+[.,]?\d*|[.,]\d+)$/.test(x) ? Number(x.replace(",", ".")) : NaN;
}
/** The other way around, to fill a field: 1.005 would read as a thousand and five. */
export const typed = (n: number) => String(n).replace(/\.\d{3}$/, "$&0");
