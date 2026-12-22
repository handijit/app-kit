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

const backupDate = ({ createdAt }: ProgramBackupEntry): string =>
  formatDateTime(new Date(createdAt).toISOString());

export { BACKUP_KIND_LABELS, backupDate, backupSize };
