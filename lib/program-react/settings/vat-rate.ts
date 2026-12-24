import {
  isVatRate,
  ProgramRefusalError,
  VAT_RATE_SETTING,
} from "@handijitcom/app-kit";
import type { ProgramClient } from "@handijitcom/app-kit";
import { SETTINGS_CHANNELS } from "@handijitcom/engine-kit";

import { useProgramClient } from "../program-context";
import { useLoad } from "../use-load";

/** The rate as it stands and the version a change is saved over (null: the program's own). */
type VatRateEntry = { readonly value: number; readonly version: number | null };

/** Reads the company's VAT rate; null in a program that has none. */
const readVatRate = async (
  client: ProgramClient
): Promise<VatRateEntry | null> => {
  try {
    const entries = await client.run<
      | Partial<Record<string, { value: unknown; version: number | null }>>
      | null
      | undefined
    >(SETTINGS_CHANNELS.get, { keys: [VAT_RATE_SETTING] });
    const entry = entries?.[VAT_RATE_SETTING];
    return entry !== undefined && isVatRate(entry.value)
      ? { value: entry.value, version: entry.version }
      : null;
  } catch (error) {
    // A program without a settings table has no rate either.
    if (
      error instanceof ProgramRefusalError &&
      error.details?.["reason"] === "channelUnknown"
    )
      return null;
    throw error;
  }
};

/** Saves the rate and answers what a later change is saved over. */
const saveVatRate = async (
  client: ProgramClient,
  value: number,
  version: number | null
): Promise<VatRateEntry> => ({
  value,
  version: await client.run<number>(SETTINGS_CHANNELS.save, {
    key: VAT_RATE_SETTING,
    value,
    ...(version === null ? {} : { version }),
  }),
});

/**
 * The company's VAT rate on a page (8.21), for a card form that says what an empty rate means ("%20,
 * Firma ayarından"); null while it is read and in a program without one. What is written takes the
 * rate in the data process (`companyVatRate`), not from here.
 */
const useCompanyVatRate = (): number | null => {
  const client = useProgramClient();
  return useLoad(() => readVatRate(client), []).data?.value ?? null;
};

export { readVatRate, saveVatRate, useCompanyVatRate };
export type { VatRateEntry };
