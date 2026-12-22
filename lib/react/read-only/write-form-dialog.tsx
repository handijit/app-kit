import { FormDialog } from "@handijitcom/ui";
import { useRef } from "react";
import type { ComponentProps, ReactElement } from "react";

import { useTyped } from "../unsaved-work/use-typed";
import { useUnsavedWork } from "../unsaved-work/unsaved-work";
import { useReadOnly } from "./read-only-provider";

type WriteFormDialogProps = Omit<
  ComponentProps<typeof FormDialog>,
  "isDirty"
> & {
  /**
   * Something was entered that the dialog cannot see. What is typed, chosen, ticked, attached or
   * added in the form it sees by itself (8.4.1): only a job it does not show needs this.
   */
  isDirty?: boolean;
  /**
   * 8.4.1: `false` for a dialog that writes nothing (what to print, a form to pick): it works
   * while the program is read-only. Default true.
   */
  isWrite?: boolean;
};

/**
 * ui's `FormDialog` for every form of a program (7.3): while the program is read-only its primary
 * ("Kaydet") is greyed and says why, and Enter saves nothing; the fields can still be read. It
 * follows what the person entered (8.4.1): Vazgeç, Escape, ✕ and the window's close ask before
 * they drop it, and not when every field is back at what it was, nor while it is saved.
 */
const WriteFormDialog = ({
  isDirty = false,
  isWrite = true,
  children,
  ...props
}: WriteFormDialogProps): ReactElement => {
  const readOnly = useReadOnly();
  const marker = useRef<HTMLSpanElement>(null);
  const isTyped = useTyped(props.isOpen, marker);
  const hasWork = props.isOpen && (isDirty || isTyped);
  useUnsavedWork(hasWork && props.isSubmitting !== true);
  return (
    <FormDialog
      {...props}
      isDirty={hasWork}
      {...(readOnly === null || !isWrite
        ? {}
        : { isSubmitDisabled: true, submitDisabledReason: readOnly.tooltip })}
    >
      {children}
      <span ref={marker} hidden />
    </FormDialog>
  );
};

export type { WriteFormDialogProps };
export { WriteFormDialog };
