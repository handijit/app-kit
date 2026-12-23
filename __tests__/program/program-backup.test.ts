import { beforeEach, describe, expect, test, vi } from "vitest";

const raw = vi.hoisted(() => ({
  create: vi.fn(),
  restore: vi.fn(),
  reset: vi.fn(),
  runAutomatic: vi.fn(),
  listSound: vi.fn(async () => []),
  list: vi.fn(),
  directory: "/b",
}));
const createBackupService = vi.hoisted(() =>
  vi.fn<(options: Record<string, unknown>) => typeof raw>(() => raw)
);
vi.mock("@handijitcom/data/node", () => ({ createBackupService }));

import {
  BACKUP_JOB_ID,
  createProgramBackup,
} from "../../lib/program/program-backup";

let auto = true;
const settings = {
  get: () => ({ autoEnabled: auto }) as never,
  set: vi.fn(async () => undefined),
};
const program = {
  slug: "ornek",
  productName: "Han Dijit Ornek",
  version: "1.0.0",
};

beforeEach(() => {
  auto = true;
  for (const fn of [raw.create, raw.restore, raw.reset, raw.runAutomatic])
    fn.mockReset();
});

describe("createProgramBackup", () => {
  test("should make data's zip backup with the program's identity", () => {
    const now = () => 1;
    const dataKey = async () => ({}) as never;
    createProgramBackup({
      data: {} as never,
      directory: "/b",
      program,
      settings,
      attachments: { directory: "/a" },
      dataKey,
      onError: vi.fn(),
      now,
    });
    expect(createBackupService).toHaveBeenLastCalledWith(
      expect.objectContaining({
        backupDirectory: "/b",
        program,
        extension: "zip",
        attachments: { directory: "/a" },
        dataKey,
        now,
      })
    );
    createProgramBackup({
      data: {} as never,
      directory: "/b",
      program,
      settings,
      onError: vi.fn(),
    });
    expect(createBackupService.mock.lastCall?.[0]).not.toHaveProperty(
      "attachments"
    );
    expect(createBackupService.mock.lastCall?.[0]).not.toHaveProperty(
      "dataKey"
    );
  });

  test("should run backups, restores and resets one at a time", async () => {
    const order: string[] = [];
    let release = () => {};
    raw.create.mockImplementation(
      () =>
        new Promise<void>((done) => {
          order.push("create");
          release = () => {
            order.push("created");
            done();
          };
        })
    );
    raw.restore.mockImplementation(async () => void order.push("restore"));
    raw.reset.mockRejectedValue(new Error("reset failed"));
    raw.runAutomatic.mockResolvedValue(null);
    const { service } = createProgramBackup({
      data: {} as never,
      directory: "/b",
      program,
      settings,
      onError: vi.fn(),
    });
    const created = service.create("manual");
    const restored = service.restore("/b/a.zip");
    await Promise.resolve();
    expect(order).toEqual(["create"]);
    release();
    await created;
    await restored;
    expect(order).toEqual(["create", "created", "restore"]);
    await expect(service.reset()).rejects.toThrow("reset failed");
    expect(await service.runAutomatic()).toBeNull();
    expect(await service.listSound(3)).toEqual([]);
    expect(raw.listSound).toHaveBeenCalledWith(3);
  });

  test("should schedule the automatic backup while it is on", async () => {
    const { job } = createProgramBackup({
      data: {} as never,
      directory: "/b",
      program,
      settings,
      onError: vi.fn(),
    });
    expect(job).toMatchObject({
      id: BACKUP_JOB_ID,
      schedule: { kind: "every", minutes: 60 },
      runAtStart: true,
    });
    expect(job.isEnabled?.()).toBe(true);
    raw.runAutomatic.mockResolvedValue("entry");
    expect(await job.run({} as never)).toBe("entry");
    auto = false;
    expect(job.isEnabled?.()).toBe(false);
  });

  test("should take one backup at close, never throwing", async () => {
    const onError = vi.fn();
    const { atClose } = createProgramBackup({
      data: {} as never,
      directory: "/b",
      program,
      settings,
      onError,
    });
    raw.create.mockResolvedValueOnce("entry");
    expect(await atClose()).toBe("entry");
    expect(raw.create).toHaveBeenLastCalledWith("automatic", undefined);
    raw.create.mockRejectedValueOnce(new Error("disk full"));
    expect(await atClose()).toBeNull();
    expect(onError).toHaveBeenCalled();
    auto = false;
    expect(await atClose()).toBeNull();
  });
});

describe("erase (8.16)", () => {
  const program816 = () => ({
    wipe: vi.fn(async () => undefined),
    ...createProgramBackup({
      data: { request: vi.fn() } as never,
      directory: "/b",
      program,
      settings,
      onError: vi.fn(),
    }),
  });

  test("wipes once the backup is written", async () => {
    const { wipe, erase } = program816();
    raw.create.mockResolvedValueOnce({});
    expect(await erase(false, wipe)).toEqual([]);
    expect(raw.create).toHaveBeenCalledWith("before-reset");
    expect(wipe).toHaveBeenCalledTimes(1);
  });

  test("wipes nothing when there is no backup, or one without all its files", async () => {
    const { wipe, erase } = program816();
    raw.create.mockRejectedValueOnce(new Error("full"));
    await expect(erase(true, wipe)).rejects.toThrow("full");
    raw.create.mockResolvedValue({ missing: ["a.pdf"] });
    expect(await erase(false, wipe)).toEqual(["a.pdf"]);
    expect(wipe).not.toHaveBeenCalled();
    expect(await erase(true, wipe)).toEqual(["a.pdf"]);
    expect(wipe).toHaveBeenCalledTimes(1);
  });
});
