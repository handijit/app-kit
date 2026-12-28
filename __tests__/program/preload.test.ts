import { describe, expect, test, vi } from "vitest";

const { exposeBridge } = vi.hoisted(() => ({ exposeBridge: vi.fn() }));
vi.mock("@handijitcom/electron/preload", () => ({
  exposeBridge,
  withUpdateChannels: <T extends { invoke: object; events: object }>(
    channels: T
  ) => ({
    invoke: { ...channels.invoke, "update:get-state": true },
    events: { ...channels.events, "update:state-changed": true },
  }),
}));

import {
  exposeProgramBridge,
  PROGRAM_BRIDGE_CHANNELS,
} from "../../lib/preload";

describe("exposeProgramBridge", () => {
  test("should expose the program's, the updater's and the license's channels, and an extension's beside them", () => {
    exposeProgramBridge();
    expect(exposeBridge).toHaveBeenLastCalledWith(PROGRAM_BRIDGE_CHANNELS);
    expect(Object.keys(PROGRAM_BRIDGE_CHANNELS.invoke)).toEqual(
      expect.arrayContaining([
        "program:invoke",
        "backup:list",
        "update:get-state",
        "license:get-state",
        "license:activate",
        "license:check",
      ])
    );
    expect(Object.keys(PROGRAM_BRIDGE_CHANNELS.invoke)).not.toContain(
      "auth:sign-in"
    );
    exposeProgramBridge({
      invoke: { "outputs:print": true },
      events: { "outputs:done": true },
    });
    const last = exposeBridge.mock.lastCall?.[0] as {
      invoke: Record<string, true>;
      events: Record<string, true>;
    };
    expect(last.invoke).toMatchObject({
      "outputs:print": true,
      "program:invoke": true,
    });
    expect(last.events).toMatchObject({
      "outputs:done": true,
      "license:state-changed": true,
    });
    exposeProgramBridge({ invoke: { "intake:signature": true } });
    expect(
      (exposeBridge.mock.lastCall?.[0] as { events: Record<string, true> })
        .events
    ).toEqual({
      "program:changed": true,
      "program:wrote": true,
      "update:state-changed": true,
      "license:state-changed": true,
    });
  });
});
