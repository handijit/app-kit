// The preload entry (sandboxed, bundled into the program's one CommonJS preload): a program's
// bridge in one call.
import { PROGRAM_CHANNELS } from "@handijitcom/app-kit";
import {
  exposeBridge,
  withUpdateChannels,
} from "@handijitcom/electron/preload";
import { withLicenseChannels } from "@handijitcom/license";

/** Every channel a program's page reaches: the program's, the updater's, the license's. */
const PROGRAM_BRIDGE_CHANNELS = withLicenseChannels(
  withUpdateChannels(PROGRAM_CHANNELS)
);

/** A program's or an engine's own main-side channels (`startProgram`'s `extension`). */
type ProgramBridgeExtra = {
  readonly invoke: Readonly<Record<string, true>>;
  readonly events?: Readonly<Record<string, true>>;
};

/**
 * Exposes `window.desktop` with a program's channels (`startProgram`'s main), and an
 * extension's channels when given.
 */
const exposeProgramBridge = (extra?: ProgramBridgeExtra): void => {
  exposeBridge(
    extra === undefined
      ? PROGRAM_BRIDGE_CHANNELS
      : {
          invoke: { ...PROGRAM_BRIDGE_CHANNELS.invoke, ...extra.invoke },
          events: { ...PROGRAM_BRIDGE_CHANNELS.events, ...extra.events },
        }
  );
};

export type { ProgramBridgeExtra };
export { exposeProgramBridge, PROGRAM_BRIDGE_CHANNELS };
