import { FormDialog } from "@handijitcom/ui";
import type { ComponentProps, ReactElement } from "react";

import { useReadOnly } from "./read-only-provider";

type WriteFormDialogProps = ComponentProps<typeof FormDialog>;

/**
 * ui's `FormDialog` for a form that writes (7.3): while the program is read-only its primary
 * ("Kaydet") is greyed and says why, and Enter saves nothing; the fields can still be read.
 */
const WriteFormDialog = (props: WriteFormDialogProps): ReactElement => {
  const readOnly = useReadOnly();
  return (
    <FormDialog
      {...props}
      {...(readOnly === null
        ? {}
        : { isSubmitDisabled: true, submitDisabledReason: readOnly.tooltip })}
    />
  );
};

export type { WriteFormDialogProps };
export { WriteFormDialog };
