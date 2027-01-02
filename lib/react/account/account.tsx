import {
  DEFAULT_LABELS,
  debtParts,
  EVERY_DAY,
  failureText,
  formatMoney,
} from "@handijitcom/app-kit";
import type { Period } from "@handijitcom/app-kit";
import { daysBetween } from "@handijitcom/date";
import { asKurus } from "@handijitcom/decimal";
import {
  Button,
  DataTable,
  Field,
  formatDate,
  MoneyInput,
  ReadOnlyValue,
  Spinner,
  StatusBadge,
  UISize,
  UIVariant,
  formatPhone,
} from "@handijitcom/ui";
import type { DataTableColumn, StatusTone } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { ContentCard, TableCard } from "../layout/content-card";
import { WriteButton } from "../read-only/write-button";
import { WriteFormDialog } from "../read-only/write-form-dialog";
import { PatternState } from "../patterns/pattern-state";
import { Choice } from "../fields/choice";
import { PeriodPicker } from "../fields/period-picker";
import { CellText } from "../table/cell-text";
import { useFormQuestion } from "../accept/accept-question-host";
import { isBeingCorrected } from "../accept/use-accept-question";
import { useAppKit } from "../provider/app-kit-provider";
import { useWorking } from "../working/use-working";
import { methodsOf } from "./payment-methods";
import type {
  BankOption,
  PaymentMethod,
  PaymentMethodOption,
} from "./payment-methods";

/**
 * A customer's account, the cari kart (4.2, UX.md item 8, ux/oto-servis.md §1.2): its state, its
 * statement, the collection and the side card of a record that belongs to the customer. Amounts
 * are kuruş integers, dates ISO days; the program computes them (the domain packages own the
 * ledger), these parts only show them by the order rules of TASARIM §6.
 */

/** Where a customer's account stands. */
type AccountBalance = {
  /** Kuruş: above 0 the customer owes, below 0 the business owes the customer, 0 closed. */
  balance: number;
  /** The oldest open debt's due date (ISO day): past it, the debt is overdue (red). */
  dueDate?: string | null;
  /**
   * What is past its payment day (domain-party's `overdueAmount`): that part alone is red, with its
   * days. Left out, a late debt is red as a whole.
   */
  overdueAmount?: number;
  /** Today (ISO day), to judge a due date. */
  today: string;
  /** The account's currency code; default "TRY". The amounts are in its minor unit. */
  currency?: string;
  /** The debt's split ("Atölyede devam eden işler", "Teslim edilmiş"). */
  parts?: readonly { label: string; amount: number }[];
};

type AccountStatus = { label: string; tone: StatusTone };

/** `late`: the late part of a debt that is not late as a whole, on a line of its own in red. */
type AccountLines = AccountStatus & { late?: string };

type AccountWords = ReturnType<
  typeof useAppKit
>["labels"]["templates"]["account"];

/** The lira, the currency of an account that names none. */
const LIRA = "TRY";

/** An amount of the account in its currency. */
const moneyOf = (amount: number, currency = LIRA): string =>
  formatMoney(asKurus(amount), currency);

/**
 * A balance in words (TASARIM §9 "Bakiye borç mu?"): "1.200,00 TL borçlu",
 * "50,00 USD alacaklı" or "–"; never a signed amount. `currency` is the account's code, default the lira.
 */
const formatBalance = (
  kurus: number,
  words: Pick<AccountWords, "owes" | "inCredit" | "settled"> = DEFAULT_LABELS
    .templates.account,
  currency: string = LIRA
): string => {
  if (kurus > 0) return words.owes(moneyOf(kurus, currency));
  if (kurus < 0) return words.inCredit(moneyOf(-kurus, currency));
  return words.settled;
};

/** As long as "100.000,00 TL": from here a balance may put its word under the amount. */
const LONG_AMOUNT = 13;

