import {
  Field,
  FormGrid,
  FormGridItem,
  MoneyInput,
  PercentInput,
  ScaledInput,
} from "@handijitcom/ui";

import { useSettingsForm } from "./use-settings-form";
import type { SettingsSectionState } from "./use-settings-form";

/** A number of a setting: its key, its words and between what it stands. */
type NumberSetting = {
  readonly key: string;
  readonly label: string;
  readonly hint?: string;
  /** Default a whole number; money is kuruş, a percentage hundredths of one. */
  readonly kind?: "money" | "percent" | "whole";
  readonly min: number;
  readonly max: number;
  /** What a value outside them is told. */
  readonly refusal: string;
};

/** A "Kurallar" section of numbers (8.3), to spread into a `RulesPanel` section. */
const useNumberSettings = (
  numbers: readonly NumberSetting[]
): SettingsSectionState => {
  const settings = useSettingsForm<Readonly<Record<string, number | null>>>({
    keys: numbers.map(({ key }) => key),
    read: (values) =>
      Object.fromEntries(
        numbers.map(({ key }) => [key, (values[key] ?? null) as number | null])
      ),
    write: (form) => form,
    check: (form) =>
      Object.fromEntries(
        numbers.flatMap(({ key, min, max, refusal }) => {
          const value = form[key] as number | null;
          return value === null || value < min || value > max
            ? [[key, refusal]]
            : [];
        })
      ),
  });
  const { errors, form } = settings;
  return {
    isDirty: settings.isDirty,
    isSaving: settings.isSaving,
    onSave: settings.save,
    content: (
      <FormGrid>
        {numbers.map(({ key, label, hint, kind = "whole" }) => (
          <FormGridItem key={key} span={6}>
            <Field label={label} hint={hint} error={errors[key]}>
              {(control) => {
                const props = {
                  ...control,
                  disabled: form === null,
                  value: form?.[key] ?? null,
                  onChange: (value: number | null) =>
                    settings.setForm({ ...form, [key]: value }),
                };
                return kind === "money" ? (
                  <MoneyInput {...props} minorDigits={2} currency="TL" />
                ) : kind === "percent" ? (
                  <PercentInput {...props} />
                ) : (
                  <ScaledInput {...props} scaleDigits={0} />
                );
              }}
            </Field>
          </FormGridItem>
        ))}
      </FormGrid>
    ),
  };
};

export type { NumberSetting };
export { useNumberSettings };
