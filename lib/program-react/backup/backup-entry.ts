import type { ProgramBackupEntry } from "@handijitcom/app-kit";
import { formatDateTime } from "@handijitcom/ui";

/** Why a backup was taken, as a list says it. */
const BACKUP_KIND_LABELS: Readonly<Record<ProgramBackupEntry["kind"], string>> =
  {
    automatic: "Otomatik",
    manual: "Elle",
    "before-restore": "Geri yükleme öncesi",
    "before-reset": "Sıfırlama öncesi",
  };

const backupSize = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;

const minuteOf = ({ createdAt }: ProgramBackupEntry): string =>
  formatDateTime(new Date(createdAt).toISOString());

/**
 * When each backup of a list was taken: to the minute, and to the second where two of them share
 * one, or nobody could tell which is which.
 */
const backupDates = (
  entries: readonly ProgramBackupEntry[]
): ((entry: ProgramBackupEntry) => string) => {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const entry of entries) {
    const minute = minuteOf(entry);
    if (seen.has(minute)) shared.add(minute);
    seen.add(minute);
  }
  return (entry) => {
    const minute = minuteOf(entry);
    const seconds = new Date(entry.createdAt).getSeconds();
    return shared.has(minute)
      ? `${minute}:${String(seconds).padStart(2, "0")}`
      : minute;
  };
};

export { BACKUP_KIND_LABELS, backupDates, backupSize };
