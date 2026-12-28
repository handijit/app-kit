import fs from "node:fs";
import type * as FileSystem from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";

import type { DataMessage, DataReply } from "@handijitcom/data";
import { createDataClient, type DataPort } from "@handijitcom/data/electron";
import {
  createCompanyRegistry,
  createDataHost,
  type BackupSettings,
} from "@handijitcom/data/node";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createProgramBackup } from "../../lib/program/program-backup";
import { createProgramErase } from "../../lib/program/program-erase";

/** What `claimSingleInstance` of `@handijitcom/electron` keeps open in the data folder. */
const HELD = ["instance.lock", "instance.ready"];
const ASYNC = [
  "rm",
  "rmdir",
  "unlink",
  "rename",
  "cp",
  "copyFile",
  "open",
  "readFile",
  "writeFile",
] as const;
const SYNC = [
  "rmSync",
  "rmdirSync",
  "unlinkSync",
  "renameSync",
  "cpSync",
  "copyFileSync",
  "openSync",
  "readFileSync",
  "writeFileSync",
  "createReadStream",
] as const;
const real = { ...fs };
const promises = { ...fs.promises };
let root: string;
/** Every call that would have failed on Windows. */
let refused: string[];

/** Whether a call on `path` meets an open file: the file itself, or a folder it is in. */
const meetsHeld = (path: unknown): boolean =>
  typeof path === "string" &&
  HELD.some((name) => `${join(root, name)}${sep}`.startsWith(`${path}${sep}`));

/** Windows neither deletes, moves nor copies a file a process holds open; macOS does all three. */
const asOnWindows = (): void => {
  const check = (name: string, paths: readonly unknown[]): void => {
    if (!paths.some(meetsHeld)) return;
    refused.push(name);
    throw Object.assign(new Error(`EBUSY: resource busy, ${name}`), {
      code: "EBUSY",
    });
  };
  for (const name of ASYNC) {
    const works = promises[name] as (...given: unknown[]) => Promise<unknown>;
    fs.promises[name] = (async (...given: unknown[]) => {
      check(name, given.slice(0, 2));
      return works(...given);
    }) as never;
  }
  for (const name of SYNC) {
    const works = real[name] as (...given: unknown[]) => unknown;
    (fs as unknown as Record<string, unknown>)[name] = (
      ...given: unknown[]
    ) => {
      check(name, given.slice(0, 2));
      return works(...given);
    };
  }
  syncBuiltinESMExports();
};

beforeEach(() => {
  root = fs.mkdtempSync(join(tmpdir(), "hd-held-"));
  refused = [];
});
afterEach(() => {
  for (const name of SYNC) fs[name] = real[name] as never;
  for (const name of ASYNC) fs.promises[name] = promises[name] as never;
  syncBuiltinESMExports();
  fs.rmSync(root, { recursive: true, force: true });
});

const createHost = () =>
  createDataHost<{ items: number }>({
    databaseFile: "data.sqlite",
    migrations: [
      {
        version: 1,
        name: "core",
        up: (db) =>
          db.exec("CREATE TABLE item (id INTEGER PRIMARY KEY, file TEXT)"),
      },
    ],
    summarize: (db) => ({
      items: db.get<{ n: number }>("SELECT COUNT(*) AS n FROM item")?.n ?? 0,
    }),
    emptySummary: { items: 0 },
    attachments: (db) =>
      db.all<{ file: string }>("SELECT file FROM item").map((row) => row.file),
    createEngine: ({ db }) => ({
      ops: {
        add: (file) => {
          db.run("INSERT INTO item (file) VALUES (?)", file as string);
          return true;
        },
      },
      close: () => undefined,
    }),
  });

/** The data process, in this one. */
const inProcess = (): DataPort => {
  const host = createHost();
  const heard: ((reply: DataReply) => void)[] = [];
  const deliver = (reply: DataReply): void => {
    queueMicrotask(() => {
      for (const listener of heard) listener(reply);
    });
  };
  return {
    postMessage: ({ id, request }: DataMessage) => {
      if (request.type === "copy-to")
        void host.answerCopy(id, request).then(deliver);
      else deliver(host.answer(id, request));
    },
    on: ((event: string, listener: never) => {
      if (event === "message") heard.push(listener);
    }) as DataPort["on"],
    kill: () => true,
  };
};

test("8.27.2: backup, its second copy, restore and erase leave the files that hold the data folder alone", async () => {
  const registry = createCompanyRegistry({ root });
  const { id } = registry.create({ name: "Firmam" });
  const folders = registry.paths(id);
  for (const name of HELD) fs.writeFileSync(join(root, name), "held");
  const extraFolder = join(root, "usb");
  asOnWindows();
  // The imitation bites, on the folder and on the file.
  expect(() => fs.rmSync(root, { recursive: true })).toThrow("EBUSY");
  await expect(
    fs.promises.rename(join(root, "instance.lock"), join(root, "x"))
  ).rejects.toThrow("EBUSY");
  refused = [];

  const data = createDataClient({
    spawn: inProcess,
    init: {
      type: "init",
      dataDirectory: folders.folder,
      backupDirectory: folders.backups,
    },
    logger: { warn: vi.fn(), error: vi.fn() },
  });
  const onError = vi.fn();
  let settings = {
    autoEnabled: true,
    keepAuto: 2,
    extraFolder,
    lastAutoAt: null,
    extraFolderError: null,
  } as BackupSettings;
  const { service, erase } = createProgramBackup({
    data,
    directory: folders.backups,
    program: { slug: "ornek", productName: "Örnek", version: "1.0.0" },
    settings: {
      get: () => settings,
      set: async (patch) => {
        settings = { ...settings, ...patch };
      },
    },
    attachments: { directory: folders.attachments },
    onError,
  });
  const items = async () =>
    (await data.request<{ items: number }>({ type: "manifest" })).items;
  const photo = join(folders.attachments, "a.jpg");
  fs.mkdirSync(folders.attachments, { recursive: true });
  fs.writeFileSync(photo, "x");
  await data.request({ type: "op", channel: "add", input: "a.jpg" });

  const backup = await service.create("manual");
  const packed = (real.readFileSync as typeof FileSystem.readFileSync)(
    backup.path
  );
  expect(packed.includes("a.jpg")).toBe(true);
  for (const name of HELD) expect(packed.includes(name)).toBe(false);
  expect(fs.readdirSync(extraFolder)).toHaveLength(1);
  expect(settings.extraFolderError).toBeNull();

  const { handlers } = createProgramErase({
    data,
    backup: () => ({ erase }),
    folder: folders.folder,
    attachments: folders.attachments,
    guard: { check: () => null as never },
    onWiped: async () => undefined,
    onErased: async () => undefined,
    onError,
  });
  expect(await handlers["backup:erase-all"]({}, {} as never)).toEqual({
    erased: true,
  });
  expect(await items()).toBe(0);
  expect(fs.existsSync(photo)).toBe(false);

  await service.restore(backup.path);
  expect(await items()).toBe(1);
  expect(fs.existsSync(photo)).toBe(true);
  await data.stop();

  expect(onError).not.toHaveBeenCalled();
  expect(refused).toEqual([]);
  for (const name of HELD)
    expect(real.readFileSync(join(root, name), "utf8")).toBe("held");
});
