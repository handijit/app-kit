import { paymentBalance } from "@handijitcom/app-kit";
import type { PaymentLine } from "@handijitcom/app-kit";
import {
  Button,
  formatMoney,
  IconButton,
  MoneyInput,
  Select,
  TotalsList,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement, ReactNode } from "react";
import { XLg } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";
import { methodsOf } from "./payment-methods";
import type {
  BankOption,
  PaymentMethod,
  PaymentMethodOption,
} from "./payment-methods";

/** One way a document is paid, with the bank account it goes to. */
type PaymentRow<Method extends string = PaymentMethod> = PaymentLine<Method> & {
  readonly bank?: string | null;
};

type PaymentLinesProps<Method extends string = PaymentMethod> = {
  /** What is to be paid (kuruş). */
  total: number;
  lines: readonly PaymentRow<Method>[];
  onChange: (lines: readonly PaymentRow<Method>[]) => void;
  /** The ways to pay offered; default Nakit, Kart, Havale. */
  methods?: readonly (Method | PaymentMethodOption<Method>)[];
  /** The bank accounts of a transfer; one alone is taken without asking. */
  banks?: readonly BankOption[];
  /** More of a line's way to pay under it (a customer's own card, a cheque's day). */
  detail?: (
    line: PaymentRow<Method>,
    change: (patch: Partial<PaymentRow<Method>>) => void
  ) => ReactNode;
  testId?: string;
};

/**
 * A document paid in several ways (7.2, "Ödemeyi al"): a row per payment (the way, the bank
 * account of a transfer, the amount), "Ödeme ekle" with what remains, and what is paid, what
 * remains or the change underneath. The balance is `paymentBalance`'s, which the screen asks too:
 * whether it may save, and what goes on the customer's account.
 */
const PaymentLines = <Method extends string = PaymentMethod>({
  total,
  lines,
  onChange,
  methods,
  banks = [],
  detail,
  testId,
}: PaymentLinesProps<Method>): ReactElement => {
  const words = useAppKit().labels.templates.account;
  const prefix = useId();
  const options = methodsOf(methods, words);
  const optionOf = (method: Method) =>
    options.find((option) => option.value === method);
  const balance = paymentBalance(
    total,
    lines,
    options.flatMap((option) => (option.givesChange ? [option.value] : []))
  );
  /** The bank a way to pay starts with: none, or the only one there is. */
  const bankOf = (method: Method): { bank?: string | null } =>
    optionOf(method)?.needsBank === true && banks.length > 0
      ? { bank: banks.length === 1 ? (banks[0] as BankOption).id : null }
      : {};
  const change = (
    line: PaymentRow<Method>,
    patch: Partial<PaymentRow<Method>>
  ): void =>
    onChange(
      lines.map((each) => (each.id === line.id ? { ...each, ...patch } : each))
    );
  const add = (): void => {
    const method = (options[0] as (typeof options)[number]).value;
    let number = lines.length + 1;
    while (lines.some((line) => line.id === `${prefix}${String(number)}`))
      number += 1;
    onChange([
      ...lines,
      {
        id: `${prefix}${String(number)}`,
        method,
        amount: balance.remaining,
        ...bankOf(method),
      },
    ]);
  };
  return (
    <div className="hd-payments" data-testid={testId}>
      {lines.length > 0 && (
        <ul className="hd-payments__lines" aria-label={words.payments}>
          {lines.map((line, index) => {
            const more = detail?.(line, (patch) => change(line, patch));
            return (
              <li key={line.id} className="hd-payments__line">
                <Select<Method>
                  className="hd-payments__method"
                  label={words.paymentMethodOf(index + 1)}
                  options={options.map(({ value, label }) => ({
                    value,
                    label,
                  }))}
                  value={line.method}
                  onChange={(method) => {
                    const { id, amount } = line;
                    onChange(
                      lines.map((each) =>
                        each.id === line.id
                          ? { id, method, amount, ...bankOf(method) }
                          : each
                      )
                    );
                  }}
                />
                {optionOf(line.method)?.needsBank === true &&
                  banks.length > 0 && (
                    <Select
                      className="hd-payments__bank"
                      label={words.bankOf(index + 1)}
                      placeholder={words.bankPlaceholder}
                      options={banks.map(({ id, name }) => ({
                        value: id,
                        label: name,
                      }))}
                      value={line.bank ?? null}
                      onChange={(bank) =>
                        change(line, { bank } as Partial<PaymentRow<Method>>)
                      }
                    />
                  )}
                <span className="hd-payments__amount">
                  <MoneyInput
                    aria-label={words.paymentAmountOf(index + 1)}
                    minorDigits={2}
                    currency="TL"
                    value={line.amount}
                    onChange={(amount) =>
                      change(line, { amount } as Partial<PaymentRow<Method>>)
                    }
                  />
                </span>
                <IconButton
                  icon={<XLg aria-hidden="true" />}
                  label={words.removePayment(index + 1)}
                  onClick={() =>
                    onChange(lines.filter((each) => each.id !== line.id))
                  }
                />
                {more !== undefined && more !== null && (
                  <div className="hd-payments__detail">{more}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Button
        type="button"
        variant={UIVariant.SECONDARY}
        size={UISize.MEDIUM}
        className="hd-payments__add"
        onClick={add}
        disabled={balance.remaining === 0}
        disabledReason={words.nothingRemains}
      >
        {words.addPayment}
      </Button>
      <TotalsList
        items={[
          { term: words.total, description: formatMoney(total) },
          { term: words.paid, description: formatMoney(balance.paid) },
          balance.change > 0
            ? {
                term: words.change,
                description: formatMoney(balance.change),
                isTotal: true,
              }
            : {
                term: words.remaining,
                description: formatMoney(balance.remaining),
                isTotal: true,
              },
        ]}
      />
      {balance.excess > 0 && (
        <p className="hd-payments__error" role="alert">
          {words.overpaid(formatMoney(balance.excess))}
        </p>
      )}
    </div>
  );
};

export type { PaymentLinesProps, PaymentRow };
export { PaymentLines };
