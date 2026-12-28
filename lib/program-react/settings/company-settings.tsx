import { ProgramRefusalError, VAT_RATE_MAX } from "@handijitcom/app-kit";
import { PatternState } from "@handijitcom/app-kit/react";
import { COMPANY_CHANNELS } from "@handijitcom/engine-kit";
import type { CompanyDetails } from "@handijitcom/engine-kit";
import {
  Field,
  formatPhone,
  FormGrid,
  FormGridItem,
  Input,
  PercentInput,
  toast,
} from "@handijitcom/ui";
import { useState } from "react";
import { flushSync } from "react-dom";

import { useAnsweredErrors } from "../forms/use-answered-fields";
import { CompanyLogoSettings } from "../company-logo-settings";
import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";
import {
  BANK_ACCOUNT_TEXTS,
  BankAccountFields,
  checkBankAccounts,
  isSameAccounts,
  readBankAccounts,
  refusedAccounts,
  saveBankAccounts,
} from "./bank-accounts";
import type { BankAccounts, BankAccountsEntry } from "./bank-accounts";
import { useEditOver } from "./use-edit-over";
import type { SettingsSectionState } from "./use-settings-form";
import { readVatRate, saveVatRate } from "./vat-rate";
import type { VatRateEntry } from "./vat-rate";

type CompanyField = Exclude<keyof CompanyDetails, "version">;
type CompanyForm = Readonly<Record<CompanyField, string>>;
/** The bank accounts as typed over the answer they were read from. */
type BanksEdit = {
  readonly answer: BankAccountsEntry | null;
  readonly stored: BankAccountsEntry | null;
  readonly rows: BankAccounts;
};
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
  vat_rate: "KDV oranı",
  vatHint:
    "Kartında ya da grubunda ayrı oran olmayan ürün ve hizmetlerde kullanılır. Değiştirirseniz yeni kayıtlarda geçerli olur.",
  vatRequired: "KDV oranını yazın. KDV yoksa 0 yazın.",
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

type CompanyEdit = {
  readonly answer: CompanyRow | null;
  readonly stored: CompanyRow | null;
  readonly form: CompanyForm;
};
type VatEdit = {
  readonly answer: VatRateEntry | null;
  readonly stored: VatRateEntry | null;
  readonly rate: number | null;
};

const isEdited = ({ form, stored }: CompanyEdit): boolean => {
  const before = formOf(stored);
  return FIELDS.some(([field]) => form[field] !== before[field]);
};
const isRateEdited = ({ rate, stored }: VatEdit): boolean =>
  rate !== (stored?.value ?? null);
const areAccountsEdited = ({ rows, stored }: BanksEdit): boolean =>
  !isSameAccounts(rows, stored?.value ?? []);

