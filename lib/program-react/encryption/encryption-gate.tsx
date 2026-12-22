import type {
  ProgramClient,
  ProgramEncryptionState,
} from "@handijitcom/app-kit";
import {
  Alert,
  Button,
  Card,
  Heading,
  Skeleton,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useContext, useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { EncryptionContext } from "./encryption-context";
import type { EncryptionTexts } from "./encryption-context";
import { RecoveryCodeForm } from "./recovery-code-form";
import { RecoveryCodeSteps } from "./recovery-code-steps";
import { RestoreDialogs, useRestore } from "./restore";

/** Work shorter than this shows no waiting state (TASARIM section 3). */
const QUIET_MS = 300;

const Waiting = ({ text }: { text: string }): ReactElement | null => {
  const [isLong, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), QUIET_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!isLong) return null;
  return (
    <>
      <p className="hd-app-key__text" role="status">
        {text}
      </p>
      <Skeleton height={40} />
    </>
  );
};

type FailedProps = {
  client: ProgramClient;
  texts: EncryptionTexts;
  state: Extract<ProgramEncryptionState, { status: "failed" }>;
  retry: () => Promise<void>;
  onRestored: (areDisposalsUnknown: boolean) => void;
};

/** Why the data did not open and the way on; a damaged file's way is a backup. */
const Failed = ({
  client,
  texts,
  state,
  retry,
  onRestored,
}: FailedProps): ReactElement => {
  const [isWorking, setWorking] = useState(false);
  const again = async (): Promise<void> => {
    setWorking(true);
    await retry();
    setWorking(false);
  };
  const restore = useRestore({
    client,
    texts,
    onRestored: async (restored) => {
      onRestored(restored.areDisposalsUnknown);
      await again();
    },
  });
  const isDamaged = state.reason === "damaged";
  return (
    <div className="hd-app-key__step">
      <Heading level={1} size="md">
        {texts.failedTitle}
      </Heading>
      <Alert tone="danger" variant="inline">
        {restore.error ?? state.message}
      </Alert>
      <div className="hd-app-key__actions">
        <Button
          variant={isDamaged ? UIVariant.SECONDARY : UIVariant.PRIMARY}
          size={UISize.MEDIUM}
          isLoading={isWorking}
          onClick={() => void again()}
        >
          {texts.retry}
        </Button>
        {isDamaged && (
          <Button
            size={UISize.MEDIUM}
            isLoading={restore.isWorking}
            onClick={() => restore.ask()}
          >
            {texts.restoreBackup}
          </Button>
        )}
      </div>
      <RestoreDialogs restore={restore} texts={texts} />
    </div>
  );
};

type EncryptionGateProps = {
  client: ProgramClient;
  programName: string;
  logo: ReactNode;
  texts: EncryptionTexts;
  children: ReactNode;
};

/**
 * The screens in front of an encrypted program (7.5): its first recovery code, another computer's
 * code, and why the data did not open. The program is drawn once the data is open.
 */
const EncryptionGate = ({
  client,
  programName,
  logo,
  texts,
  children,
}: EncryptionGateProps): ReactElement => {
  const [state, setState] = useState<ProgramEncryptionState | null>(null);
  const [areDisposalsUnknown, setDisposalsUnknown] = useState(false);
  const lost = useMemo(
    (): ProgramEncryptionState => ({
      status: "failed",
      reason: "other",
      message: texts.unreachable,
    }),
    [texts]
  );
  useEffect(() => {
    let isCurrent = true;
    client.encryption.state().then(
      (next) => {
        if (isCurrent) setState(next);
      },
      () => {
        if (isCurrent) setState(lost);
      }
    );
    return () => {
      isCurrent = false;
    };
  }, [client, lost]);
  const info = useMemo(
    () => ({
      programName,
      texts,
      isMemoryLow: state?.status === "ready" && state.isMemoryLow,
      areDisposalsUnknown,
    }),
    [programName, texts, state, areDisposalsUnknown]
  );
  const retry = async (): Promise<void> =>
    setState(await client.encryption.retry().catch(() => lost));

  if (state?.status === "ready" || state?.status === "off")
    return (
      <EncryptionContext.Provider value={info}>
        {children}
      </EncryptionContext.Provider>
    );

  const screen = (): ReactElement => {
    switch (state?.status) {
      case "new-code":
        return (
          <RecoveryCodeSteps
            client={client}
            programName={programName}
            recoveryCode={state.recoveryCode}
            texts={texts}
            headingLevel={1}
            onDone={setState}
          />
        );
      case "needs-code":
        return (
          <>
            <Heading level={1} size="md">
              {texts.unlockTitle}
            </Heading>
            <p className="hd-app-key__text">{texts.unlockLead}</p>
            <RecoveryCodeForm
              texts={texts}
              submitLabel={texts.unlock}
              onSubmit={async (recoveryCode) => {
                const answer = await client.encryption.unlock(recoveryCode);
                if (answer.error === null) setState(answer.state);
                return answer.error;
              }}
            >
              <Button
                type="button"
                variant={UIVariant.SECONDARY}
                size={UISize.MEDIUM}
                onClick={() => void retry()}
              >
                {texts.retry}
              </Button>
            </RecoveryCodeForm>
            <p className="hd-app-key__note">{texts.unlockNote}</p>
          </>
        );
      case "failed":
        return (
          <Failed
            client={client}
            texts={texts}
            state={state}
            retry={retry}
            onRestored={setDisposalsUnknown}
          />
        );
      default:
        return <Waiting text={texts.opening} />;
    }
  };
  return (
    <main className="hd-app-key" aria-busy={state === null}>
      <Card className="hd-app-key__card">
        <div className="hd-app-key__logo">{logo}</div>
        {screen()}
      </Card>
    </main>
  );
};

/** The strips over an encrypted program: a file too large for the memory, unknown disposals. */
const EncryptionBanner = (): ReactElement | null => {
  const encryption = useContext(EncryptionContext);
  if (encryption === null) return null;
  const { texts, isMemoryLow, areDisposalsUnknown } = encryption;
  return (
    <>
      {isMemoryLow && <Alert tone="warning">{texts.lowMemory}</Alert>}
      {areDisposalsUnknown && (
        <Alert tone="warning">{texts.disposalsUnknown}</Alert>
      )}
    </>
  );
};

export { EncryptionBanner, EncryptionGate };
