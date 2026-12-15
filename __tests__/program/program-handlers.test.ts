import { describe, expect, test, vi } from "vitest";

import { createProgramHandlers } from "../../lib/program/program-handlers";

const SETTINGS = {
  autoEnabled: true,
  keepAuto: 14,
  extraFolder: null,
  lastAutoAt: null,
  extraFolderError: null,
};
const ENTRY = {
  fileName: "a.zip",
  kind: "manual",
  size: 3,
  createdAt: 1,
  path: "/b/a.zip",
  manifest: {},
};

const setup = (
  chosen: { canceled: boolean; filePaths: string[] } = {
    canceled: false,
    filePaths: ["/x/y.zip"],
  },
  defaultFeatures?: readonly string[]
) => {
  const data = { request: vi.fn(async () => ({ ok: true, value: [] })) };
  const backup = {
    directory: "/b",
    list: vi.fn(async () => [ENTRY]),
    create: vi.fn(async () => ENTRY),
    restore: vi.fn(async () => undefined),
  };
  const settings = {
    get: vi.fn(() => SETTINGS),
    set: vi.fn(async (patch: object) => ({ ...SETTINGS, ...patch })),
  };
  const guard = {
    check: vi.fn(async (channel: string) =>
      channel === "records:save"
        ? {
            ok: false,
            code: "NOT_ENTITLED",
            message: "m",
            fields: [],
            details: {},
          }
        : null
    ),
    limitImport: vi.fn(async (_channel: string, input: unknown) => input),
    usage: vi.fn(async () => []),
  };
  const dialog = { showOpenDialog: vi.fn(async () => chosen) };
  const restart = vi.fn();
  const featureStore = (() => {
    let value: { features: string[] | null } = { features: null };
    return {
      get: () => value,
      set: vi.fn(async (patch: { features: string[] }) => void (value = patch)),
    };
  })();
  const seenStore = (() => {
    let value = { seen: [] as string[] };
    return {
      get: () => value,
      set: vi.fn(async (patch: { seen: string[] }) => void (value = patch)),
    };
  })();
  const handlers = createProgramHandlers({
    data: data as never,
    backup: () => backup as never,
    settings: () => settings as never,
    features: () => featureStore,
    ...(defaultFeatures === undefined ? {} : { defaultFeatures }),
    seen: () => seenStore,
    info: () => ({
      name: "Han Dijit Ornek",
      product: "ornek",
      version: "1.0.0",
      addons: [],
    }),
    channels: new Set(["records:list", "records:save"]),
    guard: guard as never,
    dialog,
    window: () => "window",
    restart,
  });
  const event = {} as never;
  return {
    handlers,
    data,
    backup,
    settings,
    guard,
    dialog,
    restart,
    event,
    featureStore,
  };
};

