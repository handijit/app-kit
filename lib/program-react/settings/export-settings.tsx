import { SettingsGroup, SettingsRow } from "@handijitcom/app-kit/react";
import { Button, toast, UIVariant } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { useEngine } from "../engine/engine-provider";
import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { sayError } from "../say-error";

const EXPORT_TEXTS = Object.freeze({
  row: "Excel'e aktar",
  hint: "Bütün kayıtlarınız tek bir Excel dosyasına yazılır; her liste ayrı bir sayfadadır.",
  start: "Excel dosyası oluştur",
  done: "Excel dosyası kaydedildi.",
  failed: "Excel dosyası oluşturulamadı. Yeniden deneyin.",
});

type ExportTexts = OwnTexts<typeof EXPORT_TEXTS>;

/**
 * Ayarlar › Dışa aktarma (7.3): the program's records in one Excel file, a sheet each, saved
 * where the user picks. It stays open while the program is read-only: the data is the
 * customer's (ORTAK §11).
 */
const ExportSettings = ({
  kinds,
  texts,
}: {
  /** The records written, by kind; default every one the engine exports. */
  kinds?: readonly string[];
  texts?: ExportTexts;
}): ReactElement => {
  const words = withOwnTexts(EXPORT_TEXTS, texts);
  const { client } = useEngine();
  const [isBusy, setBusy] = useState(false);
  const run = async (): Promise<void> => {
    setBusy(true);
    try {
      const { fileName, error } = await client.transfer.exportExcel(kinds);
      if (error !== null) toast.error(words.failed, { description: error });
      // Null without an error: the save dialog was closed.
      else if (fileName !== null)
        toast.success(words.done, { description: fileName });
    } catch (cause) {
      toast.error(sayError(cause, words.failed));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsGroup>
      <SettingsRow label={words.row} hint={words.hint}>
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          isLoading={isBusy}
          // The operating system's save dialog answers the click.
          data-qa-native=""
          onClick={() => void run()}
        >
          {words.start}
        </Button>
      </SettingsRow>
    </SettingsGroup>
  );
};

export { EXPORT_TEXTS, ExportSettings };
