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

/** Exposes `window.desktop` with a program's channels (`startProgram`'s main). */
const exposeProgramBridge = (): void => {
  exposeBridge(PROGRAM_BRIDGE_CHANNELS);
};

export { exposeProgramBridge, PROGRAM_BRIDGE_CHANNELS };
