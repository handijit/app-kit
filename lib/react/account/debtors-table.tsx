import { debtParts, formatMoney as formatAmount } from "@handijitcom/app-kit";
import type { Kurus } from "@handijitcom/decimal";
import {
  DataTable,
  formatDate,
  StatusBadge,
  TableCheckbox,
} from "@handijitcom/ui";
import type { DataTableColumn } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { PatternState } from "../patterns/pattern-state";
import { useAppKit } from "../provider/app-kit-provider";
import { CellText } from "../table/cell-text";

/** A customer who owes, as domain-party's `debtors` gives them. */
type DebtorRow = {
  /** The account's id. */
  readonly account: string;
  readonly name: string;
  /** What is owed, in the minor unit of `currency`. */
  readonly balance: number;
  /** The day of the oldest debt still open (ISO day). */
  readonly oldestOpenDate: string | null;
  readonly dueDate: string | null;
  /** Days past the due date; 0 when nothing is overdue. */
  readonly overdueDays: number;
  /** The part of `balance` past its payment day; left out, a late debt is red as a whole. */
  readonly overdueAmount?: number;
  /** The account's unit (`USD`, `HAS-G`); default TL. */
  readonly currency?: string;
};

type DebtorsTableProps = {
  rows: readonly DebtorRow[];
  /** Opens the customer's page. */
  onOpen: (account: string) => void;
  /** Rows ticked for one job over several customers (a letter to each). */
  selection?: {
    readonly selected: ReadonlySet<string>;
    readonly onChange: (selected: ReadonlySet<string>) => void;
  };
  label?: string;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyText?: string;
  testId?: string;
};

/**
 * Borçlular (7.2, UX.md item 8): who owes, how much in words, since when, and how late; an overdue
 * debt in the danger tone with its days, and of one late in part only that part. A row opens the customer. One account per row: a customer
 * with accounts in two units stands twice, each amount with its unit.
 */
const DebtorsTable = ({
  rows,
  onOpen,
  selection,
  label,
  isLoading = false,
  error = null,
  onRetry,
  emptyText,
  testId,
}: DebtorsTableProps): ReactElement => {
  const words = useAppKit().labels.templates.account;
  const name = label ?? words.debtors;
  const day = (value: string | null): string =>
    value === null ? "–" : formatDate(value);
  const isAll =
    selection !== undefined &&
    rows.length > 0 &&
    rows.every((row) => selection.selected.has(row.account));
  const columns: DataTableColumn<DebtorRow>[] = [
    ...(selection === undefined
      ? []
      : [
          {
            key: "select",
            label: (
              <TableCheckbox
                label={words.selectAll}
                checked={isAll}
                isIndeterminate={!isAll && selection.selected.size > 0}
                onChange={() =>
                  selection.onChange(
                    new Set(isAll ? [] : rows.map((row) => row.account))
                  )
                }
              />
            ),
            title: words.selectAll,
            isAlwaysVisible: true,
            render: (row: DebtorRow) => (
              <TableCheckbox
                label={words.selectRow(row.name)}
                checked={selection.selected.has(row.account)}
                onChange={() => {
                  const next = new Set(selection.selected);
                  if (!next.delete(row.account)) next.add(row.account);
                  selection.onChange(next);
                }}
              />
            ),
          } satisfies DataTableColumn<DebtorRow>,
        ]),
    {
      key: "name",
      label: words.customer,
      isAlwaysVisible: true,
      render: (row) => (
        <CellText text={row.name} onOpen={() => onOpen(row.account)} />
      ),
    },
    {
      key: "balance",
      label: words.debit,
      isNumeric: true,
      readOnly: "computed",
      isAlwaysVisible: true,
      render: (row) => {
        const { lateness, owed } = debtParts(row, words);
        if (lateness === "none") return owed;
        // What is overdue in the problem colour (ORTAK §17), the rest as words; the days have a
        // column of their own.
        const amountOf = (amount: number | undefined): string =>
          formatAmount(amount as Kurus, row.currency);
        return lateness === "whole" ? (
          <StatusBadge tone="danger">
            {words.owes(amountOf(row.balance))}
          </StatusBadge>
        ) : (
          <>
            {owed}{" "}
            <StatusBadge tone="danger">
              {words.late(amountOf(row.overdueAmount))}
            </StatusBadge>
          </>
        );
      },
    },
    {
      key: "oldest",
      label: words.oldestDebt,
      render: (row) => day(row.oldestOpenDate),
    },
    { key: "due", label: words.dueDate, render: (row) => day(row.dueDate) },
    {
      key: "late",
      label: words.overdue,
      isNumeric: true,
      readOnly: "computed",
      render: (row) =>
        row.overdueDays > 0 ? (
          <StatusBadge tone="danger">
            {words.overdueDays(row.overdueDays)}
          </StatusBadge>
        ) : (
          "–"
        ),
    },
  ];
  return (
    <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
      <DataTable<DebtorRow>
        label={name}
        columns={columns}
        rows={[...rows]}
        getRowKey={(row) => row.account}
        onRowActivate={(row) => onOpen(row.account)}
        emptyMessage={emptyText ?? words.debtorsEmpty}
        {...(testId === undefined ? {} : { testId })}
      />
    </PatternState>
  );
};

export type { DebtorRow, DebtorsTableProps };
export { DebtorsTable };
