import { COMMON_MESSAGE_MARKS } from "@handijitcom/app-kit";
import type { MessageTextDefinition } from "@handijitcom/app-kit";
import { PatternState } from "@handijitcom/app-kit/react";
import { Field, FormGrid, FormGridItem, Textarea } from "@handijitcom/ui";

import type { CommonMarks } from "../messages/messages";
import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useSettingsForm } from "./use-settings-form";
import type { SettingsSectionState } from "./use-settings-form";

const MESSAGE_TEXT_SETTINGS_TEXTS = Object.freeze({
  hint: (marks: string) => `${marks} her mesajda kendi değeriyle yazılır.`,
  required: "Mesaj metni boş kalmaz.",
  and: "ve",
});

/** The marks as the user writes them: "{müşteri}, {tarih} ve {firma}". */
const marksText = (marks: readonly string[], and: string): string => {
  const written = marks.map((mark) => `{${mark}}`);
  return `${written.slice(0, -1).join(", ")} ${and} ${written.at(-1) as string}`;
};

/**
 * Ayarlar › Mesaj metinleri (7.2, ORTAK §13): the program's ready texts WhatsApp opens with or the
 * user copies, each with the marks it fills. Spread into the page's section:
 * `{ id: "texts", label: "Mesaj metinleri", ...useMessageTextSettings({ texts }) }`.
 */
const useMessageTextSettings = ({
  texts,
  commonMarks,
  channels,
  words: ownWords,
}: {
  /** The program's ready texts; those of a module it does not have are left out by the engine. */
  texts: readonly MessageTextDefinition[];
  commonMarks?: CommonMarks;
  channels?: Partial<Record<"get" | "save", string>>;
  words?: OwnTexts<typeof MESSAGE_TEXT_SETTINGS_TEXTS>;
}): SettingsSectionState => {
  const words = withOwnTexts(MESSAGE_TEXT_SETTINGS_TEXTS, ownWords);
  const common = { ...COMMON_MESSAGE_MARKS, ...commonMarks };
  const keys = texts.map((text) => text.setting);
  const settings = useSettingsForm<Readonly<Record<string, string>>>({
    keys,
    read: (values) =>
      Object.fromEntries(
        keys.map((key) => {
          const value = values[key];
          return [key, typeof value === "string" ? value : ""];
        })
      ),
    write: (form) =>
      Object.fromEntries(
        Object.entries(form).map(([key, text]) => [key, text.trim()])
      ),
    check: (form) =>
      Object.fromEntries(
        Object.entries(form).flatMap(([key, text]) =>
          text.trim() === "" ? [[key, words.required]] : []
        )
      ),
    ...(channels === undefined ? {} : { channels }),
  });
  const { form, setForm, errors } = settings;
  return {
    isDirty: settings.isDirty,
    isSaving: settings.isSaving,
    onSave: settings.save,
    content: (
      <PatternState
        isLoading={form === null}
        error={settings.loadError}
        onRetry={settings.reload}
      >
        {form !== null && (
          <FormGrid>
            {texts.map((text) => (
              <FormGridItem key={text.setting} span={12}>
                <Field
                  label={text.label}
                  hint={words.hint(
                    marksText(
                      [
                        common.recipient,
                        ...text.marks,
                        common.company,
                        common.phone,
                      ],
                      words.and
                    )
                  )}
                  error={errors[text.setting]}
                >
                  {(props) => (
                    <Textarea
                      {...props}
                      rows={text.rows ?? 3}
                      value={form[text.setting]}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          [text.setting]: event.target.value,
                        })
                      }
                    />
                  )}
                </Field>
              </FormGridItem>
            ))}
          </FormGrid>
        )}
      </PatternState>
    ),
  };
};

export { MESSAGE_TEXT_SETTINGS_TEXTS, useMessageTextSettings };
