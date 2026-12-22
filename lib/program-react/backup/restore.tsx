import type { ProgramClient, ProgramRestoreAnswer } from "@handijitcom/app-kit";
import {
  Button,
  ConfirmDialog,
  Modal,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import type { EncryptionTexts } from "../encryption/encryption-context";
import { RecoveryCodeForm } from "../encryption/recovery-code-form";

/** How a finished restore went, for what the screen says next. */
type Restored = {
  readonly areDisposalsUnknown: boolean;
  /** Another computer's backup, opened with its code. */
  readonly isFromElsewhere: boolean;
  /** The files the backup did not hold, by the user's names. */
  readonly missing: readonly string[];
};

type RestoreFlow = {
  readonly isWorking: boolean;
  readonly error: string | null;
  /** Asks before a restore from a file the user picks. */
  readonly ask: () => void;
  /** Restores a listed backup; the screen has asked already. */
  readonly run: (fileName: string) => Promise<void>;
  readonly isAsking: boolean;
  readonly isCodeNeeded: boolean;
  readonly close: () => void;
  readonly choose: () => Promise<void>;
  readonly withCode: (recoveryCode: string) => Promise<string | null>;
};

/**
 * A restore, the same in every program: why it was refused in the user's words, and, for an
 * encrypted backup of another computer, its recovery code asked for.
 */
const useRestore = ({
  client,
  texts,
  onRestored,
}: {
  client: ProgramClient;
  texts: EncryptionTexts;
  onRestored: (restored: Restored) => Promise<void>;
}): RestoreFlow => {
  const [stage, setStage] = useState<"file" | "code" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isWorking, setWorking] = useState(false);
  const finish = async (
    answer: ProgramRestoreAnswer,
    isFromElsewhere: boolean
  ): Promise<void> => {
    if (!answer.restored) return;
    setStage(null);
    await onRestored({
      areDisposalsUnknown: answer.areDisposalsUnknown === true,
      isFromElsewhere,
      missing: answer.missing ?? [],
    });
  };
  const start = async (fileName?: string): Promise<void> => {
    setStage(null);
    setError(null);
    setWorking(true);
    try {
      const answer = await client.backups.restore(fileName);
      if (answer.refusal?.code === "RECOVERY_CODE_NEEDED") setStage("code");
      else if (answer.refusal !== undefined) setError(answer.refusal.message);
      await finish(answer, false);
    } catch {
      setError(texts.restoreFailed);
    } finally {
      setWorking(false);
    }
  };
  return {
    isWorking,
    error,
    isAsking: stage === "file",
    isCodeNeeded: stage === "code",
    ask: () => setStage("file"),
    close: () => setStage(null),
    run: start,
    choose: () => start(),
    withCode: async (recoveryCode) => {
      let answer: ProgramRestoreAnswer;
      try {
        answer = await client.backups.restore(undefined, recoveryCode);
      } catch {
        return texts.restoreFailed;
      }
      await finish(answer, true);
      return answer.refusal?.message ?? null;
    },
  };
};

/** The questions of `useRestore`: before a file is picked, and its recovery code. */
const RestoreDialogs = ({
  restore,
  texts,
}: {
  restore: RestoreFlow;
  texts: EncryptionTexts;
}): ReactElement => (
  <>
    <ConfirmDialog
      isOpen={restore.isAsking}
      title={texts.chooseTitle}
      description={texts.chooseBody}
      confirmLabel={texts.chooseConfirm}
      variant="warning"
      onClose={restore.close}
      onConfirm={restore.choose}
    />
    <Modal
      isOpen={restore.isCodeNeeded}
      size="compact"
      title={texts.backupCodeTitle}
      description={texts.backupCodeLead}
      isBackdropDismissable={false}
      onClose={restore.close}
    >
      {restore.isCodeNeeded && (
        <RecoveryCodeForm
          texts={texts}
          submitLabel={texts.restoreBackup}
          onSubmit={restore.withCode}
        >
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            onClick={restore.close}
          >
            {texts.cancel}
          </Button>
        </RecoveryCodeForm>
      )}
    </Modal>
  </>
);

/** What a restore could not bring back, a sentence each. */
const restoreWarnings = (
  { areDisposalsUnknown, missing }: Restored,
  texts: EncryptionTexts
): string[] => [
  ...(missing.length === 0 ? [] : [texts.restoredMissing(missing)]),
  ...(areDisposalsUnknown ? [texts.disposalsUnknown] : []),
];

export type { Restored, RestoreFlow };
export { RestoreDialogs, restoreWarnings, useRestore };
