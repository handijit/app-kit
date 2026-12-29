import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  encryption?: Parameters<typeof createProgramHandlers>[0]["encryption"],
  more: {
    isDamaged?: () => Promise<boolean>;
    onRestored?: () => Promise<void>;
  } = {}
) => {
  const data = { request: vi.fn(async () => ({ ok: true, value: [] })) };
  const backup = {
    directory: "/b",
    list: vi.fn(async () => [ENTRY]),
    listSound: vi.fn(async () => [ENTRY]),
    create: vi.fn(async (): Promise<object> => ENTRY),
    inspect: vi.fn(
      async (): Promise<{ missing: string[]; dataKey?: string }> => ({
        missing: [],
      })
    ),
    reset: vi.fn(async () => undefined),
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
    ...more,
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
    seenStore,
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

  test.each([
    ["Cannot destructure property 'type'", undefined],
    ["UNIQUE constraint failed: a.b", "ERR_SQLITE_ERROR"],
    ["ENOENT: no such file", "ENOENT"],
  ])(
    "should never answer the page with a fault's own text: %s",
    async (text, code) => {
      const { handlers, data, backup, event } = setup();
      data.request.mockRejectedValueOnce(new DataError(text, code));
      await expect(
        handlers["program:invoke"](
          { channel: "records:list", input: {} },
          event
        )
      ).rejects.toThrow(text);
      backup.restore.mockRejectedValueOnce(new DataError(text, code));
      await expect(handlers["backup:restore"]({}, event)).rejects.toThrow(text);
    }
  );

  test("should bring a thrown question to the page with what it asks to accept", async () => {
    const { handlers, data, event } = setup();
    const question = {
      code: "DUPLICATE_PERSON",
      details: { accept: "samePerson", field: "phone" },
    };
    data.request.mockRejectedValueOnce(
      Object.assign(new Error("Bu telefonla zaten kayıtlı."), question)
    );
    expect(
      await handlers["program:invoke"](
        { channel: "records:list", input: {} },
        event
      )
    ).toEqual({
      ok: false,
      message: "Bu telefonla zaten kayıtlı.",
      fields: [],
      ...question,
    });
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
    expect(backup.restore).toHaveBeenLastCalledWith("/b/a.zip", {});
    expect(await handlers["backup:restore"]({}, event)).toEqual({
      restored: true,
    });
    expect(backup.restore).toHaveBeenLastCalledWith("/x/y.zip", {});
    expect(dialog.showOpenDialog).toHaveBeenCalledWith(
      "window",
      expect.objectContaining({ properties: ["openFile"] })
    );
  });

  test("should say why a plain program's backup was refused, and which files it did not hold (7.6)", async () => {
    const onRestored = vi.fn(async () => undefined);
    const { handlers, backup, event } = setup(undefined, undefined, {
      onRestored,
    });
    const restore = handlers["backup:restore"];
    const refused = (code: string) => new DataError("Cümle.", code);
    backup.inspect.mockRejectedValueOnce(refused("NOT_A_BACKUP"));
    expect(await restore({}, event)).toEqual({
      restored: false,
      refusal: { code: "NOT_A_BACKUP", message: "Cümle." },
    });
    expect(backup.restore).not.toHaveBeenCalled();
    backup.restore.mockRejectedValueOnce(refused("DISK_FULL"));
    expect(await restore({}, event)).toMatchObject({
      refusal: { code: "DISK_FULL" },
    });
    expect(onRestored).not.toHaveBeenCalled();
    backup.inspect.mockResolvedValueOnce({ missing: ["Sözleşme.docx"] });
    expect(await restore({}, event)).toEqual({
      restored: true,
      missing: ["Sözleşme.docx"],
    });
    expect(onRestored).toHaveBeenCalledTimes(1);
  });

  test("should say why a backup was not taken, and which files it lacks (7.6)", async () => {
    const { handlers, backup, event } = setup();
    const create = () => handlers["backup:create"](undefined as never, event);
    backup.create.mockResolvedValueOnce({ ...ENTRY, missing: ["a.pdf"] });
    expect(await create()).toMatchObject({ missing: ["a.pdf"] });
    backup.create.mockRejectedValueOnce(new DataError("Yer yok.", "DISK_FULL"));
    expect(await create()).toEqual({
      ok: false,
      code: "DISK_FULL",
      message: "Yer yok.",
    });
    const fault = new Error("x");
    backup.create.mockRejectedValueOnce(fault);
    await expect(create()).rejects.toBe(fault);
  });

  test("should keep two marks made at once, and go on after one that failed", async () => {
    const { handlers, seenStore, event } = setup();
    const mark = (key: string) => handlers["program:mark-seen"]({ key }, event);
    // The disk is slow: a list read before the first is written has not got it.
    const write = seenStore.set.getMockImplementation() as (patch: {
      seen: string[];
    }) => Promise<void>;
    seenStore.set.mockImplementation(async (patch) => {
      await new Promise((done) => setTimeout(done, 5));
      await write(patch);
    });
    await Promise.all([mark("a"), mark("b")]);
    expect(seenStore.get().seen).toEqual(["a", "b"]);
    seenStore.set.mockRejectedValueOnce(new Error("disk"));
    await expect(mark("c")).rejects.toThrow("disk");
    expect(await mark("d")).toEqual(["a", "b", "d"]);
  });

  test("should restore a sound backup from where it was found (7.6)", async () => {
    const { handlers, backup, event } = setup();
    const found = join(mkdtempSync(join(tmpdir(), "app-kit-usb-")), "a.zip");
    const sound = () => handlers["backup:sound"](undefined as never, event);
    const restore = () =>
      handlers["backup:restore"]({ fileName: "a.zip" }, event);
    backup.listSound.mockResolvedValueOnce([{ ...ENTRY, path: found }]);
    expect(await sound()).toEqual([
      { fileName: "a.zip", kind: "manual", size: 3, createdAt: 1 },
    ]);
    // The second folder's disk is out again: the backup folder's own copy.
    await restore();
    expect(backup.restore).toHaveBeenLastCalledWith("/b/a.zip", {});
    writeFileSync(found, "zip");
    await restore();
    expect(backup.restore).toHaveBeenLastCalledWith(found, {});
  });

  test("should start over only in place of a damaged file (7.6)", async () => {
    const start = ({ handlers, event }: ReturnType<typeof setup>) =>
      handlers["backup:start-over"](undefined as never, event);
    const sound = setup();
    expect(await start(sound)).toEqual({ started: false });
    expect(sound.backup.reset).not.toHaveBeenCalled();
    const damaged = setup(undefined, undefined, {
      isDamaged: async () => true,
    });
    const mark = (key: string) =>
      damaged.handlers["program:mark-seen"]({ key }, damaged.event);
    await mark("tour");
    await mark("first-run");
    expect(await start(damaged)).toEqual({ started: true });
    expect(damaged.backup.reset).toHaveBeenCalledTimes(1);
    // Guard: the program opened with a company named "Firmam", which its documents then carried.
    expect(
      await damaged.handlers["program:seen"](undefined as never, damaged.event)
    ).toEqual(["tour"]);
    damaged.backup.reset.mockRejectedValueOnce(
      new DataError("Klasöre yazılamıyor.", "READ_ONLY")
    );
    expect(await start(damaged)).toEqual({
      started: false,
      refusal: { code: "READ_ONLY", message: "Klasöre yazılamıyor." },
    });
  });

  test("should bring the records and the key back from a backup where both are gone (7.10)", async () => {
    const isSound = vi.fn(async () => true);
    const order: string[] = [];
    let isMissing = true;
    const lost = {
      isKeyMissing: () => isMissing,
      adopt: vi.fn(async () => {
        order.push("adopt");
        isMissing = false;
      }),
      startOver: vi.fn(async (empty: () => Promise<unknown>) => void empty()),
    };
    const { handlers, backup, event } = setup(undefined, { isSound, lost });
    // Empty data comes after a new code, not at once.
    expect(
      await handlers["backup:start-over"](undefined as never, event)
    ).toEqual({ started: true });
    expect(lost.startOver).toHaveBeenCalledTimes(1);
    expect(backup.reset).toHaveBeenCalledTimes(1);
    const restore = handlers["backup:restore"];
    backup.inspect.mockRejectedValueOnce(
      new DataError("Kod gerekli.", "RECOVERY_CODE_NEEDED")
    );
    expect(await restore({ fileName: "a.zip" }, event)).toMatchObject({
      refusal: { code: "RECOVERY_CODE_NEEDED" },
    });
    expect(lost.adopt).not.toHaveBeenCalled();
    backup.inspect.mockResolvedValueOnce({ missing: [], dataKey: "key" });
    backup.restore.mockImplementationOnce(
      async () => void order.push("restore")
    );
    expect(await restore({ recoveryCode: "K" }, event)).toEqual({
      restored: true,
      areDisposalsUnknown: true,
    });
    expect(lost.adopt).toHaveBeenCalledWith("key");
    expect(order).toEqual(["adopt", "restore"]);
    // The data process waits for a key: nothing was asked of it.
    expect(isSound).not.toHaveBeenCalled();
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
