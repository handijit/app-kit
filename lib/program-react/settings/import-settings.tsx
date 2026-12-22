import {
  ContentCard,
  Page,
  PatternState,
  SettingsGroup,
  SettingsRow,
  useOnScreen,
  WriteButton,
} from "@handijitcom/app-kit/react";
import {
  createRecordClient,
  ImportWizard,
  recordTerms,
} from "@handijitcom/app-kit/records";
import type {
  ImportSheet,
  ImportWizardOutcome,
} from "@handijitcom/app-kit/records";
import { TRANSFER_CHANNELS } from "@handijitcom/engine-kit";
import { ChipGroup, toast, UIVariant } from "@handijitcom/ui";
import { useContext, useState } from "react";
import type { ReactElement } from "react";

import { useEngine } from "../engine/engine-provider";
import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { RestoreContext } from "../program-context";
import { useLoad } from "../use-load";

const IMPORT_TEXTS = Object.freeze({
  title: "İçe aktarma",
  row: "Excel'den aktar",
  hint: "Kayıtlarınızı bir Excel ya da CSV dosyasından alın; yazılmadan önce denetlenir.",
  start: "İçe aktarmayı başlat",
  what: "Ne aktarılacak?",
  none: "Bu programda dosyadan aktarılacak kayıt yok.",
  cancelled: "Dosya seçilmedi.",
  emptyFile:
    "Bu dosyada satır yok. Başlıkları ve kayıtları olan bir dosya seçin.",
});

/** 7.3: how the import's page ended: the rows written, given up, or taken back afterwards. */
type ImportOutcome = ImportWizardOutcome | "cancelled";

type ImportTexts = OwnTexts<typeof IMPORT_TEXTS>;

/**
 * Ayarlar › İçe aktarma (7.2): the way to the import; its wizard is a page of its own
 * (`ImportPage`), one primary each.
 */
const ImportSettings = ({
  onStart,
  texts,
}: {
  /** Opens the import's page. */
  onStart: () => void;
  texts?: ImportTexts;
}): ReactElement => {
  const words = withOwnTexts(IMPORT_TEXTS, texts);
  return (
    <SettingsGroup>
      <SettingsRow label={words.row} hint={words.hint}>
        <WriteButton
          type="button"
          variant={UIVariant.SECONDARY}
          onClick={onStart}
        >
          {words.start}
        </WriteButton>
      </SettingsRow>
    </SettingsGroup>
  );
};

/**
 * İçe aktarma (7.2): what is imported, then `ImportWizard` over the engine's record: the file is
 * read by main, its columns matched, every row checked before anything is written, and the whole
 * import taken back in one step.
 */
const ImportPage = ({
  onDone,
  channel = TRANSFER_CHANNELS.kinds,
  texts,
}: {
  /**
   * After an import is written, given up or taken back with "Geri al", with which of them it was
   * (7.3). The page itself starts again after the first two; an import already under way when an
   * earlier one is taken back goes on. Every open screen reads again after the last (8.11).
   */
  onDone?: (outcome: ImportOutcome) => void;
  /** Default engine-kit's `transfer.import.kinds`. */
  channel?: string;
  texts?: ImportTexts;
}): ReactElement => {
  const words = withOwnTexts(IMPORT_TEXTS, texts);
  const { call, client, recordOf, terms } = useEngine();
  const load = useLoad(
    () => call<readonly { kind: string; label: string }[]>(channel),
    [channel]
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const { restored, takenBack } = useContext(RestoreContext);
  const isOnScreen = useOnScreen();
  const kinds = (load.data ?? []).flatMap(({ kind, label }) => {
    const definition = recordOf(kind);
    return definition === undefined ? [] : [{ kind, label, definition }];
  });
  const current = kinds.find(({ kind }) => kind === chosen) ?? kinds[0];
  const pick = async (): Promise<ImportSheet | null> => {
    // The times too: engine-kit reads a cell for its field, a day out of a moment (2.14).
    const { fileName, sheets, error } = await client.transfer.readSheet({
      withTime: true,
    });
    if (error !== null) throw new Error(error);
    if (fileName === null) {
      toast.info(words.cancelled);
      return null;
    }
    // A workbook may open with an empty sheet: only those with rows can be read.
    const filled = sheets
      .filter((sheet) => sheet.rows.length > 0)
      .map(({ name, rows: [header = [], ...rows] }) => ({
        name,
        headers: header.map((cell) => (cell === null ? "" : String(cell))),
        rows,
      }));
    const [first] = filled;
    if (first === undefined) throw new Error(words.emptyFile);
    return {
      fileName,
      headers: first.headers,
      rows: first.rows,
      ...(filled.length < 2 ? {} : { sheets: filled }),
    };
  };
  const end = (outcome: ImportOutcome): void => {
    if (outcome === "undone") {
      // Still here, the page keeps the next file already chosen; whoever went on gets a fresh screen.
      if (isOnScreen()) restored();
      else takenBack();
    } else setRound((value) => value + 1);
    onDone?.(outcome);
  };
  if (current === undefined)
    return (
      <Page title={words.title} layout="scroll" testId="import">
        <PatternState
          isLoading={load.data === null}
          error={load.error}
          onRetry={load.reload}
          isEmpty
          empty={{ title: words.none }}
        >
          {null}
        </PatternState>
      </Page>
    );
  return (
    <ImportWizard
      key={round}
      definition={current.definition}
      terms={recordTerms(current.definition, terms)}
      client={createRecordClient(current.definition, client.answer)}
      pickImport={pick}
      onDone={end}
      onCancel={() => end("cancelled")}
      {...(kinds.length < 2
        ? {}
        : {
            intro: (
              <ContentCard title={words.what}>
                <ChipGroup
                  label={words.what}
                  value={current.kind}
                  onChange={(kind) => {
                    if (kind !== null) setChosen(kind);
                  }}
                  options={kinds.map(({ kind, label }) => ({
                    value: kind,
                    label,
                  }))}
                />
              </ContentCard>
            ),
          })}
    />
  );
};

export type { ImportOutcome };
export { IMPORT_TEXTS, ImportPage, ImportSettings };
