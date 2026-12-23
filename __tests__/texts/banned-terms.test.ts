import { DEFAULT_TERMS, scanText } from "@handijitcom/qa";
import { describe, expect, test } from "vitest";

import { DEFAULT_LABELS } from "../../lib/shared/labels/labels.constants";
import { RECORD_TEXTS } from "../../lib/records/texts";
import { RECORD_KEYS } from "../../lib/records/keys";
import {
  APP_KIT_UI_LABELS,
  CALENDAR_KEYS,
  COMPARISON_KEYS,
  DASHBOARD_KEYS,
  DOCUMENT_KEYS,
  KANBAN_KEYS,
  RETURN_ENTRY_KEYS,
  SALES_KEYS,
  SHELL_KEYS,
  TIMELINE_KEYS,
  WIZARD_KEYS,
} from "../../lib/react";
import * as programReact from "../../lib/program-react";

// A word's sample for a text with a hole: a name, a count, a date.
const SAMPLES = ["Örnek", 2, 3, 4] as const;

/** The texts whose hole is a list of names. */
const TAKES_NAMES = new Set(
  ["BACKUP_TEXTS", "ENCRYPTION_TEXTS"]
    .flatMap((name) => [`${name}.backupMissing`, `${name}.restoredMissing`])
    .concat("ERASE_TEXTS.missing")
);

/** Every text a default gives, with where it is, the sentences of functions filled with samples. */
const textsOf = (
  value: unknown,
  where: string
): { text: string; where: string }[] => {
  if (typeof value === "string") return [{ text: value, where }];
  if (typeof value === "function") {
    const made: unknown = (value as (...args: unknown[]) => unknown)(
      ...(TAKES_NAMES.has(where) ? [["Sözleşme.docx"]] : SAMPLES)
    );
    return textsOf(made, `${where}()`);
  }
  if (Array.isArray(value))
    return value.flatMap((item, index) =>
      textsOf(item, `${where}[${String(index)}]`)
    );
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, item]) =>
      textsOf(item, `${where}.${key}`)
    );
  return [];
};

const KEYS = {
  CALENDAR_KEYS,
  COMPARISON_KEYS,
  DASHBOARD_KEYS,
  DOCUMENT_KEYS,
  KANBAN_KEYS,
  RECORD_KEYS,
  RETURN_ENTRY_KEYS,
  SALES_KEYS,
  SHELL_KEYS,
  TIMELINE_KEYS,
  WIZARD_KEYS,
};

// TASARIM §9: the kit ships no word a user would not say ("Kart", "Hesap", "Modül"…); qa's
// `scanText` with `DEFAULT_TERMS` is the same check every program's screens pass.
describe("the kit's default texts", () => {
  const SOURCES: readonly (readonly [string, unknown])[] = [
    ["DEFAULT_LABELS", DEFAULT_LABELS],
    ["RECORD_TEXTS", RECORD_TEXTS],
    ["APP_KIT_UI_LABELS", APP_KIT_UI_LABELS],
    ...Object.entries(programReact).filter(([name]) => name.endsWith("_TEXTS")),
    ...Object.entries(KEYS).map(
      ([name, keys]) =>
        [name, keys.map(({ label, group }) => ({ label, group }))] as const
    ),
  ];

  test.each(SOURCES)(
    "%s uses no banned term",
    (name: string, value: unknown) => {
      const units = textsOf(value, name);

      expect(units.length).toBeGreaterThan(0);
      expect(
        scanText(units, { terms: DEFAULT_TERMS, formats: [], technical: false })
      ).toEqual([]);
    }
  );
});
