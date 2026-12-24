import { describe, expect, test } from "vitest";

import { companyVatRate, VAT_RATE_SETTING } from "../lib";

const settings = (value: unknown) => ({
  read: (key: string) => (key === VAT_RATE_SETTING ? value : "other"),
});

describe("companyVatRate", () => {
  test("should tell %0 from a program without a rate", () => {
    expect(companyVatRate(settings(2000))).toBe(2000);
    expect(companyVatRate(settings(0))).toBe(0);
    expect(companyVatRate(settings(null))).toBeNull();
  });

  test.each([20.5, -1, 10_001, "20"])("should refuse %s", (value) => {
    expect(() => companyVatRate(settings(value))).toThrow(VAT_RATE_SETTING);
  });
});
