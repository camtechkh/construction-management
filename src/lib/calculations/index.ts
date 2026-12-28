import Decimal from "decimal.js";

export type Num = Decimal.Value;
export const D = (v: Num | null | undefined) => new Decimal(v ?? 0);
export const ZERO = new Decimal(0);

export const money = (v: Num) => D(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
export const qty = (v: Num) => D(v).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
export const cost = (v: Num) => D(v).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
export const sum = (values: Num[]) => values.reduce<Decimal>((a, b) => a.plus(b), ZERO);

/** Available = on hand - reserved. */
export const available = (onHand: Num, reserved: Num) => D(onHand).minus(reserved);

/** rate is the number of units of the currency for 1 USD (USD itself is 1). */
export function toBase(amount: Num, currency: string, rate: Num) {
  return currency === "USD" ? money(amount) : money(D(amount).div(rate));
}

export function lineTotal(line: { quantity: Num; unitCost: Num; discount?: Num | null; tax?: Num | null }) {
  return money(D(line.quantity).times(line.unitCost)).minus(D(line.discount)).plus(D(line.tax));
}

export function documentTotals(lines: { quantity: Num; unitCost: Num; discount?: Num | null; tax?: Num | null }[]) {
  const subtotal = sum(lines.map((l) => money(D(l.quantity).times(l.unitCost))));
  const discount = sum(lines.map((l) => D(l.discount)));
  const tax = sum(lines.map((l) => D(l.tax)));
  return { subtotal, discount, tax, total: subtotal.minus(discount).plus(tax) };
}

export type Balance = { onHand: Decimal; value: Decimal };

/** Weighted average cost: what comes in adds its own value, and the average follows. */
export function stockIn(b: Balance, quantity: Num, value: Num) {
  const onHand = b.onHand.plus(quantity);
  const total = b.value.plus(money(value));
  return { onHand, value: total, average: onHand.isZero() ? ZERO : cost(total.div(onHand)) };
}

/**
 * What goes out leaves at the average. The last unit takes the remaining value with it, so
 * the value of an empty shelf is exactly zero and the stock always agrees with the ledger.
 */
export function stockOut(b: Balance, quantity: Num) {
  const onHand = b.onHand.minus(quantity);
  const average = b.onHand.isZero() ? ZERO : b.value.div(b.onHand);
  const out = onHand.isZero() ? b.value : Decimal.min(money(average.times(quantity)), b.value);
  const value = b.value.minus(out);
  return { onHand, value, out, average: onHand.isZero() ? cost(average) : cost(value.div(onHand)) };
}

/** Splits an amount over a number of units to the cent, with the remainder on the first ones. */
export function splitEvenly(total: Num, parts: number): Decimal[] {
  const cents = money(total).times(100);
  const each = cents.div(parts).floor();
  const extra = cents.minus(each.times(parts)).toNumber();
  return Array.from({ length: parts }, (_, i) => each.plus(i < extra ? 1 : 0).div(100));
}

/** Straight-line depreciation for one month, never past the residual value. */
export function monthlyDepreciation(a: { cost: Num; residual: Num; months: number; accumulated: Num }) {
  const base = D(a.cost).minus(a.residual);
  const left = base.minus(a.accumulated);
  if (a.months <= 0 || left.lte(0)) return ZERO;
  return Decimal.min(money(base.div(a.months)), left);
}

export type JournalAmounts = { baseDebit: Num; baseCredit: Num };
export function isBalanced(lines: JournalAmounts[]) {
  const debit = sum(lines.map((l) => l.baseDebit));
  return debit.gt(0) && debit.eq(sum(lines.map((l) => l.baseCredit)));
}
