import { createProgramClient } from "@handijitcom/app-kit";
import type {
  ProgramBackupEntry,
  ProgramBackupSettings,
  ProgramBridge,
} from "@handijitcom/app-kit";
import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  formatDateTime,
  ReadOnlyValue,
  Switch,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { DataTableColumn } from "@handijitcom/ui";
import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";

const KIND_LABELS: Readonly<Record<ProgramBackupEntry["kind"], string>> = {
  automatic: "Otomatik",
  manual: "Elle",
  "before-restore": "Geri yükleme öncesi",
  "before-reset": "Sıfırlama öncesi",
};

const sizeOf = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;

/**
 * Ayarlar > Yedekleme, the same in every program (ORTAK section 12): the automatic backup,
 * "Şimdi yedek al", the second folder (a USB disk), the backups taken and a restore. Backups stay
 * on this computer (ORTAK §12).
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
  const run = async (
    work: () => Promise<unknown>,
    done: string
  ): Promise<void> => {
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      await refresh();
      setNotice(done);
    } catch {
      setError(
        "İşlem yapılamadı. Diskte yer olduğunu kontrol edip yeniden deneyin."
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
      render: (entry) =>
        formatDateTime(new Date(entry.createdAt).toISOString()),
    },
    { key: "kind", label: "Tür", render: (entry) => KIND_LABELS[entry.kind] },
    {
      key: "size",
      label: "Boyut",
      isNumeric: true,
      render: (entry) => sizeOf(entry.size),
    },
    {
      key: "restore",
      srLabel: "Geri yükle",
      align: "end",
      render: (entry) => (
        <Button
          size={UISize.SMALL}
          variant={UIVariant.SECONDARY}
          onClick={() => setRestoring(entry)}
        >
          Geri yükle
        </Button>
      ),
    },
  ];
  return (
    <div className="hd-app-backup">
      {error === null ? null : <Alert tone="danger">{error}</Alert>}
      {notice === null ? null : <Alert tone="success">{notice}</Alert>}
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
            "Kaydedildi."
          )
        }
      />
      <ReadOnlyValue
        label="İkinci klasör"
        value={settings?.extraFolder ?? "Seçilmedi (ör. bir USB bellek)"}
      />
      <div className="hd-app-backup__actions">
        <Button
          variant={UIVariant.SECONDARY}
          isLoading={isWorking}
          onClick={() =>
            void run(() => client.backups.create(), "Yedek alındı.")
          }
        >
          Şimdi yedek al
        </Button>
        <Button
          variant={UIVariant.SECONDARY}
          onClick={() =>
            void run(() => client.backups.chooseFolder(), "Kaydedildi.")
          }
        >
          İkinci klasörü seç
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
          await run(
            () => client.backups.restore(entry.fileName),
            "Yedek geri yüklendi."
          );
        }}
      />
    </div>
  );
};

export { BackupSettings };
