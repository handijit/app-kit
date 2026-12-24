/**
 * Ayarlar › Firma › "KDV oranı" (8.21, TASARIM §6): the key of the engine's settings table it is kept
 * under. The value is a whole number of hundredths of a percent: 2000 is %20, 0 is %0.
 */
const VAT_RATE_SETTING = "company.vat_rate";

/** The highest rate: %100. */
const VAT_RATE_MAX = 10_000;

const isVatRate = (value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 0 &&
  (value as number) <= VAT_RATE_MAX;

/**
 * The company's VAT rate in the data process, as it is now: what the user saved, else the program's
 * own. Read it when a line is written, never before: the line then keeps its rate. It is for a line
 * whose card and card's group have no rate; the law's own rates stay the engine's rules.
 *
 * `settings` is the engine's `createSettingStore`, made with the program's rate among its defaults:
 * `defaults: { [VAT_RATE_SETTING]: 2_000 }`. An engine that gives none has no such rate: null.
 * @example
 * const rate = card.vatRate ?? group.vatRate ?? companyVatRate(settings);
 */
const companyVatRate = (settings: {
  readonly read: (key: string) => unknown;
}): number | null => {
  const value = settings.read(VAT_RATE_SETTING);
  if (value === null || value === undefined) return null;
  if (!isVatRate(value))
    throw new TypeError(
      `app-kit: "${VAT_RATE_SETTING}" must be a whole number from 0 to ${String(VAT_RATE_MAX)}`
    );
  return value;
};

export { companyVatRate, isVatRate, VAT_RATE_MAX, VAT_RATE_SETTING };