/** A balance in a column beside two more amounts; the amount itself stays on one line. */
const balanceCell = (
  kurus: number,
  words: AccountWords,
  currency: string
): ReactNode => {
  const text = formatBalance(kurus, words, currency);
  const amount = moneyOf(Math.abs(kurus), currency);
  const at = text.indexOf(amount);
  if (amount.length < LONG_AMOUNT || at === -1) return text;
  return (
    <span className="hd-cell-text">
      {text.slice(0, at)}
      <span className="hd-cell-text--code">{amount}</span>
      {text.slice(at + amount.length)}
    </span>
  );
};

const linesOf = (
  { balance, dueDate, overdueAmount, today, currency }: AccountBalance,
  words: AccountWords
): AccountLines => {
  if (balance === 0) return { label: words.closed, tone: "success" };
  const label = formatBalance(balance, words, currency);
  if (balance < 0) return { label, tone: "info" };
  const overdueDays =
    dueDate === undefined || dueDate === null ? 0 : daysBetween(dueDate, today);
  const { late, lateness, owed } = debtParts(
    { balance, overdueAmount, overdueDays, currency },
    words
  );
  if (lateness === "none") return { label: owed, tone: "warning" };
  if (overdueAmount === undefined) return { label, tone: "danger" };
  return late === null
    ? { label: owed, tone: "danger" }
    : { label: owed, tone: "warning", late };
};

/**
 * The account's state for a `RecordPage` `status`: "X TL borçlu" amber when due later, "X TL
 * borç · 2 gün gecikti" red when late; of a debt late in part the whole sentence amber, "X TL borç,
 * gecikmiş Y TL (2 gün)"; "X TL alacaklı"; "Borç yok" green.
 */
const useAccountStatus = (balance: AccountBalance): AccountStatus => {
  const { label, late, tone } = linesOf(
    balance,
    useAppKit().labels.templates.account
  );
  return { label: late === undefined ? label : `${label}, ${late}`, tone };
};

/**
 * The state line (its one badge, the late part and the due date as text beside it) and the debt's
 * split: for a record's `meta` or a card.
 */
const AccountState = ({
  balance,
  testId,
}: {
  balance: AccountBalance;
  testId?: string;
}): ReactElement => {
  const words = useAppKit().labels.templates.account;
  const status = linesOf(balance, words);
  return (
    <span className="hd-account" data-testid={testId}>
      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      {status.late !== undefined && (
        <span className="hd-account__due" data-tone="danger">
          {status.late}
        </span>
      )}
      {balance.balance > 0 &&
        balance.dueDate !== undefined &&
        balance.dueDate !== null && (
          <span className="hd-account__due" data-tone={status.tone}>
            {words.due(formatDate(balance.dueDate))}
          </span>
        )}
      {(balance.parts ?? []).map((part) => (
        <span key={part.label} className="hd-account__part">
          {part.label}:{" "}
          <span className="hd-account__amount" data-qa-kind="money">
            {moneyOf(part.amount, balance.currency)}
          </span>
        </span>
      ))}
    </span>
  );
};

/** One movement of the statement. */
type StatementRow = {
  id: string;
  /** ISO day. */
  date: string;
  /**
   * The movement's document (work order, invoice, collection, "Devir"); it opens that record. One
   * that answers a promise (8.25.2: a receipt printed) is at work until then.
   */
  document: { label: string; onOpen?: () => void | Promise<void> };
  /**
   * 8.32: what the movement is, in words ("İş emri", "Fatura", "Tahsilat", "İade", "Devir").
   * `document.label` is then its number alone, empty for one without a number.
   */
  type?: string;
  /** 8.32: the record the movement is about (a plate, a room, a member); it may open its page. */
  about?: { label: string; onOpen?: () => void } | null;
  /** 8.32: what was done, in one line; how the money came for a collection. */
  description?: string | null;
  /** Kuruş added to the debt. */
  debit: number;
  /** Kuruş paid; the column writes what was paid below zero ("-1.000,00 TL"). */
  credit: number;
  /** Kuruş the customer owes after this movement. */
  balance: number;
};

