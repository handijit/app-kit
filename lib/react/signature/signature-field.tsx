import { Field, SignaturePad } from "@handijitcom/ui";
import type { SignaturePadHandle, SignatureStroke } from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type SignatureFieldProps = {
  /** Whose signature ("Müşterinin imzası"); default "İmza". */
  label?: string;
  /** The signature as a PNG `data:` URL after each stroke; null when it is cleared. */
  onChange: (image: string | null) => void;
  hint?: string;
  /** What is missing ("İmza alınmadı."), under the field. */
  error?: string | undefined;
  isRequired?: boolean;
  isDisabled?: boolean;
  testId?: string;
};

/**
 * A signature drawn with the mouse, a finger or a pen (7.2): a handover's, a consent form's, a
 * contract's. It gives the picture the record keeps and the document prints; what it means and
 * where it is kept are the engine's.
 */
const SignatureField = ({
  label,
  onChange,
  hint,
  error,
  isRequired,
  isDisabled,
  testId,
}: SignatureFieldProps): ReactElement => {
  const words = useAppKit().labels.signature;
  const pad = useRef<SignaturePadHandle>(null);
  const name = label ?? words.label;
  const [strokes, setStrokes] = useState<readonly SignatureStroke[] | null>(
    null
  );
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  // The pad exports what it has drawn: its picture is asked for once the stroke is on it.
  useEffect(() => {
    if (strokes !== null)
      latest.current((pad.current as SignaturePadHandle).toDataURL());
  }, [strokes]);
  return (
    <Field
      label={name}
      {...(hint === undefined ? {} : { hint })}
      {...(error === undefined ? {} : { error })}
      {...(isRequired === undefined ? {} : { isRequired })}
    >
      {({ id, "aria-describedby": describedBy, "aria-invalid": isInvalid }) => (
        <SignaturePad
          ref={pad}
          className="hd-signature"
          labels={{
            label: name,
            hint: words.hint,
            clear: words.clear,
            undo: words.undo,
          }}
          id={id}
          {...(describedBy === undefined
            ? {}
            : { "aria-describedby": describedBy })}
          {...(isInvalid === undefined ? {} : { "aria-invalid": isInvalid })}
          {...(isDisabled === undefined ? {} : { isDisabled })}
          {...(testId === undefined ? {} : { testId })}
          onChange={setStrokes}
        />
      )}
    </Field>
  );
};

export type { SignatureFieldProps };
export { SignatureField };
