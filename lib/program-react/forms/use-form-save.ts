import { fieldError, ProgramRefusalError } from "@handijitcom/app-kit";
import { useOnScreen } from "@handijitcom/app-kit/react";
import { toast } from "@handijitcom/ui";
import { useState } from "react";

import { sayError } from "../say-error";
import { useAnsweredFields } from "./use-answered-fields";
import type { FieldProblem } from "./use-answered-fields";

const NONE: readonly FieldProblem[] = [];

type FormSave = {
  readonly isSaving: boolean;
  /** A refusal none of the drawn fields says; for the dialog's `error`. */
  readonly error: string | null;
  /** The refusal's code ("CONFLICT": the dialog may offer to go past it). */
  readonly code: string | null;
  readonly fieldError: (field: string) => string | undefined;
  /** Saves and answers whether it was saved; with problems it only shows them. */
  readonly run: (
    work: () => Promise<unknown>,
    problems?: readonly FieldProblem[]
  ) => Promise<boolean>;
};

/**
 * A form's save outside a record's dialog (8.3): busy while it runs; a refusal is said on its
 * field (`fields`, those the form draws) or else over the buttons. What is plainly missing is said
 * the same way (`run`'s `problems`), so the save button stays open and a click shows what to fill.
 * A refusal that comes after the form left the screen is said in a notice (8.8). What a drawn field
 * says goes as soon as that field is answered (8.27.1); a refusal of the whole form stays until the
 * next save.
 */
const useFormSave = (fields: readonly string[] = []): FormSave => {
  const [isSaving, setSaving] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const isOnScreen = useOnScreen();
  const refusal = failure instanceof ProgramRefusalError ? failure : null;
  const isDrawn = ({ field }: FieldProblem): boolean => fields.includes(field);
  const isOnField = refusal?.fields.some(isDrawn) === true;
  useAnsweredFields(isOnField ? refusal.fields : NONE, (answered) => {
    const {
      code,
      message,
      fields: said,
      details,
    } = refusal as ProgramRefusalError;
    const left = said.filter(({ field }) => !answered.includes(field));
    setFailure(
      left.some(isDrawn)
        ? new ProgramRefusalError({
            ok: false,
            code,
            message,
            fields: left,
            details,
          })
        : null
    );
  });
  return {
    isSaving,
    error: failure === null || isOnField ? null : sayError(failure),
    code: refusal?.code ?? null,
    fieldError: (field) =>
      failure === null ? undefined : fieldError(failure, field),
    run: async (work, problems = []) => {
      const [first] = problems;
      if (first !== undefined) {
        setFailure(
          new ProgramRefusalError({
            ok: false,
            code: "INVALID",
            // Said over the buttons when the form does not draw the field.
            message: first.message,
            fields: [...problems],
          })
        );
        return false;
      }
      setSaving(true);
      setFailure(null);
      try {
        await work();
        return true;
      } catch (error) {
        setFailure(error);
        if (!isOnScreen()) toast.error(sayError(error));
        return false;
      } finally {
        setSaving(false);
      }
    },
  };
};

export type { FieldProblem, FormSave };
export { useFormSave };
