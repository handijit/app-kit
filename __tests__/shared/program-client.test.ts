import { describe, expect, test, vi } from "vitest";

import {
  createProgramClient,
  isProgramRefusal,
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
    await client.trial();
    await client.restart();
    await client.backups.list();
    await client.backups.create();
    await client.backups.restore();
    await client.backups.restore("a.zip");
    await client.backups.settings();
    await client.backups.saveSettings({ autoEnabled: false });
    await client.backups.chooseFolder();
    expect(invoke.mock.calls).toEqual([
      ["program:invoke", { channel: "records:list", input: { limit: 5 } }],
      ["program:info"],
      ["program:trial"],
      ["program:restart"],
      ["backup:list"],
      ["backup:create"],
      ["backup:restore", {}],
      ["backup:restore", { fileName: "a.zip" }],
      ["backup:settings"],
      ["backup:save-settings", { autoEnabled: false }],
      ["backup:choose-folder"],
    ]);
    for (const channel of new Set(invoke.mock.calls.map(([name]) => name)))
      expect(Object.keys(PROGRAM_CHANNELS.invoke)).toContain(channel);
  });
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
