import { useAppKit, WriteButton } from "@handijitcom/app-kit/react";
import { Button, Menu, Modal, UISize, UIVariant } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import type { RefOptions } from "../client";
import type { RefFilters } from "../fields/ref-filters";
import type { FieldDef, AnyRecordDefinition } from "../definition";
import { RecordField } from "../fields/record-field";
import { fieldProblem } from "../fields/values";
import type { RecordTerms } from "../terms";
import { useRecordTexts } from "../texts";

type BulkBarProps = {
  definition: AnyRecordDefinition;
  terms: RecordTerms;
  count: number;
  /** The Trash: the selection can only come back. */
  isTrash: boolean;
  isReadOnly: boolean;
  options?: RefOptions;
  /** 8.21: which records the references offer, by field key (`{ owner: { active: true } }`). */
  refFilters?: RefFilters;
  /** The fields "Alanı güncelle" offers (the definition's `bulk.update`); none hides it. */
  fields: readonly string[];
  onUpdate: (field: string, value: unknown) => Promise<void>;
  /** Print and delete, when the definition and main allow them. */
  onPrint?: () => void;
  /** 8.25.2: the printing is on its way: the button says so and takes no second press. */
  isPrinting?: boolean;
  onRemove?: () => void;
  /** In the Trash: bring the selection back; without it (no remove permission) no button. */
  onRestore?: () => Promise<void>;
  onClear: () => void;
};

/**
 * The bar over a list with a selection: how many are selected, "Alanı güncelle" for the fields
 * the definition opens to bulk change (one field, one value, every selected record), print,
 * delete (undone from its notice), and in the Trash bring back. Escape in the list clears it.
 */
const BulkBar = ({
  definition,
  terms,
  count,
  isTrash,
  isReadOnly,
  options,
  refFilters,
  fields,
  onUpdate,
  onPrint,
  isPrinting = false,
  onRemove,
  onRestore,
  onClear,
}: BulkBarProps): ReactElement => {
  const texts = useRecordTexts();
  const words = texts.bulk;
  const { locale } = useAppKit();
  const shown = count.toLocaleString(locale);
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState<unknown>(null);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [isBusy, setBusy] = useState(false);
  const updatable = isTrash ? [] : fields;
  const field = editing === null ? undefined : definition.fields[editing];
  const label = field === undefined ? "" : terms.label(field.label);

  // Offered only in the dialog, which is open with a field.
  const apply = (): void => {
    const found = fieldProblem(
      field as FieldDef,
      label,
      value,
      texts.validation,
      terms.label
    );
    if (found !== null) {
      setProblem(found);
      return;
    }
    setBusy(true);
    onUpdate(editing as string, value)
      .then(() => setEditing(null))
      .catch(() => undefined)
      .finally(() => setBusy(false));
  };

  return (
    <div className="hd-record-bulk" role="toolbar" aria-label={words.label}>
      <span className="hd-record-bulk__count" aria-live="polite">
        {words.selected(shown)}
      </span>
      {updatable.length > 0 && (
        <Menu
          label={words.update}
          trigger={
            <WriteButton
              type="button"
              variant={UIVariant.SECONDARY}
              size={UISize.SMALL}
            >
              {words.update}
            </WriteButton>
          }
          items={updatable.map((key) => ({
            id: String(key),
            label: terms.label((definition.fields[key] as FieldDef).label),
            onSelect: () => {
              const chosen = definition.fields[key];
              setEditing(String(key));
              setValue(chosen?.kind === "boolean" ? false : null);
              setProblem(undefined);
            },
          }))}
        />
      )}
      {onPrint !== undefined && !isTrash && (
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.SMALL}
          isLoading={isPrinting}
          onClick={onPrint}
        >
          {words.print}
        </Button>
      )}
      {onRemove !== undefined && !isTrash && (
        <WriteButton
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.SMALL}
          onClick={onRemove}
        >
          {words.remove}
        </WriteButton>
      )}
      {isTrash && onRestore !== undefined && (
        <WriteButton
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.SMALL}
          onClick={onRestore}
        >
          {texts.form.restore}
        </WriteButton>
      )}
      <Button
        type="button"
        variant={UIVariant.GHOST}
        size={UISize.SMALL}
        onClick={onClear}
      >
        {words.clear}
      </Button>
      <Modal
        isOpen={editing !== null && !isReadOnly}
        onClose={() => setEditing(null)}
        title={words.updateTitle(label, shown)}
        footer={
          <>
            <Button
              type="button"
              variant={UIVariant.GHOST}
              size={UISize.SMALL}
              onClick={() => setEditing(null)}
            >
              {words.cancel}
            </Button>
            <WriteButton
              type="button"
              variant={UIVariant.PRIMARY}
              size={UISize.SMALL}
              disabled={isBusy}
              onClick={apply}
            >
              {words.apply}
            </WriteButton>
          </>
        }
      >
        {editing !== null && field !== undefined && (
          <RecordField
            name={editing}
            field={field}
            label={label}
            value={value}
            onChange={(next) => {
              setValue(next);
              setProblem(undefined);
            }}
            error={problem}
            resolve={terms.label}
            options={options}
            refFilters={refFilters}
          />
        )}
      </Modal>
    </div>
  );
};

export type { BulkBarProps };
export { BulkBar };
