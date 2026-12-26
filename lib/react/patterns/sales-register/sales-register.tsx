import { createFormat, formatShortcut, messageOf } from "@handijitcom/app-kit";
import type { KeyBinding } from "@handijitcom/app-kit";
import type { Kurus, Price4, Qty4 } from "@handijitcom/decimal";
import {
  Alert,
  ConfirmDialog,
  IconButton,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";
import { Dash, Plus, UpcScan, X } from "react-bootstrap-icons";

import {
  currentPlatform,
  useScreenShortcuts,
  useShortcuts,
} from "../../keymap/use-shortcuts";
import { ContentCard, TableCard } from "../../layout/content-card";
import { useAppKit } from "../../provider/app-kit-provider";
import { useReadOnly } from "../../read-only/read-only-provider";
import { WriteButton } from "../../read-only/write-button";
import { useWorking } from "../../working/use-working";
import { PatternState } from "../pattern-state";
import { useOnePress } from "./use-one-press";
import { useScanFocus } from "./use-scan-focus";

/** A line of the sale. The engine prices it; the register only shows it. */
type SaleLine = {
  id: string;
  name: string;
  /** A second line: the barcode, the lot, a discount. */
  detail?: string;
  quantity: Qty4;
  /** 7.16: the quantity is what it is (one ring, one coded box): no − and +, by button or key. */
  isQuantityFixed?: boolean;
  /** The unit's decimals (0 a piece, 3 a kilogram). */
  unitDecimals: number;
  unit?: string;
  unitPrice: Price4;
  total: Kurus;
};

/** A row of the totals ("Ara toplam", "KDV", "Genel toplam"). */
type SaleTotal = { label: string; amount: Kurus; isGrand?: boolean };

/** A way to pay, with its function key. */
type SalePayment = {
  id: string;
  label: string;
  /** "F8", "F9" …: it works wherever the focus is while the register is on the screen. */
  shortcut?: string;
  /**
   * Takes the payment, or opens the dialog that does. 8.1.1: one that goes on after it returns
   * answers its promise, and no payment is taken until it is over.
   */
  onPay: () => void | Promise<void>;
  isDisabled?: boolean;
};

type SalesRegisterProps = {
  lines: readonly SaleLine[];
  totals: readonly SaleTotal[];
  /** The sale's currency (`@handijitcom/tr-codes`). Default TRY. */
  currency?: string;
  /**
   * A scanned barcode or typed text (Enter). Answers whether a product was found; a miss is said
   * on screen at once (the program may beep).
   */
  onScan: (text: string) => boolean | Promise<boolean>;
  /** A line's quantity changed (+ and − by one unit, or the line's own field). */
  onQuantityChange: (lineId: string, quantity: Qty4) => void;
  onRemove: (lineId: string) => void;
  /**
   * 7.16: opens a line (its price, its discount): the line's name is a button, and Enter in the
   * empty scan bar opens the chosen line.
   */
  onLineOpen?: (lineId: string) => void;
  /** Empties the sale, after the user agrees. */
  onClear?: () => void;
  /** The first is the screen's primary button, the others stand beside it as secondary ones. */
  payments: readonly SalePayment[];
  /** The customer box (a picker, "Perakende"). */
  customer?: ReactNode;
  /** The screen's own buttons (hold the sale, a discount). */
  actions?: ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
};

/** One unit of a `Qty4`. */
const ONE = 10_000;

/** The register's keys (the payments add their own function keys). */
const SALES_KEYS: readonly KeyBinding[] = [
  {
    id: "sales.scan",
    shortcut: "F2",
    label: "Barkod alanına git",
    group: "Hızlı satış",
    scope: "sales",
  },
  {
    id: "sales.select",
    shortcut: "ArrowDown",
    label: "Satır seç (↑ ↓)",
    group: "Hızlı satış",
    scope: "sales",
  },
  {
    id: "sales.open",
    shortcut: "Enter",
    label: "Seçili satırı aç (alan boşken)",
    group: "Hızlı satış",
    scope: "sales",
  },
  {
    id: "sales.increase",
    shortcut: "+",
    label: "Seçili satırı bir artır (alan boşken)",
    group: "Hızlı satış",
    scope: "sales",
  },
  {
    id: "sales.decrease",
    shortcut: "-",
    label: "Seçili satırı bir azalt (alan boşken)",
    group: "Hızlı satış",
    scope: "sales",
  },
  {
    id: "sales.remove",
    shortcut: "Delete",
    label: "Seçili satırı sil (alan boşken)",
    group: "Hızlı satış",
    scope: "sales",
  },
  {
    id: "sales.clear",
    shortcut: "Mod+Backspace",
    label: "Satışı temizle",
    group: "Hızlı satış",
    scope: "sales",
  },
];

/**
 * The `satis` pattern: the scan bar that keeps the focus and gets it back after a payment, a
 * dialog or a notice, the sale's lines (↑ ↓ choose one, +
 * and − change it by one unit, Enter opens it, Delete removes it, all from the empty scan bar),
 * the totals the
 * engine computed and the payments on their function keys. A barcode that finds nothing is said
 * at once, in red and to a screen reader. The register computes no money: lines and totals come
 * priced. While the program is read-only, nothing here changes the sale.
 */
const SalesRegister = ({
  lines,
  totals,
  currency = "TRY",
  onScan,
  onQuantityChange,
  onRemove,
  onLineOpen,
  onClear,
  payments,
  customer,
  actions,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: SalesRegisterProps): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.sales;
  const isReadOnly = useReadOnly() !== null;
  const format = useMemo(
    () => createFormat({ locale, currency }),
    [locale, currency]
  );
  const scanRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [miss, setMiss] = useState<string | null>(null);
  const [isClearing, setClearing] = useState(false);
  const selectedIndex = lines.findIndex((line) => line.id === selected);
  const current = selectedIndex === -1 ? lines.at(-1) : lines[selectedIndex];
  const platform = currentPlatform();

  const isDrawn = !isLoading && error === null;
  const giveBackFocus = useScanFocus(scanRef, isDrawn);

  const focusScan = (): void => {
    scanRef.current?.focus();
  };

  const takeOnce = useOnePress(giveBackFocus);
  const { isWorking, start } = useWorking();
  const pay = ({ id, onPay }: SalePayment): void =>
    takeOnce(() => start(id, onPay));

  const onShortcut = useShortcuts([
    {
      shortcut: "Mod+Backspace",
      run: () => setClearing(true),
      isEnabled: !isReadOnly && onClear !== undefined && lines.length > 0,
    },
  ]);
  useScreenShortcuts([
    { shortcut: "F2", run: focusScan, isEnabled: isDrawn },
    ...payments
      .filter((payment) => payment.shortcut !== undefined)
      .map((payment) => ({
        shortcut: payment.shortcut as string,
        run: () => pay(payment),
        isEnabled:
          isDrawn &&
          !isReadOnly &&
          payment.isDisabled !== true &&
          lines.length > 0,
      })),
  ]);

  const onScanKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    const field = event.currentTarget;
    const isEmpty = field.value === "";
    const choose = (index: number): void => {
      const line = lines[Math.max(0, Math.min(index, lines.length - 1))];
      if (line !== undefined) setSelected(line.id);
    };
    const position = selectedIndex === -1 ? lines.length - 1 : selectedIndex;
    const text = field.value.trim();
    if (event.key === "Enter" && text !== "") {
      event.preventDefault();
      field.value = "";
      setMiss(null);
      void Promise.resolve()
        .then(() => onScan(text))
        .then(
          (found) => {
            if (!found) setMiss(words.notFound(text));
            else setSelected(null);
          },
          (cause: unknown) => {
            setMiss(messageOf(cause));
          }
        );
      return;
    }
    const counted =
      isEmpty && current?.isQuantityFixed !== true ? current : undefined;
    const actionsByKey: Record<string, (() => void) | undefined> = {
      ArrowDown: () => choose(position + 1),
      ArrowUp: () => choose(position - 1),
      "+":
        counted !== undefined
          ? () => onQuantityChange(counted.id, (counted.quantity + ONE) as Qty4)
          : undefined,
      "-":
        counted !== undefined && counted.quantity > ONE
          ? () => onQuantityChange(counted.id, (counted.quantity - ONE) as Qty4)
          : undefined,
      Enter:
        // Enter held on a payment's button goes on here: it opens nothing.
        isEmpty &&
        !event.repeat &&
        current !== undefined &&
        onLineOpen !== undefined
          ? () => onLineOpen(current.id)
          : undefined,
      Delete:
        isEmpty && current !== undefined
          ? () => onRemove(current.id)
          : undefined,
      Escape: () => {
        field.value = "";
        setMiss(null);
      },
    };
    const action = actionsByKey[event.key];
    if (action === undefined) return;
    event.preventDefault();
    action();
  };

  const totalOf = (amount: Kurus): string => format.formatMoney(amount);

  const scan = (
    <div className="hd-sales__bar">
      <div className="hd-sales__scan">
        <UpcScan aria-hidden="true" />
        <input
          ref={scanRef}
          className="hd-sales__input"
          // A reader's hidden characters (a karekod's GS) reach `useBarcodeScanner` here.
          data-scan-field=""
          aria-label={words.scan}
          placeholder={words.scan}
          autoComplete="off"
          disabled={isReadOnly}
          onKeyDown={onScanKeyDown}
        />
        <kbd className="hd-sales__key">F2</kbd>
      </div>
      {miss !== null && <Alert tone="danger">{miss}</Alert>}
    </div>
  );

  return (
    <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
      <div className="hd-sales" data-testid={testId} onKeyDown={onShortcut}>
        <div className="hd-sales__main">
          <TableCard toolbar={scan}>
            {lines.length === 0 ? (
              <div className="hd-sales__empty">
                <strong>{words.empty}</strong>
                <span>{words.emptyDescription}</span>
              </div>
            ) : (
              <table className="hd-sales__lines" aria-label={words.lines}>
                <thead>
                  <tr>
                    <th scope="col">{words.product}</th>
                    <th scope="col" className="hd-sales__number">
                      {words.quantity}
                    </th>
                    <th scope="col" className="hd-sales__number">
                      {words.price}
                    </th>
                    <th scope="col" className="hd-sales__number">
                      {words.total}
                    </th>
                    <th scope="col">
                      <span className="hd-visually-hidden">{words.remove}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => (
                    <tr
                      key={line.id}
                      aria-current={line.id === current?.id || undefined}
                      data-selected={line.id === current?.id || undefined}
                      onClick={() => {
                        setSelected(line.id);
                      }}
                    >
                      <td>
                        {onLineOpen === undefined ? (
                          <strong>{line.name}</strong>
                        ) : (
                          <button
                            type="button"
                            className="hd-sales__open"
                            onClick={() => onLineOpen(line.id)}
                          >
                            <strong>{line.name}</strong>
                          </button>
                        )}
                        {line.detail !== undefined && (
                          <span className="hd-sales__detail">
                            {line.detail}
                          </span>
                        )}
                      </td>
                      <td className="hd-sales__number">
                        <span className="hd-sales__quantity">
                          {line.isQuantityFixed !== true && (
                            <IconButton
                              icon={<Dash aria-hidden="true" />}
                              label={`${words.decrease}: ${line.name}`}
                              size="sm"
                              disabled={isReadOnly || line.quantity <= ONE}
                              onClick={() =>
                                onQuantityChange(
                                  line.id,
                                  (line.quantity - ONE) as Qty4
                                )
                              }
                            />
                          )}
                          {format.formatQuantity(
                            line.quantity,
                            line.unitDecimals,
                            line.unit
                          )}
                          {line.isQuantityFixed !== true && (
                            <IconButton
                              icon={<Plus aria-hidden="true" />}
                              label={`${words.increase}: ${line.name}`}
                              size="sm"
                              disabled={isReadOnly}
                              onClick={() =>
                                onQuantityChange(
                                  line.id,
                                  (line.quantity + ONE) as Qty4
                                )
                              }
                            />
                          )}
                        </span>
                      </td>
                      <td className="hd-sales__number">
                        {format.formatPrice(line.unitPrice)}
                      </td>
                      <td className="hd-sales__number">
                        {totalOf(line.total)}
                      </td>
                      <td>
                        <IconButton
                          icon={<X aria-hidden="true" />}
                          label={`${words.remove}: ${line.name}`}
                          size="sm"
                          disabled={isReadOnly}
                          onClick={() => {
                            onRemove(line.id);
                            focusScan();
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TableCard>
        </div>
        <aside className="hd-sales__side">
          <ContentCard>
            {customer}
            <dl className="hd-sales__totals" aria-label={words.totals}>
              {totals.map((total) => (
                <div
                  key={total.label}
                  className="hd-sales__total"
                  data-grand={total.isGrand === true || undefined}
                >
                  <dt>{total.label}</dt>
                  <dd>{totalOf(total.amount)}</dd>
                </div>
              ))}
            </dl>
            <div
              className="hd-sales__payments"
              role="group"
              aria-label={words.payments}
            >
              {payments.map((payment, index) => (
                <WriteButton
                  type="button"
                  key={payment.id}
                  // One primary to a view (TASARIM section 8): the first way to pay.
                  variant={
                    index === 0 ? UIVariant.PRIMARY : UIVariant.SECONDARY
                  }
                  disabled={payment.isDisabled === true || lines.length === 0}
                  isLoading={isWorking(payment.id)}
                  onClick={() => pay(payment)}
                >
                  {payment.label}
                  {payment.shortcut !== undefined && (
                    <kbd className="hd-sales__key">
                      {formatShortcut(payment.shortcut, platform)}
                    </kbd>
                  )}
                </WriteButton>
              ))}
            </div>
            {actions}
            {onClear !== undefined && (
              <WriteButton
                type="button"
                variant={UIVariant.GHOST}
                size={UISize.SMALL}
                disabled={lines.length === 0}
                onClick={() => setClearing(true)}
              >
                {words.clear}
              </WriteButton>
            )}
          </ContentCard>
        </aside>
        <ConfirmDialog
          isOpen={isClearing}
          onClose={() => {
            setClearing(false);
            focusScan();
          }}
          onConfirm={() => {
            setClearing(false);
            onClear?.();
            focusScan();
          }}
          title={words.clearConfirm}
          confirmLabel={words.clear}
          variant="destructive"
        />
      </div>
    </PatternState>
  );
};

export type { SaleLine, SalePayment, SalesRegisterProps, SaleTotal };
export { SALES_KEYS, SalesRegister };
