import { createEarlyInput } from "./early-input";
import type { EarlyInput, EarlyInputOptions } from "./early-input";

/** The page's one holder of early keys. */
let shared: EarlyInput | null = null;

/**
 * Installs the holder before anything else listens to the keyboard (in the renderer's entry,
 * before the first render): its listener must be the window's first, so that a held key reaches
 * no scanner detector or shortcut. Idempotent: a second call returns the first holder.
 */
const installEarlyInput = (options?: EarlyInputOptions): EarlyInput => {
  shared ??= createEarlyInput(options);
  return shared;
};

/** Removes the holder (tests, a page being torn down). */
const uninstallEarlyInput = (): void => {
  shared?.dispose();
  shared = null;
};

/** A screen that takes typing is opening: hold the keys until its field has the focus. */
const armEarlyInput = (): void => {
  shared?.arm();
};

/** Hands the held keys on to whatever has the focus now. */
const releaseEarlyInput = (): void => {
  shared?.release();
};

/** A screen's code is loading (`ScreenLoading`): hold the keys until it is there. */
const holdWhileLoading = (): (() => void) =>
  shared?.holdWhileLoading() ?? (() => undefined);

export {
  armEarlyInput,
  holdWhileLoading,
  installEarlyInput,
  releaseEarlyInput,
  uninstallEarlyInput,
};
