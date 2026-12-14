// The preload entry (sandboxed, bundled into the program's one CommonJS preload): a program's
// bridge in one call.
import { PROGRAM_CHANNELS } from "@handijitcom/app-kit";
import {
  AUTH_CHANNELS,
  exposeBridge,
  withUpdateChannels,
} from "@handijitcom/electron/preload";
import { withSubscriptionChannels } from "@handijitcom/subscription";

/** Every channel a program's page reaches: the session's, the program's, the updater's, the subscription's. */
const PROGRAM_BRIDGE_CHANNELS = withSubscriptionChannels(
  withUpdateChannels({
    invoke: { ...AUTH_CHANNELS.invoke, ...PROGRAM_CHANNELS.invoke },
    events: { ...AUTH_CHANNELS.events, ...PROGRAM_CHANNELS.events },
  })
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