type StatementRange = { from: string; to: string };

type StatementTableProps<Range extends Period = StatementRange> = {
  /**
   * The movements in the order they happened, as the ledger gives them and the paper prints them;
   * the screen shows the newest first (8.34).
   */
  rows: readonly StatementRow[];
  /**
   * What was owed before the range (8.25), signed like a row's `balance`: the last row, under the
   * oldest movement. Without it that movement's balance has no beginning on the screen.
   */
  opening?: number;
  /**
   * The days shown, and what the user changes them to. 8.32: left out, every movement there is,
   * which is how a statement opens (`useState<Period>()`). One that opens with two days keeps two
   * days: it offers neither "Tümü" nor an open end.
   */
  range?: Range | undefined;
  onRangeChange: (range: Range) => void;
  /**
   * "Hesap dökümünü yazdır": always visible (TASARIM §6), for the chosen range. One that
   * answers a promise (8.25.2) has its button at work until then, as `onExport`'s.
   */
  onPrint: (range: Range) => void | Promise<void>;
  /** "Excel'e aktar", for the chosen range. */
  onExport?: (range: Range) => void | Promise<void>;
  /** The account's currency code; default "TRY". The rows' amounts are in its minor unit. */
  currency?: string;
  /**
   * The account is a supplier's (8.20): the columns read "Ödenen", "Alacak", "Bakiye" (what was paid
   * to them, what they billed), as their printed statement does.
   */
  isSupplier?: boolean;
  /** 8.32: the heading of the rows' `about` ("Plaka", "Oda"); default "İlgili kayıt". */
  aboutLabel?: string;
  title?: string;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyText?: string;
  /** What the range adds up to, under the rows ("Dönem sonu 1.200,00 TL borçlu"). */
  footer?: ReactNode;
  testId?: string;
};

/** The id of the row of what was owed before the range: no movement, so no day and no document. */
const CARRIED = "hd-carried";

/** Past this many rows only those in sight are drawn: a year of a busy account is thousands. */
const VIRTUAL_FROM = 200;

/** The height of such a row (px), the same for each: three lines of text and the cell's padding. */
const VIRTUAL_ROW = 76;

/**
 * The account statement (UX.md item 8, "Hesap" tab), the newest first: one row per movement (date, type, number, the
 * record it is about, description, amount, paid, balance; a column no row fills is not drawn),
 * each row opening its document; the range and a visible Yazdır and Excel
 * above it, all one card (TASARIM §6). In a record's tab give the tab `frame: "cards"`.
 */
