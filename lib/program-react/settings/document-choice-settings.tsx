import {
  PatternState,
  SettingsGroup,
  useReadOnly,
} from "@handijitcom/app-kit/react";
import { Field, Switch, Textarea, toast } from "@handijitcom/ui";
import { useState } from "react";

import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";
import { useEditOver } from "./use-edit-over";
import type { SettingsSectionState } from "./use-settings-form";

/** doc-template 1.7's `DOCUMENT_CHOICE_CHANNELS`: a page's bundle need not carry the package. */
const DOCUMENT_CHOICE_CHANNELS = Object.freeze({
  get: "core.document.choices",
  save: "core.document.choices.save",
} as const);

/** doc-template 1.7's `DOCUMENT_NOTE_LENGTH`. */
const NOTE_LENGTH = 400;

type SwitchedChoice = "logo" | "phone" | "signs" | "vat" | "photos";
type Choices = Readonly<Record<SwitchedChoice, boolean>> & {
  readonly note: string;
};
/** What both channels answer (doc-template's `DocumentChoicesAnswer`). */
type Answer = {
  readonly choices: Choices;
  readonly offered: readonly (SwitchedChoice | "note")[];
};

const DOCUMENT_CHOICE_TEXTS = Object.freeze({
  intro:
    "Seçimleriniz bundan sonra keseceğiniz belgelerde geçerlidir. Kesilmiş belgeler değişmez. Yasanın zorunlu tuttuğu alanlar kapatsanız da basılır.",
  rows: Object.freeze({
    logo: { label: "Logo", hint: "Belgenin başında firma logonuz." },
    phone: { label: "Telefon", hint: "Belgenin altında telefon numaranız." },
    signs: { label: "İmza alanı", hint: "Belgenin altında boş imza kutuları." },
    vat: {
      label: "KDV sütunu",
      hint: "Satırlardaki KDV oranı. Toplamda KDV yine yazar.",
    },
    photos: { label: "Fotoğraflar", hint: "Kayda eklediğiniz fotoğraflar." },
  } satisfies Record<SwitchedChoice, { label: string; hint: string }>),
  note: "Belgenin altına yazılan not",
  noteHint:
    "Garanti koşulu, teşekkür ya da çalışma saatleri gibi. Boş kalabilir.",
  noteTooLong: `En çok ${String(NOTE_LENGTH)} karakter yazılabilir.`,
  saved: "Kaydedildi.",
});

type Edit = { readonly answer: Answer; readonly form: Choices };
type TypedChoices = {
  readonly answer: Answer | null;
  readonly patch: Partial<Choices>;
};

/**
 * Ayarlar › Belge seçenekleri (8.16, ORTAK §15): what the program's documents print, over
 * doc-template's `documentChoiceOps`. Only what at least one of the documents offers is shown. Spread
 * into the page's section: `{ id: "documents", ...useDocumentChoiceSettings() }`.
 */
const useDocumentChoiceSettings = (): SettingsSectionState => {
  const client = useProgramClient();
  const isReadOnly = useReadOnly() !== null;
  const words = DOCUMENT_CHOICE_TEXTS;
  const load = useLoad(
    () => client.run<Answer>(DOCUMENT_CHOICE_CHANNELS.get),
    []
  );
  const [saved, setSaved] = useState<Edit | null>(null);
  // Only what was touched: a choice made elsewhere meanwhile is not written back.
  const [typed, setTyped] = useEditOver<TypedChoices>(load.data, () => true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  // What was saved stands over the answer it was typed on; a new answer (a restore) starts anew.
  const answer =
    saved !== null && saved.answer === load.data
      ? { ...saved.answer, choices: saved.form }
      : load.data;
  const form = answer === null ? null : { ...answer.choices, ...typed?.patch };
  const change = (patch: Partial<Choices>): void => {
    setError(null);
    setTyped({
      answer: load.data,
      patch: { ...typed?.patch, ...patch },
    });
  };
  const save = async (): Promise<void> => {
    if (form === null) return;
    if (form.note.trim().length > NOTE_LENGTH) {
      setError(words.noteTooLong);
      return;
    }
    setSaving(true);
    try {
      const next = await client.run<Answer>(
        DOCUMENT_CHOICE_CHANNELS.save,
        form
      );
      setSaved({ answer: load.data as Answer, form: next.choices });
      setTyped(null);
      toast.success(words.saved);
    } catch (cause) {
      toast.error(sayError(cause));
    } finally {
      setSaving(false);
    }
  };
  return {
    isDirty: JSON.stringify(form) !== JSON.stringify(answer?.choices ?? null),
    isSaving,
    onSave: save,
    content: (
      <PatternState
        isLoading={form === null}
        error={load.error}
        onRetry={load.reload}
      >
        {form !== null && answer !== null && (
          <div className="hd-document-choices">
            <p className="hd-app-key__text">{words.intro}</p>
            <SettingsGroup>
              {answer.offered.map((choice) =>
                choice === "note" ? null : (
                  <div key={choice} className="hd-settings-block">
                    <Switch
                      isLabelFirst
                      label={words.rows[choice].label}
                      hint={words.rows[choice].hint}
                      checked={form[choice]}
                      disabled={isReadOnly}
                      onChange={(event) =>
                        change({ [choice]: event.target.checked })
                      }
                    />
                  </div>
                )
              )}
            </SettingsGroup>
            {answer.offered.includes("note") && (
              <Field
                label={words.note}
                hint={words.noteHint}
                error={error ?? undefined}
              >
                {(props) => (
                  <Textarea
                    {...props}
                    rows={3}
                    value={form.note}
                    disabled={isReadOnly}
                    onChange={(event) => change({ note: event.target.value })}
                  />
                )}
              </Field>
            )}
          </div>
        )}
      </PatternState>
    ),
  };
};

export {
  DOCUMENT_CHOICE_CHANNELS,
  DOCUMENT_CHOICE_TEXTS,
  useDocumentChoiceSettings,
};
