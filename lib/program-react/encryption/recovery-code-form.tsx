import { Button, Field, Input, UISize, UIVariant } from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactElement, ReactNode } from "react";

import type { EncryptionTexts } from "./encryption-context";
import { Opening } from "./opening";

type RecoveryCodeFormProps = {
  texts: EncryptionTexts;
  submitLabel: string;
  /** Answers why the code was refused; null once it opened. */
  onSubmit: (recoveryCode: string) => Promise<string | null>;
  /** Buttons before the main one. */
  children?: ReactNode;
};

/** The recovery code typed from its paper; a refusal stands under the field. */
const RecoveryCodeForm = ({
  texts,
  submitLabel,
  onSubmit,
  children,
}: RecoveryCodeFormProps): ReactElement => {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isWorking, setWorking] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
  }, []);
  const submit = async (): Promise<void> => {
    setWorking(true);
    let failure: string | null;
    try {
      failure = await onSubmit(typed);
    } catch {
      failure = texts.unreachable;
    }
    setError(failure);
    setWorking(false);
    if (failure !== null) field.current?.focus();
  };
  return (
    <form
      className="hd-app-key__step"
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!isWorking) void submit();
      }}
    >
      <Field
        label={texts.codeLabel}
        hint={texts.unlockHint}
        {...(error === null ? {} : { error })}
      >
        {(props) => (
          <Input
            {...props}
            ref={field}
            isTechnical
            value={typed}
            maxLength={80}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(event) => {
              setTyped(event.target.value);
              setError(null);
            }}
          />
        )}
      </Field>
      {/* The first opening on a new computer reads every record: a button that turns says nothing. */}
      {isWorking && <Opening texts={texts} />}
      <div className="hd-app-key__actions">
        {children}
        <Button
          type="submit"
          variant={UIVariant.PRIMARY}
          size={UISize.MEDIUM}
          isLoading={isWorking}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};

export { RecoveryCodeForm };
