import { SETTINGS_NAMES } from "@handijitcom/qa";
import { describe, expect, test } from "vitest";

import { SETTINGS_SECTION_NAMES } from "../../lib/react/settings/settings-sections";

describe("SETTINGS_SECTION_NAMES", () => {
  // The qa gate reports a section it does not know in every program, so the two lists move together:
  // qa is released with the new name first, then this package.
  test("should be the list the qa gate knows", () => {
    expect(Object.values(SETTINGS_SECTION_NAMES).sort()).toEqual(
      [...SETTINGS_NAMES].sort()
    );
  });
});
