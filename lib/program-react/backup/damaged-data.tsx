import { ProgramRefusalError } from "@handijitcom/app-kit";
import type { ProgramBackupEntry, ProgramClient } from "@handijitcom/app-kit";
import { WriteButton } from "@handijitcom/app-kit/react";
import { Button, ConfirmDialog, UISize, UIVariant } from "@handijitcom/ui";
import { useEffect, useId, useState } from "react";
import type { ReactElement } from "react";

import type { EncryptionTexts } from "../encryption/encryption-context";
import { BACKUP_KIND_LABELS, backupDates, backupSize } from "./backup-entry";
import type { RestoreFlow } from "./restore";

type DamagedDataProps = {
  client: ProgramClient;
  texts: EncryptionTexts;
  restore: RestoreFlow;
  /** Tries to open the data again. */
  retry: () => Promise<void>;
  isRetrying: boolean;
  /** 7.10: this computer has no key: a backup asks for its code, and which one is sound is not known. */
  isKeyMissing: boolean;
  onError: (message: string | null) => void;
};

/**
 * The ways on from a damaged data file (7.6): the backups that would restore with their dates, a
 * backup file from anywhere, another try, and empty data only after a plain warning. The damaged
 * file is never deleted.
 */
const DamagedData = ({
  client,
  texts,
  restore,
  retry,
  isRetrying,
  isKeyMissing,
  onError,
}: DamagedDataProps): ReactElement => {
  const title = useId();
  const [entries, setEntries] = useState<
    readonly ProgramBackupEntry[] | "failed" | null
  >(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [isAsking, setAsking] = useState(false);
  useEffect(() => {
    let isCurrent = true;
    client.backups.sound().then(
      (sound) => {
        if (isCurrent) setEntries(sound);
      },
      () => {
        if (isCurrent) setEntries("failed");
      }
    );
    return () => {
      isCurrent = false;
    };
  }, [client, isKeyMissing]);
  const isBusy = restore.isWorking || isRetrying;
  const pick = async (
    fileName: string | null,
    work: () => Promise<void>
  ): Promise<void> => {
    onError(null);
    setChosen(fileName);
    await work();
    setChosen(null);
  };
  const startOver = async (): Promise<void> => {
    setAsking(false);
    onError(null);
    try {
      const { refusal } = await client.backups.startOver();
      if (refusal !== undefined)
        throw new ProgramRefusalError({ ok: false, ...refusal });
    } catch (error) {
      onError(
        error instanceof ProgramRefusalError ? error.message : texts.unreachable
      );
      return;
    }
    await retry();
  };
  const list = (): ReactElement => {
    if (entries === null)
      return (
        <p className="hd-app-key__text" role="status">
          {texts.soundChecking}
        </p>
      );
    if (entries === "failed" || entries.length === 0)
      return (
        <p className="hd-app-key__text">
          {entries === "failed" ? texts.soundFailed : texts.soundNone}
        </p>
      );
    const dateOf = backupDates(entries);
    return (
      <ul className="hd-app-sound" aria-labelledby={title}>
        {entries.map((entry, index) => (
          <li key={entry.fileName} className="hd-app-sound__item">
            <span className="hd-app-sound__text">
              <span className="hd-app-sound__date">{dateOf(entry)}</span>
              <span className="hd-app-key__note">
                {BACKUP_KIND_LABELS[entry.kind]} · {backupSize(entry.size)}
              </span>
            </span>
            <Button
              type="button"
              size={UISize.SMALL}
              // The newest one is the way on for almost everyone.
              variant={index === 0 ? UIVariant.PRIMARY : UIVariant.SECONDARY}
              aria-label={`${texts.soundRestore}: ${dateOf(entry)}`}
              isLoading={isBusy && chosen === entry.fileName}
              disabled={isBusy}
              onClick={() =>
                void pick(entry.fileName, () => restore.run(entry.fileName))
              }
            >
              {texts.soundRestore}
            </Button>
          </li>
        ))}
      </ul>
    );
  };
  return (
    <>
      <section className="hd-app-key__step" aria-labelledby={title}>
        <h2 id={title} className="hd-app-backup__title">
          {isKeyMissing ? texts.keylessTitle : texts.soundTitle}
        </h2>
        {isKeyMissing && (
          <p className="hd-app-key__text">{texts.keylessNote}</p>
        )}
        {list()}
        <p className="hd-app-key__note">{texts.damagedNote}</p>
      </section>
      <div className="hd-app-key__actions">
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.MEDIUM}
          disabled={isBusy}
          onClick={() => setAsking(true)}
        >
          {texts.startOver}
        </Button>
        <WriteButton
          type="button"
          isWrite={false}
          variant={UIVariant.SECONDARY}
          size={UISize.MEDIUM}
          disabled={isBusy}
          onClick={() => {
            onError(null);
            return retry();
          }}
        >
          {texts.retry}
        </WriteButton>
        <WriteButton
          type="button"
          isWrite={false}
          variant={UIVariant.SECONDARY}
          size={UISize.MEDIUM}
          disabled={isBusy}
          onClick={() => pick(null, restore.choose)}
        >
          {texts.chooseBackup}
        </WriteButton>
      </div>
      <ConfirmDialog
        isOpen={isAsking}
        title={texts.startOverTitle}
        description={texts.startOverBody}
        confirmLabel={texts.startOverConfirm}
        variant="warning"
        onClose={() => setAsking(false)}
        onConfirm={startOver}
      />
    </>
  );
};

export { DamagedData };