describe("createProgramHandlers", () => {
  test("should pass a known channel to the data process past the guard", async () => {
    const { handlers, data, event } = setup();
    expect(
      await handlers["program:invoke"](
        { channel: "records:list", input: { q: "a" } },
        event
      )
    ).toEqual({ ok: true, value: [] });
    expect(data.request).toHaveBeenCalledWith({
      type: "op",
      channel: "records:list",
      input: { q: "a" },
      actorId: null,
    });
    expect(
      await handlers["program:invoke"](
        { channel: "records:save", input: {} },
        event
      )
    ).toMatchObject({ code: "NOT_ENTITLED" });
    expect(
      await handlers["program:invoke"](
        { channel: "core:secret", input: {} },
        event
      )
    ).toMatchObject({
      code: "FORBIDDEN",
      details: { reason: "channelUnknown", channel: "core:secret" },
    });
    expect(data.request).toHaveBeenCalledTimes(1);
  });

  test("should answer a data refusal and throw a fault", async () => {
    const { handlers, data, event } = setup();
    data.request.mockRejectedValueOnce(
      Object.assign(new Error("Girilen bilgiler geçerli değil."), {
        code: "INVALID",
        fields: [{ field: "name", message: "Adı yazın." }],
      })
    );
    expect(
      await handlers["program:invoke"](
        { channel: "records:list", input: {} },
        event
      )
    ).toEqual({
      ok: false,
      code: "INVALID",
      message: "Girilen bilgiler geçerli değil.",
      fields: [{ field: "name", message: "Adı yazın." }],
    });
    data.request.mockRejectedValueOnce(
      Object.assign(new Error("busy"), { code: "BUSY" })
    );
    expect(
      await handlers["program:invoke"](
        { channel: "records:list", input: {} },
        event
      )
    ).toMatchObject({
      code: "BUSY",
      fields: [],
    });
    data.request.mockRejectedValueOnce(new Error("crash"));
    await expect(
      handlers["program:invoke"]({ channel: "records:list", input: {} }, event)
    ).rejects.toThrow("crash");
    data.request.mockRejectedValueOnce("text");
    await expect(
      handlers["program:invoke"]({ channel: "records:list", input: {} }, event)
    ).rejects.toBe("text");
  });

  test("should build a switch on the defaults on a fresh install (2.4.3)", async () => {
    const { handlers, event, featureStore } = setup(undefined, [
      "tyre-hotel",
      "appointments",
    ]);
    // Nothing stored yet: the defaults are the features in force.
    expect(
      await handlers["program:features"](undefined as never, event)
    ).toEqual(["tyre-hotel", "appointments"]);
    // Turning an optional one on keeps the defaults on, and stores the whole list.
    expect(
      await handlers["program:set-feature"](
        { id: "commission", isOn: true },
        event
      )
    ).toEqual(["tyre-hotel", "appointments", "commission"]);
    expect(featureStore.get().features).toEqual([
      "tyre-hotel",
      "appointments",
      "commission",
    ]);
    // Turning a default off is kept: the stored list wins from now on.
    expect(
      await handlers["program:set-feature"](
        { id: "tyre-hotel", isOn: false },
        event
      )
    ).toEqual(["appointments", "commission"]);
    expect(
      await handlers["program:features"](undefined as never, event)
    ).toEqual(["appointments", "commission"]);
  });

  test("should turn a default off on a fresh install and keep it off", async () => {
    const { handlers, event } = setup(undefined, [
      "tyre-hotel",
      "appointments",
    ]);
    expect(
      await handlers["program:set-feature"](
        { id: "appointments", isOn: false },
        event
      )
    ).toEqual(["tyre-hotel"]);
    expect(
      await handlers["program:features"](undefined as never, event)
    ).toEqual(["tyre-hotel"]);
  });

  test("should keep the feature switches and the seen marks", async () => {
    const { handlers, event } = setup();
    // No defaults and nothing switched: none on.
    expect(
      await handlers["program:features"](undefined as never, event)
    ).toEqual([]);
    expect(
      await handlers["program:set-feature"](
        { id: "payments", isOn: true },
        event
      )
    ).toEqual(["payments"]);
    expect(
      await handlers["program:set-feature"](
        { id: "payments", isOn: true },
        event
      )
    ).toEqual(["payments"]);
    expect(
      await handlers["program:set-feature"](
        { id: "address", isOn: true },
        event
      )
    ).toEqual(["payments", "address"]);
    expect(
      await handlers["program:set-feature"](
        { id: "payments", isOn: false },
        event
      )
    ).toEqual(["address"]);
    expect(
      await handlers["program:features"](undefined as never, event)
    ).toEqual(["address"]);
    expect(await handlers["program:seen"](undefined as never, event)).toEqual(
      []
    );
    expect(
      await handlers["program:mark-seen"]({ key: "tip.today" }, event)
    ).toEqual(["tip.today"]);
    expect(
      await handlers["program:mark-seen"]({ key: "tip.today" }, event)
    ).toEqual(["tip.today"]);
  });

  test("should answer the identity, the trial and the restart", async () => {
    const { handlers, guard, restart, event } = setup();
    expect(
      await handlers["program:info"](undefined as never, event)
    ).toMatchObject({ product: "ornek" });
    expect(await handlers["program:trial"](undefined as never, event)).toEqual(
      []
    );
    expect(guard.usage).toHaveBeenCalled();
    expect(await handlers["program:restart"](undefined as never, event)).toBe(
      true
    );
    expect(restart).toHaveBeenCalled();
  });

  test("should list, take and restore backups without giving out paths", async () => {
    const { handlers, backup, event, dialog } = setup();
    expect(await handlers["backup:list"](undefined as never, event)).toEqual([
      { fileName: "a.zip", kind: "manual", size: 3, createdAt: 1 },
    ]);
    expect(await handlers["backup:create"](undefined as never, event)).toEqual({
      fileName: "a.zip",
      kind: "manual",
      size: 3,
      createdAt: 1,
    });
    expect(
      await handlers["backup:restore"]({ fileName: "../../etc/a.zip" }, event)
    ).toEqual({ restored: true });
    expect(backup.restore).toHaveBeenLastCalledWith("/b/a.zip");
    expect(await handlers["backup:restore"]({}, event)).toEqual({
      restored: true,
    });
    expect(backup.restore).toHaveBeenLastCalledWith("/x/y.zip");
    expect(dialog.showOpenDialog).toHaveBeenCalledWith(
      "window",
      expect.objectContaining({ properties: ["openFile"] })
    );
  });

  test("should restore nothing when the dialog is cancelled or empty", async () => {
    expect(
      await setup({ canceled: true, filePaths: [] }).handlers["backup:restore"](
        {},
        {} as never
      )
    ).toEqual({ restored: false });
    expect(
      await setup({ canceled: false, filePaths: [] }).handlers[
        "backup:restore"
      ]({}, {} as never)
    ).toEqual({ restored: false });
  });

  test("should read and change the backup settings and the second folder", async () => {
    const { handlers, settings, event } = setup({
      canceled: false,
      filePaths: ["/usb"],
    });
    expect(
      await handlers["backup:settings"](undefined as never, event)
    ).toEqual(SETTINGS);
    expect(
      await handlers["backup:save-settings"]({ autoEnabled: false }, event)
    ).toMatchObject({ autoEnabled: false });
    expect(
      await handlers["backup:choose-folder"](undefined as never, event)
    ).toMatchObject({ extraFolder: "/usb" });
    expect(settings.set).toHaveBeenLastCalledWith({
      extraFolder: "/usb",
      extraFolderError: null,
    });
    const cancelled = setup({ canceled: true, filePaths: ["/usb"] });
    expect(
      await cancelled.handlers["backup:choose-folder"](
        undefined as never,
        event
      )
    ).toEqual(SETTINGS);
    expect(cancelled.settings.set).not.toHaveBeenCalled();
  });
});
