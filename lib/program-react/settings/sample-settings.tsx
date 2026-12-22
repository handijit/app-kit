import {
  PatternState,
  SettingsGroup,
  SettingsRow,
  WriteButton,
} from "@handijitcom/app-kit/react";
import { SAMPLE_CHANNELS } from "@handijitcom/engine-kit";
import { ConfirmDialog, toast, UIVariant } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";

const SAMPLE_TEXTS = Object.freeze({
  row: "Örnek kayıtlar",
  none: "Örnek kayıt yok.",
  some: (rows: number) =>
    `${rows.toLocaleString("tr-TR")} örnek kayıt var. Kendi kayıtlarınızdan ayrı tutulur, tek seferde silinir.`,
  clear: "Örnek veriyi sil",
  nothingToClear: "Silinecek örnek kayıt yok.",
  question: "Örnek veri silinsin mi?",
  answer:
    "Yalnız örnek kayıtlar silinir; sizin girdikleriniz ve onların kullandığı örnek kayıtlar kalır.",
  cleared: (rows: number) =>
    `${rows.toLocaleString("tr-TR")} örnek kayıt silindi.`,
  /** Said after `cleared` when the business's own records use some of the sample. */
  kept: (rows: number) =>
    `${rows.toLocaleString("tr-TR")} örnek kayıt kaldı: kendi kayıtlarınız bunları kullanıyor.`,
});

/** Ayarlar › Örnek veri (7.2): the sample rows the first start loaded, deleted in one step. */
const SampleSettings = ({
  channels,
  texts,
  onCleared,
}: {
  channels?: Partial<Record<"status" | "clear", string>>;
  texts?: OwnTexts<typeof SAMPLE_TEXTS>;
  onCleared?: () => void;
}): ReactElement => {
  const client = useProgramClient();
  const names = { ...SAMPLE_CHANNELS, ...channels };
  const words = withOwnTexts(SAMPLE_TEXTS, texts);
  const [isAsking, setAsking] = useState(false);
  const status = useLoad(
    () => client.run<{ rows: number }>(names.status),
    [names.status]
  );
  const rows = status.data?.rows ?? 0;
  return (
    <SettingsGroup>
      <PatternState
        isLoading={status.data === null}
        error={status.error}
        onRetry={status.reload}
        skeletonRows={2}
      >
        <SettingsRow
          label={words.row}
          hint={rows === 0 ? words.none : words.some(rows)}
        >
          <WriteButton
            type="button"
            variant={UIVariant.SECONDARY}
            disabled={rows === 0}
            disabledReason={words.nothingToClear}
            onClick={() => setAsking(true)}
          >
            {words.clear}
          </WriteButton>
        </SettingsRow>
      </PatternState>
      <ConfirmDialog
        isOpen={isAsking}
        title={words.question}
        description={words.answer}
        confirmLabel={words.clear}
        kind="destructive"
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          try {
            const { kept = 0, rows: cleared } = await client.run<{
              rows: number;
              kept?: number;
            }>(names.clear);
            toast.success(
              kept === 0
                ? words.cleared(cleared)
                : `${words.cleared(cleared)} ${words.kept(kept)}`
            );
            onCleared?.();
          } catch (error) {
            toast.error(sayError(error));
          }
          setAsking(false);
          status.reload();
        }}
      />
    </SettingsGroup>
  );
};

export { SAMPLE_TEXTS, SampleSettings };
