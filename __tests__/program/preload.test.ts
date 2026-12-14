import { describe, expect, test, vi } from "vitest";

const { exposeBridge } = vi.hoisted(() => ({ exposeBridge: vi.fn() }));
vi.mock("@handijitcom/electron/preload", () => ({
  AUTH_CHANNELS: {
    invoke: { "auth:sign-in": true },
    events: { "auth:changed": true },
  },
  exposeBridge,
  withUpdateChannels: <T>(channels: T) => channels,
}));
vi.mock("@handijitcom/subscription", () => ({
  withSubscriptionChannels: <T>(channels: T) => channels,
}));

import {
  exposeProgramBridge,
  PROGRAM_BRIDGE_CHANNELS,
} from "../../lib/preload";

describe("exposeProgramBridge", () => {
  test("should expose the program's channels, and an extension's beside them", () => {
    exposeProgramBridge();
    expect(exposeBridge).toHaveBeenLastCalledWith(PROGRAM_BRIDGE_CHANNELS);
    expect(Object.keys(PROGRAM_BRIDGE_CHANNELS.invoke)).toEqual(
      expect.arrayContaining(["auth:sign-in", "program:invoke", "backup:list"])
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
      "auth:changed": true,
    });
    exposeProgramBridge({ invoke: { "intake:signature": true } });
    expect(
      (exposeBridge.mock.lastCall?.[0] as { events: Record<string, true> })
        .events
    ).toEqual({ "auth:changed": true });
  });
});
