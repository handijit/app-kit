import { Alert, Button, FormDialog, UISize, UIVariant } from "@handijitcom/ui";
import { useRef } from "react";
import type { ComponentProps, ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";
import { FORM_NOTE_ATTRIBUTE, useTyped } from "../unsaved-work/use-typed";
import { useUnsavedWork } from "../unsaved-work/unsaved-work";
import { useReadOnly } from "./read-only-provider";
import { useReadsLock } from "./reads";
import type { FormRead } from "./reads";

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
  /**
   * 8.26: what the form reads (`useLoad`'s answers). `useLoad` keeps the last value on the screen
   * while the next is on its way, so until every one has arrived nothing is saved, by the button or
   * by Enter, and the button says why. One that failed says its sentence in the form, with a way to
   * read it again.
   */
  reads?: readonly FormRead[];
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
  reads,
  children,
  ...props
}: WriteFormDialogProps): ReactElement => {
  const readOnly = useReadOnly();
  const { retry: retryLabel } = useAppKit().labels.states;
  const { failures, reason, retry } = useReadsLock(reads);
  const locked = readOnly !== null && isWrite ? readOnly.tooltip : reason;
  const marker = useRef<HTMLSpanElement>(null);
  const isTyped = useTyped(props.isOpen, marker);
  const hasWork = props.isOpen && (isDirty || isTyped);
  useUnsavedWork(hasWork && props.isSubmitting !== true);
  return (
    <FormDialog
      {...props}
      isDirty={hasWork}
      {...(locked === null
        ? {}
        : { isSubmitDisabled: true, submitDisabledReason: locked })}
    >
      {failures.length > 0 && (
        <div {...{ [FORM_NOTE_ATTRIBUTE]: "" }}>
          <Alert
            tone="danger"
            variant="inline"
            action={
              <Button
                type="button"
                variant={UIVariant.SECONDARY}
                size={UISize.SMALL}
                onClick={retry}
              >
                {retryLabel}
              </Button>
            }
          >
            {failures.join(" ")}
          </Alert>
        </div>
      )}
      {children}
      <span ref={marker} hidden />
    </FormDialog>
  );
};

export type { WriteFormDialogProps };
export { WriteFormDialog };
