import { DataError } from "@handijitcom/data";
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
  encryption?: { isSound: () => Promise<boolean> }
) => {
  const data = { request: vi.fn(async () => ({ ok: true, value: [] })) };
  const backup = {
    directory: "/b",
    list: vi.fn(async () => [ENTRY]),
    create: vi.fn(async () => ENTRY),
    restore: vi.fn<(...args: unknown[]) => Promise<unknown>>(
      async () => undefined
    ),
  };
  const settings = {
    get: vi.fn(() => SETTINGS),
    set: vi.fn(async (patch: object) => ({ ...SETTINGS, ...patch })),
  };
  const guard = {
    check: vi.fn((channel: string) =>
      channel === "records:save"
        ? {
            ok: false,
            code: "READ_ONLY",
            message: "m",
            fields: [],
            details: {},
          }
        : null
    ),
  };
  const dialog = { showOpenDialog: vi.fn(async () => chosen) };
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
    seen: () => seenStore,
    info: () => ({
      name: "Han Dijit Ornek",
      product: "ornek",
      version: "1.0.0",
    }),
    channels: new Set(["records:list", "records:save"]),
    guard: guard as never,
    dialog,
    window: () => "window",
    ...(encryption === undefined ? {} : { encryption }),
  });
  const event = {} as never;
  return {
    handlers,
    data,
    backup,
    settings,
    guard,
    dialog,
    event,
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
    ).toMatchObject({ code: "READ_ONLY" });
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

  test("should keep the seen marks and answer no feature channel (4.0)", async () => {
    const { handlers, event } = setup();
    expect(Object.keys(handlers)).not.toContain("program:features");
    expect(Object.keys(handlers)).not.toContain("program:set-feature");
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

  test("should answer the identity, and no trial, add-on or restart channel", async () => {
    const { handlers, event } = setup();
    expect(await handlers["program:info"](undefined as never, event)).toEqual({
      name: "Han Dijit Ornek",
      product: "ornek",
      version: "1.0.0",
    });
    expect(Object.keys(handlers)).not.toContain("program:trial");
    expect(Object.keys(handlers)).not.toContain("program:restart");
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

  test("should ask for another computer's code, keep the file's path in main and tell what is unknown (7.5)", async () => {
    const isSound = vi.fn(async () => true);
    const { handlers, backup, event } = setup(undefined, { isSound });
    const restore = handlers["backup:restore"];
    backup.restore.mockRejectedValueOnce(
      new DataError("Kod gerekli.", "RECOVERY_CODE_NEEDED")
    );
    expect(await restore({}, event)).toEqual({
      restored: false,
      refusal: { code: "RECOVERY_CODE_NEEDED", message: "Kod gerekli." },
    });
    backup.restore.mockRejectedValueOnce(
      new DataError("Kod yanlış.", "RECOVERY_CODE_WRONG")
    );
    expect(await restore({ recoveryCode: "A" }, event)).toMatchObject({
      refusal: { code: "RECOVERY_CODE_WRONG" },
    });
    expect(await restore({ recoveryCode: "B" }, event)).toEqual({
      restored: true,
      areDisposalsUnknown: true,
    });
    expect(backup.restore).toHaveBeenLastCalledWith("/x/y.zip", {
      recoveryCode: "B",
    });
    // The asked file is forgotten once restored.
    expect(await restore({ recoveryCode: "B" }, event)).toEqual({
      restored: false,
    });
    expect(await restore({ fileName: "a.zip" }, event)).toEqual({
      restored: true,
      areDisposalsUnknown: false,
    });
    isSound.mockResolvedValueOnce(false);
    expect(await restore({ fileName: "a.zip" }, event)).toEqual({
      restored: true,
      areDisposalsUnknown: true,
    });
    backup.restore.mockRejectedValueOnce(
      new DataError("Yedek bozuk.", "BACKUP_INVALID")
    );
    expect(await restore({ fileName: "a.zip" }, event)).toMatchObject({
      refusal: { message: "Yedek bozuk." },
    });
    for (const fault of [new DataError("x", "DATA_ERROR"), new Error("x")]) {
      backup.restore.mockRejectedValueOnce(fault);
      await expect(restore({ fileName: "a.zip" }, event)).rejects.toBe(fault);
    }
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
