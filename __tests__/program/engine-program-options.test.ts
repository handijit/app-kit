import { describe, expect, test, vi } from "vitest";

const license = vi.hoisted(() => ({
  createLicense: vi.fn(() => "online"),
  createLocalLicense: vi.fn(() => "local"),
}));
vi.mock("@handijitcom/license/main", () => ({
  ...license,
  registerLicenseIpc: vi.fn(),
}));
vi.mock("electron", () => ({}));
vi.mock("@handijitcom/electron/main", () => ({}));
vi.mock("@handijitcom/data/electron", () => ({}));

import {
  createOperationCall,
  createOperationJobs,
  engineProgramOptions,
  programLicense,
} from "@handijitcom/app-kit/program";

const dataOf = (answer: unknown) => ({
  request: vi.fn(async (): Promise<never> => {
    if (answer instanceof Error) throw answer;
    return answer as never;
  }),
});

describe("createOperationCall", () => {
  test("should give an operation's value and a record's answer as it is", async () => {
    const data = dataOf({ ok: true, value: 5 });
    expect(await createOperationCall(data)("a.b", { x: 1 })).toBe(5);
    expect(data.request).toHaveBeenCalledWith({
      type: "op",
      channel: "a.b",
      input: { x: 1 },
      actorId: null,
    });
    const row = { ok: true, row: { id: "r" } };
    expect(await createOperationCall(dataOf(row))("a.b")).toEqual(row);
    expect(await createOperationCall(dataOf(null))("a.b")).toBeNull();
  });

  test("should throw a refusal as the engine's error, answered or thrown", async () => {
    const refusal = {
      ok: false,
      code: "CONFLICT",
      message: "Zaten var.",
      fields: [{ field: "name", message: "Adı değiştirin." }],
      details: { reason: "duplicate" },
    };
    await expect(
      createOperationCall(dataOf(refusal))("a.b")
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Zaten var.",
      fields: refusal.fields,
      details: refusal.details,
    });
    await expect(
      createOperationCall(dataOf({ ok: false }))("a.b")
    ).rejects.toMatchObject({ code: "INVALID", message: "a.b" });
    await expect(
      createOperationCall(
        dataOf(Object.assign(new Error("Yok."), { code: "NOT_FOUND" }))
      )("a.b")
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Yok." });
    await expect(
      createOperationCall(dataOf(new Error("boom")))("a.b")
    ).rejects.toThrow("boom");
  });
});

const SCAN = {
  channel: "recall.scan",
  label: "Hatırlatma taraması",
  schedule: { kind: "daily", at: "02:00" },
} as const;

describe("createOperationJobs", () => {
  test("should run each operation at its hour and at start, failing with its sentence", async () => {
    const data = dataOf({ ok: true, value: { found: 2 } });
    const [job, second] = createOperationJobs(data, [
      SCAN,
      { ...SCAN, channel: "b", input: { all: true }, runAtStart: false },
    ]);
    expect(job).toMatchObject({
      id: "recall.scan",
      label: "Hatırlatma taraması",
      schedule: SCAN.schedule,
      runAtStart: true,
    });
    expect(await job?.run({} as never)).toEqual({ found: 2 });
    expect(data.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ channel: "recall.scan", input: {} })
    );
    await second?.run({} as never);
    expect(second?.runAtStart).toBe(false);
    expect(data.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ input: { all: true } })
    );
    const [failing] = createOperationJobs(
      dataOf({ ok: false, message: "Ayar eksik." }),
      [SCAN]
    );
    await expect(failing?.run({} as never)).rejects.toThrow("Ayar eksik.");
  });

  test("should leave out the jobs of the modules the program does not have", () => {
    const specs = [SCAN, { ...SCAN, channel: "c", module: "contract" }];
    const ids = (modules?: readonly string[]) =>
      createOperationJobs(dataOf(null), specs, modules).map((job) => job.id);
    expect(ids()).toEqual(["recall.scan", "c"]);
    expect(ids(["recall"])).toEqual(["recall.scan"]);
    expect(ids(["contract"])).toEqual(["recall.scan", "c"]);
  });
});

describe("engineProgramOptions", () => {
  const channels = {
    all: ["a.list", "a.save", "a.seed"],
    writes: ["a.save"],
    internal: ["a.seed"],
  };

  test("should name the page's channels, the writes, the jobs and the setup", async () => {
    const setup = vi.fn(async () => undefined);
    const options = engineProgramOptions({
      channels,
      mainWrites: ["attachments:add"],
      jobs: [SCAN],
      modules: ["recall"],
      setup,
    });
    expect(options.channels).toEqual(["a.list", "a.save"]);
    expect(options.writeChannels).toEqual(["a.save", "attachments:add"]);
    expect(options.jobs?.(dataOf(null) as never)).toHaveLength(1);
    await options.setup?.(dataOf(null) as never);
    expect(setup).toHaveBeenCalledWith(expect.any(Function));
  });

  test("should need the channels only", async () => {
    const options = engineProgramOptions({ channels });
    expect(options.writeChannels).toEqual(["a.save"]);
    expect(options.jobs?.(dataOf(null) as never)).toEqual([]);
    await expect(
      options.setup?.(dataOf(null) as never)
    ).resolves.toBeUndefined();
  });
});

test("programLicense should check a production build's key online and make a local build its own", () => {
  const program = { product: "oto-servis", version: "1.2.3" };
  const apiBaseUrl = "https://api.example.com";
  expect(programLicense({ license: "handijit", apiBaseUrl }, program)).toBe(
    "online"
  );
  expect(license.createLicense).toHaveBeenCalledWith({
    product: "oto-servis",
    appVersion: "1.2.3",
    apiBaseUrl,
  });
  expect(programLicense({ license: "test", apiBaseUrl }, program)).toBe(
    "local"
  );
  expect(license.createLocalLicense).toHaveBeenCalledWith({
    product: "oto-servis",
    appVersion: "1.2.3",
  });
});
