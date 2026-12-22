import { WriteFormDialog } from "@handijitcom/app-kit/react";
import { Field, Textarea } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useFormSave } from "./use-form-save";

const REASON_DIALOG_TEXTS = Object.freeze({
  label: "Neden",
  required: "Nedenini yazın.",
});

type ReasonDialogProps = {
  readonly title: string;
  readonly description?: string;
  readonly submitLabel: string;
  /** Does it and closes the dialog; a refusal stays on it. */
  readonly onSubmit: (reason: string) => Promise<unknown>;
  readonly onClose: () => void;
  readonly texts?: OwnTexts<typeof REASON_DIALOG_TEXTS>;
  readonly testId?: string;
};

/** An act that asks only why (8.3): a cancellation, a payment taken back, a rule gone past. */
const ReasonDialog = ({
  title,
  description,
  submitLabel,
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
          reason.trim() === ""
            ? [{ field: "reason", message: words.required }]
            : []
        );
      }}
      size="compact"
      testId={testId}
    >
      <Field label={words.label} isRequired error={save.fieldError("reason")}>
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