const StatementTable = <Range extends Period = StatementRange>({
  rows: movements,
  opening = 0,
  range,
  onRangeChange,
  onPrint,
  onExport,
  currency = LIRA,
  isSupplier = false,
  aboutLabel,
  title,
  isLoading = false,
  error = null,
  onRetry,
  emptyText,
  footer,
  testId,
}: StatementTableProps<Range>): ReactElement => {
  const days: Period = range ?? EVERY_DAY;
  // As it opened: the two days a user chooses later do not take "Tümü" away.
  const [hasEveryDay] = useState(days.from === null || days.to === null);
  const words = useAppKit().labels.templates.account;
  // Rows that say what they are read as the printed statement does: type, number, amount.
  // Without a row it draws the headings its rows will have.
  const isTyped =
    movements.length === 0 || movements.some(({ type }) => type !== undefined);
  const { debit, credit, balance } = isSupplier
    ? words.supplier
    : isTyped
      ? words.typed
      : words;
  /** What was paid is below zero, on whichever side of the account it is written. */
  const signed = (amount: number, isPaid: boolean): string =>
    amount === 0 ? "" : moneyOf(isPaid ? -amount : amount, currency);
  const isFilled = (text: string | null | undefined): boolean =>
    (text ?? "") !== "";
  const rows: readonly StatementRow[] = [
    ...movements.toReversed(),
    ...(opening === 0
      ? []
      : [
          {
            id: CARRIED,
            date: "",
            document: { label: isTyped ? "" : words.carried },
            ...(isTyped ? { type: words.carried } : {}),
            debit: 0,
            credit: 0,
            balance: opening,
          },
        ]),
  ];
  const isVirtualized = rows.length > VIRTUAL_FROM;
  const { isWorking, start } = useWorking();
  const open = ({ id, document: { onOpen } }: StatementRow): void => {
    if (onOpen !== undefined) void start(id, onOpen);
  };
  const columns: DataTableColumn<StatementRow>[] = [
    {
      key: "date",
      label: words.date,
      isAlwaysVisible: true,
      render: (row) => (row.id === CARRIED ? "" : formatDate(row.date)),
    },
    ...(isTyped
      ? [
          {
            key: "type",
            label: words.type,
            isAlwaysVisible: true,
            render: (row: StatementRow) => (
              <CellText isClamped={isVirtualized} text={row.type} />
            ),
          },
        ]
      : []),
    {
      key: "document",
      label: isTyped ? words.number : words.document,
      isAlwaysVisible: true,
      render: (row) =>
        row.document.onOpen === undefined || row.document.label === "" ? (
          <CellText isClamped={isVirtualized} text={row.document.label} />
        ) : (
          <span
            className="hd-statement__document"
            aria-busy={isWorking(row.id) || undefined}
          >
            <CellText
              isClamped={isVirtualized}
              text={row.document.label}
              onOpen={() => open(row)}
            />
            {isWorking(row.id) && <Spinner size="sm" label="" />}
          </span>
        ),
    },
    ...(movements.some(({ about }) => isFilled(about?.label))
      ? [
          {
            key: "about",
            label: aboutLabel ?? words.about,
            isAlwaysVisible: true,
            // A movement about no record of its own is an empty cell, as its amounts are.
            render: ({ about }: StatementRow) => (
              <CellText
                isClamped={isVirtualized}
                text={about?.label}
                onOpen={about?.onOpen}
              />
            ),
          },
        ]
      : []),
    ...(movements.some(({ description }) => isFilled(description))
      ? [
          {
            key: "description",
            label: words.description,
            isAlwaysVisible: true,
            // A long one takes a second line: the amounts beside it stay in sight.
            render: ({ description }: StatementRow) =>
              isFilled(description) ? (
                <span className="hd-statement__text">
                  <CellText isClamped={isVirtualized} text={description} />
                </span>
              ) : (
                ""
              ),
          },
        ]
      : []),
    {
      key: "debit",
      label: debit,
      isMoney: true,
      readOnly: "log",
      render: (row) => signed(row.debit, isSupplier),
    },
    {
      key: "credit",
      label: credit,
      isMoney: true,
      readOnly: "log",
      render: (row) => signed(row.credit, !isSupplier),
    },
    {
      key: "balance",
      label: balance,
      readOnly: "computed",
      // Words, not a bare amount ("1.200,00 TL borçlu"): numeric for its place, not money.
      isNumeric: true,
      isAlwaysVisible: true,
      render: (row) => balanceCell(row.balance, words, currency),
    },
  ];
  return (
    <TableCard
      title={title ?? words.statement}
      testId={testId}
      {...(footer === undefined ? {} : { footer })}
      toolbar={
        <>
          <PeriodPicker
            value={days}
            onChange={(next) => onRangeChange(next as Range)}
            hasEveryDay={hasEveryDay}
          />
          <WriteButton
            type="button"
            isWrite={false}
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            onClick={() => onPrint(days as Range)}
          >
            {words.print}
          </WriteButton>
          {onExport !== undefined && (
            <WriteButton
              type="button"
              isWrite={false}
              variant={UIVariant.SECONDARY}
              size={UISize.MEDIUM}
              onClick={() => onExport(days as Range)}
            >
              {words.export}
            </WriteButton>
          )}
        </>
      }
    >
      <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
        <DataTable<StatementRow>
          label={title ?? words.statement}
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.id}
          isVirtualized={isVirtualized}
          {...(isVirtualized ? { rowHeight: VIRTUAL_ROW } : {})}
          onRowActivate={open}
          emptyMessage={
            emptyText ??
            (days.from === null && days.to === null
              ? words.statementNone
              : words.statementEmpty)
          }
        />
      </PatternState>
    </TableCard>
  );
};

