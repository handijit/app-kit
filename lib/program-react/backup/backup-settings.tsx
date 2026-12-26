import { createProgramClient } from "@handijitcom/app-kit";
import type {
  ProgramBackupEntry,
  ProgramBackupSettings,
  ProgramBridge,
} from "@handijitcom/app-kit";
import { WriteButton } from "@handijitcom/app-kit/react";
import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  ReadOnlyValue,
  Switch,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { DataTableColumn } from "@handijitcom/ui";
import { useContext, useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";

import { EncryptionContext } from "../encryption/encryption-context";
import { RecoveryCodeRenewal } from "../encryption/recovery-code-renewal";
import { RestoreContext } from "../program-context";
import { ProgramNoticesContext } from "../program-notices";
import { sayError } from "../say-error";
import { BACKUP_KIND_LABELS, backupDates, backupSize } from "./backup-entry";
import { EraseAll } from "./erase-all";
import { RestoreDialogs, restoreWarnings, useRestore } from "./restore";

/**
 * Ayarlar > Yedekleme, the same in every program (ORTAK section 12): the automatic backup,
 * "Şimdi yedek al", the second folder (a USB disk), the backups taken, and a restore of one of them
 * or of a file from anywhere (7.6). A file the last backup could not take is named until a backup
 * has it. Backups stay on this computer (ORTAK §12). In an encrypted program (7.5) it says that a
 * backup opens elsewhere only with the recovery code, asks for that code, and renews it.
 */
const BackupSettings = ({
  bridge,
}: {
  /** The page's `window.desktop`. */
  bridge: ProgramBridge;
}): ReactElement => {
  const client = useMemo(() => createProgramClient(bridge), [bridge]);
  const [settings, setSettings] = useState<ProgramBackupSettings | null>(null);
  const [entries, setEntries] = useState<readonly ProgramBackupEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isWorking, setWorking] = useState(false);
  const [restoring, setRestoring] = useState<ProgramBackupEntry | null>(null);
  const encryption = useContext(EncryptionContext);
  const { restored: tell } = useContext(RestoreContext);
  const { texts } = useContext(ProgramNoticesContext);
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const restore = useRestore({
    client,
    texts,
    onRestored: async (restored) => {
      tell();
      // Said first: the restore is done, whatever the list answers.
      if (restored.missing.length === 0 || restored.isFromElsewhere)
        setNotice(
          restored.isFromElsewhere ? texts.restoredElsewhere : texts.restored
        );
      setWarnings(restoreWarnings(restored, texts));
      await refresh();
    },
  });
  const refresh = async (): Promise<void> => {
    const [next, list] = await Promise.all([
      client.backups.settings(),
      client.backups.list(),
    ]);
    setSettings(next);
    setEntries(list);
  };
  useEffect(() => {
    Promise.all([client.backups.settings(), client.backups.list()]).then(
      ([next, list]) => {
        setSettings(next);
        setEntries(list);
      },
      () =>
        setError("Yedek bilgileri okunamadı. Programı yeniden açıp deneyin.")
    );
  }, [client]);
  const clear = (): void => {
    setError(null);
    setNotice(null);
    setWarnings([]);
  };
  const run = async (
    work: () => Promise<unknown>,
    done: (result: unknown) => string | null
  ): Promise<void> => {
    setWorking(true);
    clear();
    try {
      const result = await work();
      await refresh();
      setNotice(done(result));
    } catch (cause) {
      setError(
        sayError(
          cause,
          "İşlem yapılamadı. Diskte yer olduğunu kontrol edip yeniden deneyin."
        )
      );
    } finally {
      setWorking(false);
    }
  };
  const columns: DataTableColumn<ProgramBackupEntry>[] = [
    {
      key: "createdAt",
      label: "Tarih",
      isAlwaysVisible: true,
      render: backupDates(entries),
    },
    {
      key: "kind",
      label: "Tür",
      render: (entry) => BACKUP_KIND_LABELS[entry.kind],
    },
    {
      key: "size",
      label: "Boyut",
      isNumeric: true,
      readOnly: "computed",
      render: (entry) => backupSize(entry.size),
    },
    {
      key: "restore",
      srLabel: "Geri yükle",
      align: "end",
      render: (entry) => (
        <Button
          type="button"
          size={UISize.SMALL}
          variant={UIVariant.SECONDARY}
          onClick={() => setRestoring(entry)}
        >
          Geri yükle
        </Button>
      ),
    },
  ];
  const lacking = settings?.missing ?? [];
  const lasting = [
    ...(lacking.length === 0 ? [] : [texts.backupMissing(lacking)]),
    // Already a sentence: the second folder's disk is out or full.
    ...(typeof settings?.extraFolderError === "string"
      ? [settings.extraFolderError]
      : []),
  ];
  return (
    <div className="hd-app-backup">
      {(error ?? restore.error) === null ? null : (
        <Alert tone="danger">{error ?? restore.error}</Alert>
      )}
      {notice === null ? null : <Alert tone="success">{notice}</Alert>}
      {[...warnings, ...lasting].map((warning) => (
        <Alert key={warning} tone="warning">
          {warning}
        </Alert>
      ))}
      {encryption === null ? null : (
        <p className="hd-app-key__text">{texts.backupNote}</p>
      )}
      <Switch
        label="Otomatik yedek al"
        hint="Program her gün bir kez ve kapanırken yedek alır."
        checked={settings?.autoEnabled ?? true}
        disabled={settings === null}
        onChange={(event) =>
          void run(
            () =>
              client.backups.saveSettings({
                autoEnabled: event.target.checked,
              }),
            () => "Kaydedildi."
          )
        }
      />
      <ReadOnlyValue
        label="İkinci klasör"
        value={settings?.extraFolder ?? "Seçilmedi (ör. bir USB bellek)"}
      />
      <div className="hd-app-backup__actions">
        <WriteButton
          type="button"
          isWrite={false}
          variant={UIVariant.SECONDARY}
          disabled={isWorking}
          onClick={() =>
            run(
              () => client.backups.create(),
              // A backup without all its files is not done: the warning names them.
              (entry) =>
                ((entry as ProgramBackupEntry).missing ?? []).length === 0
                  ? "Yedek alındı."
                  : null
            )
          }
        >
          Şimdi yedek al
        </WriteButton>
        <WriteButton
          type="button"
          isWrite={false}
          variant={UIVariant.SECONDARY}
          disabled={isWorking}
          onClick={() =>
            run(
              () => client.backups.chooseFolder(),
              () => "Kaydedildi."
            )
          }
        >
          İkinci klasörü seç
        </WriteButton>
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          isLoading={restore.isWorking}
          onClick={() => {
            clear();
            restore.ask();
          }}
        >
          {texts.chooseBackup}
        </Button>
      </div>
      <DataTable<ProgramBackupEntry>
        label="Alınan yedekler"
        columns={columns}
        rows={entries}
        getRowKey={(entry) => entry.fileName}
        emptyMessage="Henüz yedek yok. İlk yedeği almak için Şimdi yedek al'a basın."
      />
      <ConfirmDialog
        isOpen={restoring !== null}
        title="Bu yedek geri yüklensin mi?"
        description="Şimdiki veriler yedeğin tarihindeki hâline döner. Önce şimdiki verilerin bir yedeği alınır."
        confirmLabel="Geri yükle"
        kind="warning"
        onClose={() => setRestoring(null)}
        onConfirm={async () => {
          // The dialog is open only while a backup is chosen.
          const entry = restoring as ProgramBackupEntry;
          setRestoring(null);
          clear();
          await restore.run(entry.fileName);
        }}
      />
      <RestoreDialogs restore={restore} texts={texts} />
      {encryption === null ? null : (
        <RecoveryCodeRenewal client={client} encryption={encryption} />
      )}
      <EraseAll client={client} isEncrypted={encryption !== null} />
    </div>
  );
};

export { BackupSettings };
