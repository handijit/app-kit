import { describe, expect, test } from "vitest";

import { modifierLabel, platformOf } from "@handijitcom/app-kit";

describe("platformOf", () => {
  test("should read the platform from Chromium's user agent", () => {
    expect(
      platformOf(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
      )
    ).toBe("mac");
    expect(
      platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
    ).toBe("windows");
    expect(platformOf("Mozilla/5.0 (X11; Linux x86_64)")).toBe("other");
    expect(platformOf("")).toBe("other");
  });
});

describe("modifierLabel", () => {
  test("should write ⌘ on a Mac and Ctrl+ elsewhere", () => {
    expect(modifierLabel("mac")).toBe("⌘");
    expect(modifierLabel("windows")).toBe("Ctrl+");
    expect(modifierLabel("other")).toBe("Ctrl+");
  });
});