/**
 * Ayarlar › Firma, the same in every program (7.2, ORTAK §15): the company and its logo that head
 * every printout, over engine-kit's company channels. Spread into the page's section:
 * `{ id: "company", ...useCompanySettings() }`. A refusal (a tax number that does
 * not check) stands under its field. "KDV oranı" (8.21) is there when the engine gives a default for
 * `VAT_RATE_SETTING`, filled in with it until the user writes another; "Banka hesapları" (8.32) when it
 * gives one for engine-kit's `BANK_ACCOUNTS_SETTING`.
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
  const [own, setOwn] = useEditOver<CompanyEdit>(load.data, isEdited);
  const edit = own ?? {
    answer: load.data,
    stored: load.data,
    form: formOf(load.data),
  };
  const { stored, form } = edit;
  const vat = useLoad(() => readVatRate(client), []);
  const [ownVat, setOwnVat] = useEditOver<VatEdit>(vat.data, isRateEdited);
  const vatEdit = ownVat ?? {
    answer: vat.data,
    stored: vat.data,
    rate: vat.data?.value ?? null,
  };
  const isVatChanged = isRateEdited(vatEdit);
  const banks = useLoad(() => readBankAccounts(client), []);
  const [ownBanks, setOwnBanks] = useEditOver<BanksEdit>(
    banks.data,
    areAccountsEdited
  );
  const banksEdit = ownBanks ?? {
    answer: banks.data,
    stored: banks.data,
    rows: banks.data?.value ?? [],
  };
  const areBanksChanged = areAccountsEdited(banksEdit);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  useAnsweredErrors(errors, setErrors);
  const [isSaving, setSaving] = useState(false);
  const loadError = load.error ?? vat.error ?? banks.error;
  const isLoading = load.isLoading || vat.isLoading || banks.isLoading;
  const isReady = !isLoading && loadError === null;
  const isChanged = isEdited(edit);
  /** Saves the rate over the version read; one saved elsewhere meanwhile is asked for once more. */
  const saveRate = async (rate: number): Promise<void> => {
    try {
      const stored = await saveVatRate(
        client,
        rate,
        vatEdit.stored?.version ?? null
      );
      flushSync(() => {
        setOwnVat((now) => ({
          answer: vatEdit.answer,
          stored,
          // What was typed while it was saving stays.
          rate: now !== null && now.rate !== rate ? now.rate : rate,
        }));
      });
    } catch (error) {
      if (
        error instanceof ProgramRefusalError &&
        (error.code === "VERSION_CONFLICT" ||
          error.fields.some(({ field }) => field === "version"))
      )
        setOwnVat({
          ...vatEdit,
          stored: await readVatRate(client).catch(() => vatEdit.stored),
        });
      throw error;
    }
  };
  /** The same for the bank accounts. */
  const saveBanks = async (): Promise<void> => {
    const { rows, stored } = banksEdit;
    // Drawn only when the program has them.
    const entry = stored as BankAccountsEntry;
    try {
      const version = await saveBankAccounts(client, rows, entry.version);
      flushSync(() => {
        setOwnBanks((now) => ({
          // What was typed while it was saving stays.
          ...(now as BanksEdit),
          stored: { ...entry, value: rows, version },
        }));
      });
    } catch (error) {
      if (
        error instanceof ProgramRefusalError &&
        error.code === "VERSION_CONFLICT"
      )
        setOwnBanks({
          ...banksEdit,
          stored: await readBankAccounts(client).catch(() => entry),
        });
      throw error;
    }
  };
  const save = async (): Promise<void> => {
    const missing = {
      ...(form.name.trim() === "" ? { name: words.nameRequired } : {}),
      ...(vatEdit.stored !== null && vatEdit.rate === null
        ? { vat_rate: words.vatRequired }
        : {}),
      ...checkBankAccounts(banksEdit.rows, BANK_ACCOUNT_TEXTS),
    };
    if (Object.keys(missing).length > 0) {
      setErrors(missing);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      if (isVatChanged) await saveRate(vatEdit.rate as number);
      if (areBanksChanged) await saveBanks();
      if ((isVatChanged || areBanksChanged) && !isChanged && stored !== null) {
        flushSync(() => setSaving(false));
        toast.success(words.saved);
        return;
      }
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
      const refused = {
        ...Object.fromEntries(
          shown.map(({ field, message }) => [field, message])
        ),
        ...refusedAccounts(banksEdit.rows, error),
      };
      if (Object.keys(refused).length > 0) setErrors(refused);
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
    isDirty: isReady && (isChanged || isVatChanged || areBanksChanged),
    isSaving,
    onSave: save,
    content: (
      <PatternState
        isLoading={isLoading}
        error={loadError}
        onRetry={() => {
          load.reload();
          vat.reload();
          banks.reload();
        }}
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
          {vatEdit.stored !== null && (
            <FormGridItem span={6}>
              <Field
                label={words.vat_rate}
                isRequired
                hint={words.vatHint}
                error={errors["vat_rate"]}
              >
                {(props) => (
                  <PercentInput
                    {...props}
                    value={vatEdit.rate}
                    max={VAT_RATE_MAX}
                    onChange={(rate) => setOwnVat({ ...vatEdit, rate })}
                  />
                )}
              </Field>
            </FormGridItem>
          )}
          {banksEdit.stored !== null && (
            <FormGridItem span={12}>
              <BankAccountFields
                rows={banksEdit.rows}
                suggested={banksEdit.stored.suggested}
                errors={errors}
                words={BANK_ACCOUNT_TEXTS}
                onChange={(rows, isMoved) => {
                  setOwnBanks({ ...banksEdit, rows });
                  if (isMoved)
                    setErrors(
                      Object.fromEntries(
                        Object.entries(errors).filter(
                          ([field]) => !field.startsWith("bank.")
                        )
                      )
                    );
                }}
              />
            </FormGridItem>
          )}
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
