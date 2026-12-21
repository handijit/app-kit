/** One payment of a document paid in parts: how, and how much (kuruş; null while it is typed). */
type PaymentLine<Method extends string = string> = {
  readonly id: string;
  readonly method: Method;
  readonly amount: number | null;
};

/** Where a document's payments stand against its total; all in kuruş, none below 0. */
type PaymentBalance = {
  /** What the lines add up to. */
  readonly paid: number;
  /** What is still to pay. */
  readonly remaining: number;
  /** What is given back, out of cash only. */
  readonly change: number;
  /** What was paid over the total and cannot be given back (a card's, a transfer's). */
  readonly excess: number;
  /** The lines pay the total: nothing remains and nothing is over but the change. */
  readonly isSettled: boolean;
};

/**
 * The balance of a document paid in several ways: the lines against the total, the change given
 * out of the methods that give it (`changeMethods`, cash), and what is over otherwise.
 */
const paymentBalance = <Method extends string>(
  total: number,
  lines: readonly PaymentLine<Method>[],
  changeMethods: readonly NoInfer<Method>[]
): PaymentBalance => {
  const sum = (counted: readonly PaymentLine<Method>[]): number =>
    counted.reduce((all, line) => all + (line.amount ?? 0), 0);
  const paid = sum(lines);
  const over = Math.max(0, paid - total);
  const change = Math.min(
    over,
    sum(lines.filter((line) => changeMethods.includes(line.method)))
  );
  const remaining = Math.max(0, total - paid);
  const excess = over - change;
  return {
    paid,
    remaining,
    change,
    excess,
    isSettled: remaining === 0 && excess === 0,
  };
};

export type { PaymentBalance, PaymentLine };
export { paymentBalance };
