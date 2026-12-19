import { LicenseError } from "@handijitcom/license";
import { describe, expect, test, vi } from "vitest";

import { createProgramGuard } from "../../lib/program/program-guard";

const REFUSAL = "Geçerli bir lisans olmadan yeni kayıt yapılamaz.";

const licenseOf = (isWritable: boolean, thrown?: unknown) => ({
  isWritable: vi.fn(() => isWritable),
  require: vi.fn(() => {
    if (isWritable) return;
    throw (
      thrown ??
      new LicenseError("READ_ONLY", REFUSAL, { details: { reason: "expired" } })
    );
  }),
});

const guardOf = (license: ReturnType<typeof licenseOf>) =>
  createProgramGuard({
    license,
    writes: ["records:save", "records:import-commit"],
  });

describe("createProgramGuard", () => {
  test("should let every call through while the license writes", () => {
    const license = licenseOf(true);
    const guard = guardOf(license);
    expect(guard.check("records:list")).toBeNull();
    expect(guard.check("records:save")).toBeNull();
    expect(guard.check("records:import-commit")).toBeNull();
    expect(license.require).not.toHaveBeenCalled();
  });

  test("should refuse every write, and nothing else, while the license is read-only", () => {
    const license = licenseOf(false);
    const guard = guardOf(license);
    expect(guard.check("records:list")).toBeNull();
    expect(guard.check("records:save")).toEqual({
      ok: false,
      code: "READ_ONLY",
      message: REFUSAL,
      fields: [],
      details: { reason: "expired" },
    });
    expect(guard.check("records:import-commit")).toMatchObject({
      code: "READ_ONLY",
    });
    expect(license.require).toHaveBeenCalledTimes(2);
  });

  test("should let a write through when the license turns writable between the two asks", () => {
    const license = {
      isWritable: () => false,
      require: () => undefined,
    };
    expect(guardOf(license as never).check("records:save")).toBeNull();
  });

  test("should let a fault that is not the license's refusal through", () => {
    const fault = new Error("disk");
    expect(() =>
      guardOf(licenseOf(false, fault)).check("records:save")
    ).toThrow(fault);
  });
});
