import { DATA_TEXTS, DataError, ServiceError } from "@handijitcom/data";
import { defineRecord } from "@handijitcom/engine-kit";
import type { RecordClient } from "@handijitcom/engine-kit";
import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { createRecordClient, RecordScreen } from "../../lib/records";
import type { RecordInvoke } from "../../lib/records";
import { createProducts, PRODUCT, term } from "./support/products";
import { Ui } from "./support/ui";

const NOTE = defineRecord({
  id: "note",
  module: "notlar",
  class: "main",
  terms: { one: "note", many: "note.plural" },
  fields: { text: { kind: "text", label: "Metin", required: true } },
  title: "text",
  list: {
    columns: [{ field: "text" }],
    defaultSort: { field: "text", direction: "asc" },
  },
  import: false,
  export: false,
});

/** Main over a client: each channel answered by the client method of its action. */
const mainOver = (client: RecordClient): RecordInvoke => {
  const methods: Record<string, keyof RecordClient> = {
    list: "list",
    get: "get",
    save: "save",
    remove: "remove",
    restore: "restore",
    "bulk-update": "bulkUpdate",
    "bulk-remove": "bulkRemove",
    export: "export",
    "import-preview": "importPreview",
    "import-commit": "importCommit",
    "import-undo": "importUndo",
    print: "print",
  };
  return (channel, input) => {
    const action = channel.slice(channel.indexOf(":") + 1);
    const method = client[methods[action] as keyof RecordClient] as (
      input?: unknown
    ) => Promise<unknown>;
    return method(input);
  };
};

describe("createRecordClient", () => {
  test("should throw a refusal where the answer has no place for one", async () => {
    const refusal = { ok: false, code: "INVALID", message: "Okunamadı." };
    const client = createRecordClient(PRODUCT, async () => refusal);
    for (const ask of [
      () => client.list({}),
      () => client.export({}),
      () => client.importPreview({ fileName: "a", rows: [], mapping: {} }),
      () => client.importUndo(1),
      () => client.print({ kind: "list" }),
    ])
      await expect(ask()).rejects.toMatchObject({
        name: "RecordRefusal",
        code: "INVALID",
        message: "Okunamadı.",
        fields: [],
      });
    expect(
      await createRecordClient(PRODUCT, async () => null).list({})
    ).toBeNull();
    // A card and a save answer it: their screens read it.
    expect(await client.get("p1")).toBe(refusal);
  });

  test("should invoke each action's channel with its input as it is", async () => {
    const invoke = vi.fn<RecordInvoke>(async (channel) => ({ channel }));
    const client = createRecordClient(PRODUCT, invoke);
    expect(Object.isFrozen(client)).toBe(true);
    const query = { search: "çay", limit: 5 };
    await expect(client.list(query)).resolves.toEqual({
      channel: "products:list",
    });
    await client.get("p1");
    await client.save({ name: "Ayran" });
    await client.remove({ id: "p1", version: 2 });
    await client.restore({ id: "p1", version: 3 });
    await client.bulkUpdate({ items: [], patch: { active: true } });
    await client.bulkRemove({ items: [] });
    await client.export({});
    await client.importPreview({ fileName: "u.csv", rows: [], mapping: {} });
    await client.importCommit({ fileName: "u.csv", rows: [], mapping: {} });
    await client.importUndo(4);
    await client.print({ kind: "detail", id: "p1" });
    expect(invoke.mock.calls.map(([channel]) => channel)).toEqual([
      "products:list",
      "products:get",
      "products:save",
      "products:remove",
      "products:restore",
      "products:bulk-update",
      "products:bulk-remove",
      "products:export",
      "products:import-preview",
      "products:import-commit",
      "products:import-undo",
      "products:print",
    ]);
    expect(invoke.mock.calls[0]?.[1]).toBe(query);
    expect(invoke.mock.calls[10]?.[1]).toBe(4);
  });

  test("should name ORTAK §10's module.record channels", async () => {
    const invoke = vi.fn<RecordInvoke>(async () => ({ ok: true }));
    const client = createRecordClient(
      { ...NOTE, channel: "party.account" },
      invoke
    );
    await client.save({ text: "A" });
    expect(invoke).toHaveBeenCalledWith("party.account:save", { text: "A" });
  });

  test("should refuse an action the record does not declare before sending it", async () => {
    const invoke = vi.fn<RecordInvoke>();
    const failure = await createRecordClient(NOTE, invoke)
      .importPreview({ fileName: "u.csv", rows: [], mapping: {} })
      .catch((cause: unknown) => cause);
    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).toJSON()).toEqual({
      name: "ServiceError",
      code: "UNKNOWN_METHOD",
      message: DATA_TEXTS.service.unknownMethod,
      fields: [],
      details: { record: "note", action: "import-preview" },
    });
    expect(invoke).not.toHaveBeenCalled();
  });

  test("should reject with a failure in its IPC shape, and a fault as it is", async () => {
    const sent = {
      name: "CariError",
      code: "BLOCKED",
      message: "Cari bloke.",
      fields: [{ field: "name", message: "Boş." }],
      details: { reason: "blocked" },
    };
    const refused = await createRecordClient(NOTE, async () => {
      throw sent;
    })
      .list({})
      .catch((cause: unknown) => cause);
    expect(refused).toBeInstanceOf(Error);
    expect(refused).toMatchObject(sent);
    const error = new DataError("Kayıt değişti.", "VERSION_CONFLICT");
    await expect(
      createRecordClient(NOTE, () => Promise.reject(error)).get("n1")
    ).rejects.toBe(error);
    const fault = new TypeError("bridge gone");
    await expect(
      createRecordClient(NOTE, () => Promise.reject(fault)).get("n1")
    ).rejects.toBe(fault);
  });
});

describe("RecordScreen over main's invoke", () => {
  test(
    "should make its client from the definition and the invoke",
    { timeout: 15_000 },
    async () => {
      const products = createProducts();
      const invoke = vi.fn(mainOver(products.client));
      render(
        <Ui>
          <RecordScreen definition={PRODUCT} invoke={invoke} term={term} />
        </Ui>
      );
      expect(
        await screen.findByRole(
          "gridcell",
          { name: "Ayran" },
          { timeout: 5000 }
        )
      ).toBeTruthy();
      expect(invoke).toHaveBeenCalledWith(
        "products:list",
        expect.objectContaining({ sort: { field: "name", direction: "asc" } })
      );
      expect(products.client.list).toHaveBeenCalled();
    }
  );

  test("should refuse to render without a way to its channels", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <Ui>
          <RecordScreen definition={PRODUCT} />
        </Ui>
      )
    ).toThrow(/give it main's invoke/);
    quiet.mockRestore();
  });
});
