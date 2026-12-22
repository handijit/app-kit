import type {
  ProgramClient,
  ProgramEncryptionState,
} from "@handijitcom/app-kit";
import {
  Alert,
  Button,
  Field,
  Heading,
  Input,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactElement } from "react";

import type { EncryptionTexts } from "./encryption-context";
import { recoveryPaper } from "./recovery-paper";

type RecoveryCodeStepsProps = {
  client: ProgramClient;
  programName: string;
  recoveryCode: string;
  texts: EncryptionTexts;
  /** The steps' heading level: 1 on the first start's own screen; none in a dialog that has a title. */
  headingLevel?: 1;
  /** The step on the screen, for a dialog's title. */
  onStep?: (step: "show" | "check") => void;
  /** Main took the code as being on paper; where the program stands now. */
  onDone: (state: ProgramEncryptionState) => void;
};

/**
 * A new recovery code (7.5): shown and printed, then its last two groups typed from the paper with
 * the code off the screen, so nobody goes on without it. The page keeps the code only in memory
 * and copies it nowhere.
 */
const RecoveryCodeSteps = ({
  client,
  programName,
  recoveryCode,
  texts,
  headingLevel,
  onStep,
  onDone,
}: RecoveryCodeStepsProps): ReactElement => {
  const [isChecking, setChecking] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isWorking, setWorking] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isChecking) field.current?.focus();
  }, [isChecking]);
  const go = (checking: boolean): void => {
    setTyped("");
    setError(null);
    setChecking(checking);
    onStep?.(checking ? "check" : "show");
  };
  const work = async (run: () => Promise<string | null>): Promise<void> => {
    setWorking(true);
    setError(null);
    let failure: string | null;
    try {
      failure = await run();
    } catch {
      failure = texts.unreachable;
    }
    setError(failure);
    setWorking(false);
  };
  const heading = (text: string): ReactElement | null =>
    headingLevel === undefined ? null : (
      <Heading level={headingLevel} size="md">
        {text}
      </Heading>
    );
  if (!isChecking)
    return (
      <div className="hd-app-key__step">
        {heading(texts.codeTitle)}
        <p className="hd-app-key__text">{texts.codeLead}</p>
        <p
          className="hd-app-key__code"
          role="group"
          aria-label={texts.codeLabel}
          data-testid="recovery-code"
        >
          {recoveryCode.split("-").map((group, index) => (
            <span key={index}>{group}</span>
          ))}
        </p>
        <p className="hd-app-key__text">{texts.codeOnce}</p>
        {error !== null && (
          <Alert tone="danger" variant="inline">
            {error}
          </Alert>
        )}
        <div className="hd-app-key__actions">
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            isLoading={isWorking}
            onClick={() =>
              void work(
                async () =>
                  (
                    await client.documents.print(
                      recoveryPaper(programName, recoveryCode, texts)
                    )
                  ).error
              )
            }
          >
            {texts.print}
          </Button>
          <Button type="button" size={UISize.MEDIUM} onClick={() => go(true)}>
            {texts.taken}
          </Button>
        </div>
      </div>
    );
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (isWorking) return;
    void work(async () => {
      const answer = await client.encryption.confirmCode(typed);
      if (answer.error === null) onDone(answer.state);
      return answer.error;
    });
  };
  return (
    <form className="hd-app-key__step" onSubmit={submit} noValidate>
      {heading(texts.checkTitle)}
      <p className="hd-app-key__text">{texts.checkLead}</p>
      <Field label={texts.checkLabel} {...(error === null ? {} : { error })}>
        {(props) => (
          <Input
            {...props}
            ref={field}
            isTechnical
            value={typed}
            maxLength={20}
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
      <div className="hd-app-key__actions">
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.MEDIUM}
          onClick={() => go(false)}
        >
          {texts.showAgain}
        </Button>
        <Button type="submit" size={UISize.MEDIUM} isLoading={isWorking}>
          {texts.checkConfirm}
        </Button>
      </div>
    </form>
  );
};

export { RecoveryCodeSteps };
