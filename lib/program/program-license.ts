import { createLicense, createLocalLicense } from "@handijitcom/license/main";
import type { License, LocalLicenseOptions } from "@handijitcom/license/main";

/** The part of a build target (`@handijitcom/electron/build`) the license depends on. */
type LicenseTarget = {
  readonly license: "test" | "handijit";
  /** handijit-api's address, where the production license is checked. */
  readonly apiBaseUrl: string;
};

/** The license states a local build can be opened in (7.3). */
const LOCAL_LICENSE_STATES = [
  "active",
  "expiring",
  "expired",
  "revoked",
  "released",
  "activation",
] as const;

/**
 * `expiring`: ten days left. `expired`, `revoked`: read-only. `released`, `activation`: the
 * activation screen, the first with a license that was moved to another computer.
 */
type LocalLicenseState = (typeof LOCAL_LICENSE_STATES)[number];

const DAY_MS = 86_400_000;

const localOptions = (
  state: string
): Pick<LocalLicenseOptions, "isActivated" | "status" | "expiresAt"> => {
  switch (state as LocalLicenseState) {
    case "active":
      return {};
    case "expiring":
      return { expiresAt: Date.now() + 10 * DAY_MS };
    case "expired":
      return { expiresAt: Date.now() - DAY_MS };
    case "revoked":
      return { status: "revoked" };
    case "released":
      return { status: "released" };
    case "activation":
      return { isActivated: false };
    default:
      throw new Error(
        `Unknown local license state "${state}": ${LOCAL_LICENSE_STATES.join(", ")}`
      );
  }
};

/**
 * A program's license for its build target (ORTAK section 11): the production build asks for the
 * key Han Dijit gives and checks it online; a local build runs offline on a license made at
 * start by a throwaway key, which a production build never trusts. `localState` (7.3) opens a
 * local build in another state, to see the read-only program; a production build ignores it.
 */
const programLicense = (
  target: LicenseTarget,
  program: {
    readonly product: string;
    readonly version: string;
    /** One of `LOCAL_LICENSE_STATES`; empty or absent: active. Anything else throws. */
    readonly localState?: string;
  }
): License => {
  const { product, version: appVersion, localState = "" } = program;
  return target.license === "handijit"
    ? createLicense({ product, appVersion, apiBaseUrl: target.apiBaseUrl })
    : createLocalLicense({
        product,
        appVersion,
        ...localOptions(localState === "" ? "active" : localState),
      });
};

export type { LicenseTarget, LocalLicenseState };
export { LOCAL_LICENSE_STATES, programLicense };
