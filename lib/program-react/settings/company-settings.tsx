import { ProgramRefusalError } from "@handijitcom/app-kit";
import { PatternState } from "@handijitcom/app-kit/react";
import { COMPANY_CHANNELS } from "@handijitcom/engine-kit";
import type { CompanyDetails } from "@handijitcom/engine-kit";
import {
  Field,
  formatPhone,
  FormGrid,
  FormGridItem,
  Input,
  toast,
} from "@handijitcom/ui";
import { useState } from "react";
import { flushSync } from "react-dom";

import { CompanyLogoSettings } from "../company-logo-settings";
import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";
import type { SettingsSectionState } from "./use-settings-form";

type CompanyField = Exclude<keyof CompanyDetails, "version">;
type CompanyForm = Readonly<Record<CompanyField, string>>;
type CompanyRow = CompanyDetails & { readonly version: number };

const COMPANY_SETTINGS_TEXTS = Object.freeze({
  name: "Firma adı",
  legal_name: "Ünvan",
  tax_office: "Vergi dairesi",
  tax_number: "Vergi no",
  phone: "Telefon",
  email: "E-posta",
  address: "Adres",
  district: "İlçe",
  city: "İl",
  postal_code: "Posta kodu",
  first_name: "Sahibin adı",
  last_name: "Sahibin soyadı",
  nameRequired: "Firma adını yazın.",
  saved: "Firma bilgileri kaydedildi.",
});

/** The fields in the form's order, with the columns each takes. */
const FIELDS: readonly (readonly [CompanyField, 4 | 6 | 12])[] = [
  ["name", 6],
  ["legal_name", 6],
  ["tax_office", 6],
  ["tax_number", 6],
  // Beside the T.C. number that asks for them.
  ["first_name", 6],
  ["last_name", 6],
  ["phone", 6],
  ["email", 6],
  ["address", 12],
  ["district", 4],
  ["city", 4],
  ["postal_code", 4],
];

/** The owner's names: only a company identified by its owner's T.C. number (11 digits) has them. */
const OWNER_FIELDS: ReadonlySet<CompanyField> = new Set([
  "first_name",
  "last_name",
]);

const formOf = (company: CompanyDetails | null): CompanyForm =>
  Object.fromEntries(
    FIELDS.map(([field]) => {
      const value = company?.[field] ?? "";
      return [
        field,
        field === "phone" && value !== "" ? formatPhone(value) : value,
      ];
    })
  ) as CompanyForm;

/**
 * Ayarlar › Firma, the same in every program (7.2, ORTAK §15): the company and its logo that head
 * every printout, over engine-kit's company channels. Spread into the page's section:
 * `{ id: "company", ...useCompanySettings() }`. A refusal (a tax number that does
 * not check) stands under its field.
 */
const useCompanySettings = ({
  channels,
  texts,
}: {
  channels?: Partial<Record<"get" | "save", string>>;
  texts?: OwnTexts<typeof COMPANY_SETTINGS_TEXTS>;
} = {}): SettingsSectionState => {
  const client = useProgramClient();
  const names = { ...COMPANY_CHANNELS, ...channels };
  const words = withOwnTexts(COMPANY_SETTINGS_TEXTS, texts);
  const ask = (): Promise<CompanyRow | null> =>
    client.run<CompanyRow | null>(names.get);
  const load = useLoad(ask, [names.get]);
  // What was typed and saved over the answer read; a new answer starts over from itself.
  const [own, setOwn] = useState<{
    readonly answer: CompanyRow | null;
    readonly stored: CompanyRow | null;
    readonly form: CompanyForm;
  } | null>(null);
  const edit =
    own !== null && own.answer === load.data
      ? own
      : { answer: load.data, stored: load.data, form: formOf(load.data) };
  const { stored, form } = edit;
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [isSaving, setSaving] = useState(false);
  const before = formOf(stored);
  const isReady = !load.isLoading && load.error === null;
  const save = async (): Promise<void> => {
    if (form.name.trim() === "") {
      setErrors({ name: words.nameRequired });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const saved = await client.run<CompanyRow>(names.save, {
        ...(stored === null ? {} : { version: stored.version }),
        ...Object.fromEntries(
          FIELDS.map(([field]) => [field, form[field].trim() || null])
        ),
      });
      // Drawn before the notice: whoever goes on as soon as it shows is not asked about saved work.
      flushSync(() => {
        setOwn((now) => ({
          answer: edit.answer,
          stored: saved,
          // What was typed while it was saving stays.
          form: now !== null && now.form !== form ? now.form : formOf(saved),
        }));
        setSaving(false);
      });
      toast.success(words.saved);
    } catch (error) {
      const fields = error instanceof ProgramRefusalError ? error.fields : [];
      const shown = fields.filter(({ field }) =>
        FIELDS.some(([known]) => known === field)
      );
      if (shown.length > 0)
        setErrors(
          Object.fromEntries(
            shown.map(({ field, message }) => [field, message])
          )
        );
      else toast.error(sayError(error));
      if (
        error instanceof ProgramRefusalError &&
        error.code === "VERSION_CONFLICT"
      )
        setOwn({ ...edit, stored: await ask().catch(() => stored) });
    }
    setSaving(false);
  };
  const isOwner = form.tax_number.replace(/\s/g, "").length === 11;
  return {
    isDirty: isReady && FIELDS.some(([field]) => form[field] !== before[field]),
    isSaving,
    onSave: save,
    content: (
      <PatternState
        isLoading={load.isLoading}
        error={load.error}
        onRetry={load.reload}
      >
        <FormGrid>
          {FIELDS.filter(
            ([field]) =>
              isOwner ||
              !OWNER_FIELDS.has(field) ||
              // A refused name is never hidden.
              errors[field] !== undefined
          ).map(([field, span]) => (
            <FormGridItem key={field} span={span}>
              <Field
                label={words[field]}
                isRequired={field === "name"}
                error={errors[field]}
              >
                {(props) => (
                  <Input
                    {...props}
                    {...(field === "phone" ? { type: "tel" } : {})}
                    value={form[field]}
                    onChange={(event) =>
                      setOwn({
                        ...edit,
                        form: { ...form, [field]: event.target.value },
                      })
                    }
                  />
                )}
              </Field>
            </FormGridItem>
          ))}
          <FormGridItem span={12}>
            {/* Printed only (ORTAK §15): its own save, at once; not part of this form. */}
            <CompanyLogoSettings />
          </FormGridItem>
        </FormGrid>
      </PatternState>
    ),
  };
};

export { COMPANY_SETTINGS_TEXTS, useCompanySettings };
