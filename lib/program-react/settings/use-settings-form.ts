import { ProgramRefusalError } from "@handijitcom/app-kit";
import { SETTINGS_CHANNELS } from "@handijitcom/engine-kit";
import { toast } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";

import { useAnsweredErrors } from "../forms/use-answered-fields";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";

/** A settings section to spread into a `SettingsPage` section. */
type SettingsSectionState = {
  readonly content: ReactNode;
  readonly onSave: () => Promise<void>;
  readonly isDirty: boolean;
  readonly isSaving: boolean;
};

type Entry = { readonly value: unknown; readonly version?: number | null };
type Entries = Readonly<Record<string, Entry>>;

type SettingsFormOptions<Form> = {
  /** The settings the section edits. */
  readonly keys: readonly string[];
  /** The form out of the stored values (undefined for a setting that has none). */
  readonly read: (values: Readonly<Record<string, unknown>>) => Form;
  /** The settings' values out of the form. */
  readonly write: (form: Form) => Readonly<Record<string, unknown>>;
  /** What is wrong with the form, by field; saving waits for none. */
  readonly check?: (form: Form) => Readonly<Record<string, string>>;
  /** Default engine-kit's `core.settings.get` and `core.settings.save`. */
  readonly channels?: Partial<Record<"get" | "save", string>>;
  /** What saving says. Default "Kaydedildi.". */
  readonly savedText?: string;
};

type SettingsForm<Form> = {
  /** The form, or null while the settings are read. */
  readonly form: Form | null;
  readonly setForm: (form: Form) => void;
  /**
   * The problems by field: `check`'s names; the engine's refusal of a value under its setting's
   * key (`messaging.text.ready`), of a part of it under `key.part`.
   */
  readonly errors: Readonly<Record<string, string>>;
  readonly isDirty: boolean;
  readonly isSaving: boolean;
  readonly save: () => Promise<void>;
  /** Why the settings could not be read, and the way to try again. */
  readonly loadError: string | null;
  readonly reload: () => void;
};

/** The form over the answer it was read from. */
type Edit<Form> = {
  readonly answer: Entries;
  /** The values and versions known to be stored. */
  readonly entries: Entries;
  readonly stored: Form;
  readonly form: Form;
};

const same = (one: unknown, other: unknown): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

/**
 * The settings a section edits, as read and as typed (7.2): saving writes only the ones that
 * changed, each over the version it was read at, so a value written elsewhere meanwhile is
 * refused instead of overwritten; the refusal is shown and the next save goes over the new one.
 */
const useSettingsForm = <Form>({
  keys,
  read,
  write,
  check,
  channels,
  savedText = "Kaydedildi.",
}: SettingsFormOptions<Form>): SettingsForm<Form> => {
  const client = useProgramClient();
  const names = { ...SETTINGS_CHANNELS, ...channels };
  const ask = (): Promise<Entries> =>
    client.run<Entries>(names.get, { keys: [...keys] });
  const load = useLoad(ask, [names.get, ...keys]);
  const formOf = (from: Entries): Form =>
    read(Object.fromEntries(keys.map((key) => [key, from[key]?.value])));
  // What was typed and saved over the answer read; a new answer starts over from itself.
  const [own, setOwn] = useState<Edit<Form> | null>(null);
  const edit =
    own !== null && own.answer === load.data
      ? own
      : load.data === null
        ? null
        : {
            answer: load.data,
            entries: load.data,
            stored: formOf(load.data),
            form: formOf(load.data),
          };
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  useAnsweredErrors(errors, setErrors);
  const [isSaving, setSaving] = useState(false);
  const save = async (): Promise<void> => {
    if (edit === null) return;
    const { form } = edit;
    const problems = check?.(form) ?? {};
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    setSaving(true);
    let { entries, stored } = edit;
    let key = "";
    let isSaved = false;
    try {
      const before = write(stored);
      for (const [name, value] of Object.entries(write(form))) {
        key = name;
        if (same(value, before[name])) continue;
        const version = entries[name]?.version;
        const next = await client.run<number>(names.save, {
          key: name,
          value,
          ...(version === null || version === undefined ? {} : { version }),
        });
        entries = { ...entries, [name]: { value, version: next } };
      }
      stored = form;
      isSaved = true;
    } catch (error) {
      const fields = error instanceof ProgramRefusalError ? error.fields : [];
      const named = fields.flatMap(({ field, message }) =>
        field === "value" || field.startsWith("value.")
          ? [[`${key}${field.slice("value".length)}`, message] as const]
          : []
      );
      if (named.length > 0) setErrors(Object.fromEntries(named));
      else toast.error(sayError(error));
      if (
        error instanceof ProgramRefusalError &&
        error.code === "VERSION_CONFLICT"
      )
        entries = await ask().catch(() => entries);
      // What was written before the refusal is stored; the rest is still to save.
      stored = formOf(entries);
    }
    // What was typed while it was saving stays.
    // Drawn before the notice: whoever goes on as soon as it shows is not asked about saved work.
    flushSync(() => {
      setOwn((now) => ({ ...(now ?? edit), entries, stored }));
      setSaving(false);
    });
    if (isSaved) toast.success(savedText);
  };
  return {
    form: edit?.form ?? null,
    setForm: (form) => {
      if (edit !== null) setOwn({ ...edit, form });
    },
    errors,
    isDirty: edit !== null && !same(edit.form, edit.stored),
    isSaving,
    save,
    loadError: load.error,
    reload: load.reload,
  };
};

export type { SettingsForm, SettingsFormOptions, SettingsSectionState };
export { useSettingsForm };