type CollectDialogProps<Method extends string = PaymentMethod> = {
  isOpen: boolean;
  onClose: () => void;
  /** The amount offered (kuruş): the current debt. */
  suggested: number;
  /** The ways to pay offered, a program's own with its name; default Nakit, Kart, Havale. */
  methods?: readonly (Method | PaymentMethodOption<Method>)[];
  /**
   * The bank accounts a transfer goes to (7.2): asked for when there are two or more, one alone
   * is taken; without them no bank is asked for.
   */
  banks?: readonly BankOption[];
  /** Records the collection; a thrown error is shown in the dialog, which stays open. */
  onCollect: (payment: {
    amount: number;
    method: Method;
    /** The bank account's id, when the way to pay goes to one. */
    bank?: string;
    /**
     * 8.32: the excess was asked about here and answered with yes: domain-treasury's word for it,
     * so that the write is not asked about the same thing again.
     */
    accept?: string[];
  }) => void | Promise<void>;
  /** 8.32: what the debt is for ("IE000038 · 34 ABC 123"), over the amount. */
  note?: ReactNode;
  /** "Tahsil et · Ahmet Kara". */
  title?: string;
  testId?: string;
};

/** What domain-treasury calls a yes to more money than is owed. */
const OVER_DEBT = "over_debt";

/**
 * "Tahsil et" (UX.md item 8): one 480 dialog, the amount (the debt offered; a part may be paid),
 * the way to pay and a transfer's bank account. Opened from the customer, the work record and the
 * invoice alike. More than the amount offered is asked about before it is written.
 */
