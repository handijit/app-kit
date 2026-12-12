import { createFormat } from "./create-format";

// The program's Turkish formatters, ready to import one by one: the lira as "TL", days and
// times in Europe/Istanbul. `createFormat` makes another set for another locale, currency or
// company time zone.
const DEFAULT_FORMAT = createFormat();

/** `formatScaled(125000, 4)` → "12,5"; `formatScaled(125000, 4, { minDecimals: 2 })` → "12,50". */
const formatScaled = DEFAULT_FORMAT.formatScaled;
/** 125000 (`Qty4`) with 3 decimals → "12,5"; with 0 → "13"; with a unit "12,5 kg". */
const formatQuantity = DEFAULT_FORMAT.formatQuantity;
/** 123456 kuruş → "1.234,56". */
const formatKurus = DEFAULT_FORMAT.formatKurus;
/** 123456 → "1.234,56 TL"; with "USD" → "1.234,56 USD"; null → "–". */
const formatMoney = DEFAULT_FORMAT.formatMoney;
/** 123456 (`Price4`) → "12,3456"; 123000 → "12,30". */
const formatPrice = DEFAULT_FORMAT.formatPrice;
/** 34123456 (`Rate6`) → "34,123456". */
const formatRate = DEFAULT_FORMAT.formatRate;
/** 2000 (`Pct2`) → "%20"; 1250 → "%12,5". */
const formatPct = DEFAULT_FORMAT.formatPct;
/** 17925 (`Ppm`) → "%1,7925". */
const formatPpm = DEFAULT_FORMAT.formatPpm;
/** "2026-11-10" → "10.11.2026"; an instant on its Istanbul day. */
const formatDay = DEFAULT_FORMAT.formatDay;
/** An instant as "10.11.2026 14:05" in Istanbul. */
const formatDateTime = DEFAULT_FORMAT.formatDateTime;
/** "bugün", "dün", "3 gün önce", or the date. */
const formatRelativeDay = DEFAULT_FORMAT.formatRelativeDay;
/** "4,2 MB". */
const formatBytes = DEFAULT_FORMAT.formatBytes;

export {
  formatBytes,
  formatDateTime,
  formatDay,
  formatKurus,
  formatMoney,
  formatPct,
  formatPpm,
  formatPrice,
  formatQuantity,
  formatRate,
  formatRelativeDay,
  formatScaled,
};
