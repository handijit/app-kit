import { describe, expect, test, vi } from "vitest";

import {
  createProgramClient,
  fieldError,
  isProgramRefusal,
  ProgramRefusalError,
  PROGRAM_CHANNELS,
} from "@handijitcom/app-kit";

describe("createProgramClient", () => {
  test("should call main's program channels over the bridge", async () => {
    const invoke = vi.fn<(channel: string, input?: unknown) => Promise<string>>(
      async () => "answer"
    );
    const client = createProgramClient({ invoke });
    await client.call("records:list", { limit: 5 });
    await client.info();
    await client.backups.list();
    await client.backups.sound();
    await client.backups.create();
    await client.backups.startOver();
    await client.backups.restore();
    await client.backups.restore("a.zip");
    await client.backups.restore(undefined, "AAAA");
    await client.encryption.state();
    await client.encryption.confirmCode("BBBB");
    await client.encryption.unlock("AAAA");
    await client.encryption.retry();
    await client.encryption.renewCode();
    await client.encryption.cancelRenewal();
    await client.backups.settings();
    await client.backups.saveSettings({ autoEnabled: false });
    await client.backups.chooseFolder();
    await client.whatsapp.open({ phone: "05321234567", text: "Hazır." });
    const item = { output: "invoice", record: "r" };
    await client.outputs.render([item]);
    await client.outputs.excel(item);
    await client.outputs.saveFile({ channel: "invoice.xml" });
    await client.transfer.exportExcel();
    await client.transfer.exportExcel(["party"]);
    await client.transfer.readSheet();
    await client.transfer.readSheet({ withTime: true });
    await client.transfer.readText({ extensions: ["ics"] });
    expect(invoke.mock.calls).toEqual([
      ["program:invoke", { channel: "records:list", input: { limit: 5 } }],
      ["program:info"],
      ["backup:list"],
      ["backup:sound"],
      ["backup:create"],
      ["backup:start-over"],
      ["backup:restore", {}],
      ["backup:restore", { fileName: "a.zip" }],
      ["backup:restore", { recoveryCode: "AAAA" }],
      ["encryption:state"],
      ["encryption:confirm-code", { typed: "BBBB" }],
      ["encryption:unlock", { recoveryCode: "AAAA" }],
      ["encryption:retry"],
      ["encryption:renew-code"],
      ["encryption:cancel-renewal"],
      ["backup:settings"],
      ["backup:save-settings", { autoEnabled: false }],
      ["backup:choose-folder"],
      ["external:whatsapp", { phone: "05321234567", text: "Hazır." }],
      ["outputs:render", { items: [item] }],
      ["outputs:excel", item],
      ["outputs:save-file", { channel: "invoice.xml" }],
      ["transfer:export-excel", {}],
      ["transfer:export-excel", { kinds: ["party"] }],
      ["transfer:read-sheet"],
      ["transfer:read-sheet", { withTime: true }],
      ["transfer:read-text", { extensions: ["ics"] }],
    ]);
    for (const channel of new Set(invoke.mock.calls.map(([name]) => name)))
      expect(Object.keys(PROGRAM_CHANNELS.invoke)).toContain(channel);
  });
});

test("createProgramClient.answer should give the data process's answer untouched", async () => {
  const client = createProgramClient({
    invoke: async () => ({ ok: true, row: { id: "r" } }),
  });
  expect(await client.answer("a")).toEqual({ ok: true, row: { id: "r" } });
});

describe("createProgramClient.call", () => {
  test("should answer a record's row or value, a page as it is and a refusal as it is", async () => {
    const answers: unknown[] = [
      { ok: true, row: { id: "r" } },
      { ok: true, value: [1] },
      { rows: [], total: 0 },
      { ok: false, code: "INVALID", message: "Adı yazın." },
      null,
      { ok: false, code: 3 },
    ];
    const client = createProgramClient({ invoke: async () => answers.shift() });
    expect(await client.call("a")).toEqual({ id: "r" });
    expect(await client.call("a")).toEqual([1]);
    expect(await client.call("a")).toEqual({ rows: [], total: 0 });
    const refusal = await client.call("a");
    expect(isProgramRefusal(refusal)).toBe(true);
    expect(await client.call("a")).toBeNull();
    expect(isProgramRefusal(await client.call("a"))).toBe(false);
  });
});

describe("createProgramClient.run and seen", () => {
  test("should throw a refusal as a ProgramRefusalError with its fields", async () => {
    const answers: unknown[] = [
      { ok: true, row: { id: "r" } },
      {
        ok: false,
        code: "INVALID",
        message: "Düzeltin.",
        fields: [{ field: "name", message: "Adı yazın." }],
      },
      { ok: false, code: "CONFLICT", message: "Değişmiş." },
    ];
    const client = createProgramClient({ invoke: async () => answers.shift() });
    expect(await client.run("a")).toEqual({ id: "r" });
    const refused = await client.run("a").catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ProgramRefusalError);
    expect(refused).toMatchObject({ code: "INVALID", message: "Düzeltin." });
    expect(fieldError(refused, "name")).toBe("Adı yazın.");
    expect(fieldError(refused, "phone")).toBeUndefined();
    expect(fieldError(new Error("x"), "name")).toBeUndefined();
    const bare = await client.run("a").catch((error: unknown) => error);
    expect((bare as ProgramRefusalError).fields).toEqual([]);
  });

  test("should mark what was seen over main's channels", async () => {
    const invoke = vi.fn<
      (channel: string, input?: unknown) => Promise<unknown>
    >(async () => []);
    const client = createProgramClient({ invoke });
    await client.seen.list();
    await client.seen.mark("tip");
    expect(invoke.mock.calls).toEqual([
      ["program:seen"],
      ["program:mark-seen", { key: "tip" }],
    ]);
  });
});

describe("the text size and the erasure (8.16)", () => {
  test("reach main over their channels, which the preload exposes", async () => {
    const invoke = vi.fn<
      (channel: string, input?: unknown) => Promise<unknown>
    >(async () => undefined);
    const client = createProgramClient({ invoke });
    await client.textSize.get();
    await client.textSize.set("large");
    await client.backups.eraseSummary();
    await client.backups.eraseAll();
    await client.backups.eraseAll(true);
    expect(invoke.mock.calls).toEqual([
      ["program:text-size"],
      ["program:set-text-size", { size: "large" }],
      ["backup:erase-summary"],
      ["backup:erase-all", { areMissingAccepted: false }],
      ["backup:erase-all", { areMissingAccepted: true }],
    ]);
    for (const [channel] of invoke.mock.calls)
      expect(Object.keys(PROGRAM_CHANNELS.invoke)).toContain(channel);
  });
});

// 4.0 (ORTAK §8): no feature switches. A program has a module or it does not; the
// user never turns one on or off, so neither the client nor main's channel list knows them.
describe("no feature switches (4.0)", () => {
  test("the client has no features and main exposes no feature channel", () => {
    const client = createProgramClient({ invoke: async () => undefined });
    expect("features" in client).toBe(false);
    expect(Object.keys(PROGRAM_CHANNELS.invoke)).not.toContain(
      "program:features"
    );
    expect(Object.keys(PROGRAM_CHANNELS.invoke)).not.toContain(
      "program:set-feature"
    );
  });
});
