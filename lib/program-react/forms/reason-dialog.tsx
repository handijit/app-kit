import { WriteFormDialog } from "@handijitcom/app-kit/react";
import { Field, Textarea } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useFormSave } from "./use-form-save";

const REASON_DIALOG_TEXTS = Object.freeze({
  label: "Neden",
  labelOptional: "Neden (isteğe bağlı)",
  required: "Nedenini yazın.",
});

type ReasonDialogProps = {
  readonly title: string;
  readonly description?: string;
  readonly submitLabel: string;
  /** The act needs no reason (a payment taken back): it is done without one, and `onSubmit` gets "". */
  readonly isOptional?: boolean;
  /** Does it and closes the dialog; a refusal stays on it. */
  readonly onSubmit: (reason: string) => Promise<unknown>;
  readonly onClose: () => void;
  readonly texts?: OwnTexts<typeof REASON_DIALOG_TEXTS>;
  readonly testId?: string;
};

/**
 * An act that asks only why (8.3): a rule gone past. A cancellation and what is taken back are
 * `isOptional`: the reason may be left out.
 */
const ReasonDialog = ({
  title,
  description,
  submitLabel,
  isOptional = false,
  onSubmit,
  onClose,
  texts,
  testId = "reason-dialog",
}: ReasonDialogProps): ReactElement => {
  const words = withOwnTexts(REASON_DIALOG_TEXTS, texts);
  const [reason, setReason] = useState("");
  const save = useFormSave(["reason"]);
  return (
    <WriteFormDialog
      isOpen
      onClose={onClose}
      title={title}
      {...(description === undefined ? {} : { description })}
      submitLabel={submitLabel}
      isSubmitting={save.isSaving}
      isDirty={reason !== ""}
      error={save.error}
      onSubmit={async () => {
        await save.run(
          () => onSubmit(reason.trim()),
          reason.trim() === "" && !isOptional
            ? [{ field: "reason", message: words.required }]
            : []
        );
      }}
      size="compact"
      testId={testId}
    >
      <Field
        label={isOptional ? words.labelOptional : words.label}
        isRequired={!isOptional}
        error={save.fieldError("reason")}
      >
        {(props) => (
          <Textarea
            {...props}
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </Field>
    </WriteFormDialog>
  );
};

export type { ReasonDialogProps };
export { REASON_DIALOG_TEXTS, ReasonDialog };
