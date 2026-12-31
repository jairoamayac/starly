/**
 * What somebody typed as an amount of dollars. A thousand is 1,200 in English and 1.200 in Spanish,
 * and both have to mean the same here: groups of three digits are thousands, and anything else after
 * the mark is cents. Text that is neither, such as 1,200,50 or 01,200, is not a number, so no field
 * takes it. 1.250 is always a thousand two hundred and fifty, never a dollar and a quarter.
 */
export function amountOf(typed: string): number {
  const x = typed.replace(/[\s$]/g, "");
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(x)) return Number(x.replaceAll(",", ""));
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(x)) return Number(x.replaceAll(".", "").replace(",", "."));
  if (/^0\d+[.,]\d{3}$/.test(x)) return NaN;
  return /^(\d+[.,]?\d*|[.,]\d+)$/.test(x) ? Number(x.replace(",", ".")) : NaN;
}
/**
 * For a field of whole dollars that groups the thousands while somebody types. The cents do not
 * count, but the field has to keep them on screen: without the mark, 1,200.50 would end as 120,050.
 * Deleting a digit of 1,200 leaves 1,20, and there the mark is still the one of the thousands.
 */
export function wholeOf(typed: string, deleting = false): { n: number; keep: boolean } {
  const at = Math.max(typed.lastIndexOf("."), typed.lastIndexOf(",")),
    keep = !deleting && at >= 0 && typed.length - at <= 3;
  return { n: Number((keep ? typed.slice(0, at) : typed).replace(/\D/g, "")) || 0, keep };
}
/** The other way around, to fill a field: 1.005 would read as a thousand and five. */
export const typed = (n: number) => String(n).replace(/\.\d{3}$/, "$&0");
