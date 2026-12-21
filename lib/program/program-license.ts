import { createLicense, createLocalLicense } from "@handijitcom/license/main";
import type { License } from "@handijitcom/license/main";

/** The part of a build target (`@handijitcom/electron/build`) the license depends on. */
type LicenseTarget = {
  readonly license: "test" | "handijit";
  /** handijit-api's address, where the production license is checked. */
  readonly apiBaseUrl: string;
};

/**
 * A program's license for its build target (ORTAK section 11): the production build asks for the
 * key Han Dijit gives and checks it online; a local build runs offline on a license made at
 * start by a throwaway key, which a production build never trusts.
 */
const programLicense = (
  target: LicenseTarget,
  program: { readonly product: string; readonly version: string }
): License => {
  const { product, version: appVersion } = program;
  return target.license === "handijit"
    ? createLicense({ product, appVersion, apiBaseUrl: target.apiBaseUrl })
    : createLocalLicense({ product, appVersion });
};

export type { LicenseTarget };
export { programLicense };
