import { Input, textCell } from "@handijitcom/ui";
import type { DataTableColumn, FieldChildProps } from "@handijitcom/ui";
import { useId, useState } from "react";
import type { ReactElement } from "react";

import { discountText, parseDiscount } from "@handijitcom/app-kit";
import type { Discount } from "@handijitcom/app-kit";
import { useAppKit } from "../provider/app-kit-provider";

type DiscountFieldProps = Partial<FieldChildProps> & {
  value: Discount | null;
  /** Every change of what the text means; null while it is blank or cannot be read. */
  onChange: (discount: Discount | null) => void;
  /** The accessible name of a field without a `Field` around it. */
  label?: string;
  placeholder?: string;
  isReadOnly?: boolean;
  testId?: string;
};

/**
 * A discount typed as it is said (8.32): "250" is an amount, "%10" a share. A text that is neither
 * stays with the reason under it, and the form around it does not save (`useUnreadableCheck`).
 */
const DiscountField = ({
  value,
  onChange,
  label,
  isReadOnly = false,
  testId,
  "aria-describedby": describedBy,
  "aria-invalid": isInvalid = false,
  ...control
}: DiscountFieldProps): ReactElement => {
  const words = useAppKit().labels.templates.discount;
  const problemId = useId();
  /** The text while it is typed, with what it means: another value from outside takes its place. */
  const [draft, setDraft] = useState<{ text: string; means: string } | null>(
    null
  );
  const [hasLeft, setLeft] = useState(false);
  const isTyped = draft !== null && draft.means === discountText(value);
  const text = isTyped ? draft.text : discountText(value);
  const read = parseDiscount(text, words);
  const problem = hasLeft && "error" in read ? read.error : null;
  return (
    <div className="hd-discount">
      <Input
        {...control}
        aria-label={label}
        aria-invalid={isInvalid || problem !== null || undefined}
        aria-describedby={
          [describedBy, problem === null ? undefined : problemId]
            .filter((id) => id !== undefined)
            .join(" ") || undefined
        }
        data-ui-unreadable={problem === null ? undefined : ""}
        autoComplete="off"
        value={text}
        readOnly={isReadOnly}
        onFocus={(event) => event.target.select()}
        onChange={({ target }) => {
          const next = parseDiscount(target.value, words);
          const discount = "error" in next ? null : next.value;
          setLeft(false);
          setDraft({ text: target.value, means: discountText(discount) });
          onChange(discount);
        }}
        onBlur={() => {
          setLeft(true);
          // At rest it reads as it is written everywhere: "250" is "250,00".
          if (!("error" in read)) setDraft(null);
        }}
        data-testid={testId}
      />
      {problem !== null && (
        <span id={problemId} className="hd-discount__problem" role="alert">
          {problem}
        </span>
      )}
    </div>
  );
};

type DiscountCellOptions<Row> = {
  value: (row: Row) => Discount | null;
  /** Saves it; a sentence (it is past the total) keeps the cell open and is said beside it. */
  onSave: (
    row: Row,
    discount: Discount | null
  ) =>
    | string
    | null
    | undefined
    | void
    | Promise<string | null | undefined | void>;
  /** The row with the discount in it, for a new row. */
  set?: (row: Row, discount: Discount | null) => Row;
  /** A row whose discount is closed (an invoiced job). */
  canEdit?: (row: Row) => boolean;
  placeholder?: string;
};

/** The `edit` of a `DataTable` column a discount is typed in, in place (8.32). */
const discountCell = <Row,>({
  value,
  onSave,
  set,
  ...options
}: DiscountCellOptions<Row>): NonNullable<DataTableColumn<Row>["edit"]> =>
  textCell<Row>({
    ...options,
    value: (row) => discountText(value(row)),
    onSave: (row, text) => {
      const read = parseDiscount(text);
      return "error" in read ? read.error : onSave(row, read.value);
    },
    ...(set === undefined
      ? {}
      : {
          set: (row: Row, text: string): Row => {
            const read = parseDiscount(text);
            return "error" in read ? row : set(row, read.value);
          },
        }),
  });

export type { DiscountCellOptions, DiscountFieldProps };
export { discountCell, DiscountField };