const CollectDialog = <Method extends string = PaymentMethod>({
  isOpen,
  onClose,
  suggested,
  methods,
  banks = [],
  onCollect,
  note,
  title,
  testId,
}: CollectDialogProps<Method>): ReactElement => {
  const words = useAppKit().labels.templates.account;
  const options = methodsOf(methods, words);
  const ask = useFormQuestion();
  const [amount, setAmount] = useState<number | null>(
    suggested > 0 ? suggested : null
  );
  const [method, setMethod] = useState<Method>(
    (options[0] as (typeof options)[number]).value
  );
  const [chosenBank, setBank] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [isTouched, setTouched] = useState(false);
  const isMissing = amount === null || amount <= 0;
  const isToBank =
    banks.length > 0 &&
    options.some((option) => option.value === method && option.needsBank);
  const bank = banks.length === 1 ? (banks[0] as BankOption).id : chosenBank;
  const submit = async (): Promise<void> => {
    setTouched(true);
    if (isMissing || (isToBank && bank === null)) return;
    // A zero too many is the usual slip; without a debt there is nothing to compare with.
    const isExcess = suggested > 0 && amount > suggested && ask !== null;
    if (
      isExcess &&
      !(await ask(
        words.collectExcess(moneyOf(suggested, LIRA), moneyOf(amount, LIRA)),
        "amount",
        words.collectExcessConfirm
      ))
    )
      return;
    setSaving(true);
    setProblem(null);
    try {
      await onCollect({
        amount,
        method,
        ...(isToBank && bank !== null ? { bank } : {}),
        ...(isExcess ? { accept: [OVER_DEBT] } : {}),
      });
    } catch (error) {
      if (!isBeingCorrected(error))
        setProblem(failureText(words.collectFailed, error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <WriteFormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={title ?? words.collect}
      submitLabel={words.collect}
      onSubmit={submit}
      isSubmitting={isSaving}
      isDirty={amount !== (suggested > 0 ? suggested : null)}
      error={problem ?? undefined}
      size="compact"
      testId={testId}
    >
      {note !== undefined && <p className="hd-collect__note">{note}</p>}
      <Field
        label={words.amount}
        isRequired
        error={isTouched && isMissing ? words.amountRequired : undefined}
      >
        {(props) => (
          <MoneyInput
            {...props}
            name="amount"
            minorDigits={2}
            currency="TL"
            value={amount}
            onChange={setAmount}
          />
        )}
      </Field>
      <Field label={words.method}>
        {(props) => (
          <Choice<Method>
            {...props}
            label={words.method}
            value={method}
            onChange={setMethod}
            options={options.map(({ value, label }) => ({ value, label }))}
          />
        )}
      </Field>
      {isToBank && banks.length > 1 && (
        <Field
          label={words.bank}
          isRequired
          error={isTouched && bank === null ? words.bankRequired : undefined}
        >
          {(props) => (
            <Choice
              {...props}
              label={words.bank}
              value={bank}
              onChange={setBank}
              options={banks.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
            />
          )}
        </Field>
      )}
    </WriteFormDialog>
  );
};

type CustomerSideCardProps = {
  name: string;
  /** Opens the customer's page (the name and "Müşteriye git"). */
  onOpen: () => void;
  phone?: string | null;
  balance: AccountBalance;
  /** Other records of this one that belong to the customer ("Araç": the plate), each a link. */
  references?: readonly { label: string; value: string; onOpen: () => void }[];
  /** A secondary "Tahsil et" (the page keeps its one primary). */
  onCollect?: () => void;
  /** A heading over the card; none by default (the first line already says "Müşteri"). */
  title?: string;
  testId?: string;
};

/**
 * The customer beside a record of theirs (a work order, an invoice; UX.md item 8): the name as a
 * link, the phone, the current debt in its state's colour, the record's other references, and
 * "Müşteriye git". Put it in `RecordPage`'s `side`.
 */
const CustomerSideCard = ({
  name,
  onOpen,
  phone,
  balance,
  references = [],
  onCollect,
  title,
  testId,
}: CustomerSideCardProps): ReactElement => {
  const words = useAppKit().labels.templates.account;
  const status = linesOf(balance, words);
  return (
    <ContentCard {...(title === undefined ? {} : { title })} testId={testId}>
      <ReadOnlyValue label={words.customer} value={name} onOpen={onOpen} />
      {phone !== undefined && (
        <ReadOnlyValue
          label={words.phone}
          value={phone === null ? null : formatPhone(phone)}
        />
      )}
      <ReadOnlyValue
        label={words.currentDebt}
        value={
          <span className="hd-account__debts">
            <span className="hd-account__debt" data-tone={status.tone}>
              {balance.balance > 0
                ? status.label
                : formatBalance(balance.balance, words, balance.currency)}
            </span>
            {status.late !== undefined && (
              <span className="hd-account__debt" data-tone="danger">
                {status.late}
              </span>
            )}
          </span>
        }
      />
      {references.map((reference) => (
        <ReadOnlyValue
          key={reference.label}
          label={reference.label}
          value={reference.value}
          onOpen={reference.onOpen}
        />
      ))}
      <span className="hd-account__actions">
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.MEDIUM}
          onClick={onOpen}
        >
          {words.goToCustomer}
        </Button>
        {onCollect !== undefined && balance.balance > 0 && (
          <WriteButton
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            onClick={onCollect}
          >
            {words.collect}
          </WriteButton>
        )}
      </span>
    </ContentCard>
  );
};

export type {
  AccountBalance,
  CollectDialogProps,
  CustomerSideCardProps,
  StatementRange,
  StatementRow,
  StatementTableProps,
};
export {
  AccountState,
  formatBalance,
  CollectDialog,
  CustomerSideCard,
  StatementTable,
  useAccountStatus,
};
