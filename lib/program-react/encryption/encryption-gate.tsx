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
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { DamagedData } from "../backup/damaged-data";
import { RestoreDialogs, restoreWarnings, useRestore } from "../backup/restore";
import type { Restored } from "../backup/restore";
import { ProgramNoticesContext } from "../program-notices";
import { EncryptionContext } from "./encryption-context";
import type { EncryptionTexts } from "./encryption-context";
import { RecoveryCodeForm } from "./recovery-code-form";
import { RecoveryCodeSteps } from "./recovery-code-steps";

/** Work shorter than this shows no waiting state (TASARIM section 3). */
const QUIET_MS = 300;

const OPEN: ProgramEncryptionState = { status: "off" };

/** From here on the user wonders whether the program hangs. */
const LONG_MS = 2000;

const Waiting = ({
  texts,
}: {
  texts: EncryptionTexts;
}): ReactElement | null => {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timers = [QUIET_MS, LONG_MS].map((delay, index) =>
      setTimeout(() => setStep(index + 1), delay)
    );
    return () => timers.forEach(clearTimeout);
  }, []);
  if (step === 0) return null;
  return (
    <>
      <div role="status">
        <p className="hd-app-key__text">{texts.opening}</p>
        {step === 2 && <p className="hd-app-key__note">{texts.openingLong}</p>}
      </div>
      <Skeleton height={40} />
    </>
  );
};

/** From here on the room left is a matter of days or weeks. */
const ALMOST_FULL_PERCENT = 95;

/** What the user reads of data that is nearly full. */
const roomWarning = (
  {
    monthsLeft,
    percent,
  }: NonNullable<Extract<ProgramEncryptionState, { status: "ready" }>["room"]>,
  texts: EncryptionTexts
): { tone: "warning" | "danger"; text: string } =>
  percent >= 100
    ? { tone: "danger", text: texts.full }
    : percent >= ALMOST_FULL_PERCENT
      ? { tone: "danger", text: texts.almostFull(percent, monthsLeft) }
      : { tone: "warning", text: texts.nearlyFull(percent, monthsLeft) };

type FailedProps = {
  client: ProgramClient;
  texts: EncryptionTexts;
  state: Extract<ProgramEncryptionState, { status: "failed" }>;
  retry: () => Promise<void>;
  /** Asks main again where things stand; a backup's code may have brought the key. */
  refresh: () => Promise<void>;
  onRestored: (restored: Restored) => void;
};

/** Why the data did not open and the way on; a damaged file's way is a backup. */
const Failed = ({
  client,
  texts,
  state,
  retry,
  refresh,
  onRestored,
}: FailedProps): ReactElement => {
  const [isWorking, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const again = async (): Promise<void> => {
    setWorking(true);
    await retry();
    setWorking(false);
  };
  const restore = useRestore({
    client,
    texts,
    onRestored: async (restored) => {
      onRestored(restored);
      await again();
    },
  });
  const isKeyMissing = state.isKeyMissing === true;
  const { isCodeNeeded } = restore;
  const ask = useRef(refresh);
  useEffect(() => {
    ask.current = refresh;
  });
  const wasAsked = useRef(false);
  useEffect(() => {
    // The code's dialog closed without a restore: the backup did not go in, its key may have.
    if (wasAsked.current && !isCodeNeeded && isKeyMissing) void ask.current();
    wasAsked.current = isCodeNeeded;
  }, [isCodeNeeded, isKeyMissing]);
  return (
    <div className="hd-app-key__step">
      <Heading level={1} size="md">
        {texts.failedTitle}
      </Heading>
      <Alert tone="danger" variant="inline">
        {error ?? restore.error ?? state.message}
      </Alert>
      {state.reason === "damaged" ? (
        <DamagedData
          client={client}
          texts={texts}
          restore={restore}
          retry={again}
          isRetrying={isWorking}
          isKeyMissing={isKeyMissing}
          onError={setError}
        />
      ) : (
        <div className="hd-app-key__actions">
          <Button
            type="button"
            size={UISize.MEDIUM}
            isLoading={isWorking}
            onClick={() => void again()}
          >
            {texts.retry}
          </Button>
        </div>
      )}
      <RestoreDialogs restore={restore} texts={texts} />
    </div>
  );
};

type EncryptionGateProps = {
  client: ProgramClient;
  programName: string;
  logo: ReactNode;
  texts: EncryptionTexts;
  /** Whether the program's data is encrypted; plain data has only the last of the screens. */
  isEncrypted: boolean;
  children: ReactNode;
};

/**
 * The screens in front of a program: an encrypted one's first recovery code and another computer's
 * code (7.5), and, in every program (7.6), why the data did not open. The program is drawn once the
 * data is open.
 */
const EncryptionGate = ({
  client,
  programName,
  logo,
  texts,
  isEncrypted,
  children,
}: EncryptionGateProps): ReactElement | null => {
  const [state, setState] = useState<ProgramEncryptionState | null>(null);
  const [restored, setRestored] = useState<Restored | null>(null);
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
        // A page drawn without `startProgram` has no such channel: its data is its own.
        if (isCurrent) setState(next ?? OPEN);
      },
      () => {
        if (isCurrent) setState(isEncrypted ? lost : OPEN);
      }
    );
    return () => {
      isCurrent = false;
    };
  }, [client, isEncrypted, lost]);
  const info = useMemo(
    () => (isEncrypted ? { programName, texts } : null),
    [isEncrypted, programName, texts]
  );
  const notices = useMemo(
    () => ({
      texts,
      warnings: [
        ...(state?.status === "ready" && state.isMemoryLow
          ? [{ tone: "warning" as const, text: texts.lowMemory }]
          : []),
        ...(state?.status === "ready" && state.room !== undefined
          ? [roomWarning(state.room, texts)]
          : []),
        ...(restored === null ? [] : restoreWarnings(restored, texts)).map(
          (text) => ({ tone: "warning" as const, text })
        ),
      ],
    }),
    [texts, state, restored]
  );
  const retry = async (): Promise<void> =>
    setState(await client.encryption.retry().catch(() => lost));

  if (state?.status === "ready" || state?.status === "off")
    return (
      <ProgramNoticesContext.Provider value={notices}>
        <EncryptionContext.Provider value={info}>
          {children}
        </EncryptionContext.Provider>
      </ProgramNoticesContext.Provider>
    );
  // Plain data was opened before the window: its answer is there at once, nothing flashes.
  if (state === null && !isEncrypted) return null;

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
            refresh={async () =>
              setState(await client.encryption.state().catch(() => state))
            }
            onRestored={setRestored}
          />
        );
      default:
        return <Waiting texts={texts} />;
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

/** The strips over the program: a file too large for the memory, what a restore did not bring. */
const EncryptionBanner = (): ReactElement => (
  <>
    {useContext(ProgramNoticesContext).warnings.map(({ text, tone }) => (
      <Alert key={text} tone={tone}>
        {text}
      </Alert>
    ))}
  </>
);

export { EncryptionBanner, EncryptionGate };
