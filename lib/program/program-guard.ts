import type { Refusal } from "@handijitcom/engine-kit";
import { isLicenseError } from "@handijitcom/license";
import type { License } from "@handijitcom/license/main";

/** The license as the guard reads it (`createLicense` of `@handijitcom/license/main`). */
type GuardLicense = Pick<License, "isWritable" | "require">;

/** Options of `createProgramGuard`. */
type ProgramGuardOptions = {
  readonly license: GuardLicense;
  /** Every channel that writes: refused while the license is read-only (ORTAK section 11). */
  readonly writes: Iterable<string>;
};

/** The read-only mode in main, in front of every page call. */
type ProgramGuard = {
  /** Null: the call may go ahead; else the refusal it answers with. */
  readonly check: (channel: string) => Refusal | null;
};

/**
 * A program's license guard (ORTAK section 11): while the license is not in force (before the
 * activation, expired, revoked or released) every write is refused with the license's
 * `READ_ONLY` and its sentence, and nothing else (reading, reports, backups and exports stay
 * open).
 */
const createProgramGuard = ({
  license,
  writes,
}: ProgramGuardOptions): ProgramGuard => {
  const writeChannels = new Set(writes);
  return {
    check: (channel) => {
      if (!writeChannels.has(channel) || license.isWritable()) return null;
      try {
        license.require();
        return null;
      } catch (error) {
        if (!isLicenseError(error)) throw error;
        const { code, message, fields, details } = error.toJSON();
        return { ok: false, code, message, fields, details };
      }
    },
  };
};

export type { GuardLicense, ProgramGuard, ProgramGuardOptions };
export { createProgramGuard };
