import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { afterEach, beforeEach, expect, test } from "vitest";

const DATA = createRequire(import.meta.url).resolve("@handijitcom/data/node");
const STEPS = 6;
const ROWS = 40_000;
/**
 * A data process: opens the file with `steps` schema steps. Every step but the first rewrites all rows and
 * adds a column, so a step done twice or half shows in the sum or fails.
 */
const PROCESS = `
const { createDataHost } = require(${JSON.stringify(DATA)});
const [dataDirectory, backupDirectory, steps] = process.argv.slice(1);
const host = createDataHost({
  databaseFile: "data.sqlite",
  migrations: Array.from({ length: Number(steps) }, (_, at) => ({
    version: at + 1,
    name: "step" + at,
    up: (db) => {
      if (at === 0)
        db.exec("CREATE TABLE item (id INTEGER PRIMARY KEY, n INTEGER, word TEXT); WITH RECURSIVE c(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM c WHERE i < ${String(ROWS)}) INSERT INTO item SELECT i, 0, hex(randomblob(100)) FROM c");
      else {
        db.exec("ALTER TABLE item ADD COLUMN s" + at + " INTEGER");
        db.exec("UPDATE item SET n = n + 1, s" + at + " = id, word = lower(word)");
      }
      process.stdout.write("step " + at + "\\n");
    },
  })),
  summarize: () => ({}),
  emptySummary: {},
  createEngine: () => ({ ops: {} }),
});
const reply = host.answer(1, { type: "init", dataDirectory, backupDirectory });
host.close();
process.exit(reply.ok ? 0 : 1);
`;

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "hd-killed-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Opens the file in a process of its own, killed `killAfter` ms after it started its work. */
const run = (
  folder: string,
  steps: number,
  killAfter?: number
): Promise<{ code: number | null; ms: number }> =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [
      "-e",
      PROCESS,
      join(folder, "veri"),
      join(folder, "yedekler"),
      String(steps),
    ]);
    let startedAt = 0;
    const copies = join(folder, "yedekler");
    // Its work starts with the copy of the file.
    const watch = setInterval(() => {
      if (!existsSync(copies) || readdirSync(copies).length === 0) return;
      clearInterval(watch);
      startedAt = Date.now();
      if (killAfter !== undefined)
        setTimeout(() => child.kill("SIGKILL"), killAfter);
    }, 1);
    child.on("exit", (code) => {
      clearInterval(watch);
      resolve({ code, ms: Date.now() - startedAt });
    });
  });

const read = (folder: string) => {
  const db = new DatabaseSync(join(folder, "veri", "data.sqlite"));
  try {
    const one = (sql: string) =>
      Object.values(db.prepare(sql).get() as object)[0] as number | string;
    return {
      version: one("PRAGMA user_version") as number,
      check: one("PRAGMA integrity_check"),
      rows: one("SELECT COUNT(*) FROM item"),
      least: one("SELECT MIN(n) FROM item"),
      most: one("SELECT MAX(n) FROM item"),
    };
  } finally {
    db.close();
  }
};

test("a schema change killed at any moment leaves a whole file, and the next start finishes it", async () => {
  const old = join(root, "old");
  mkdirSync(join(old, "veri"), { recursive: true });
  expect((await run(old, 1)).code).toBe(0);
  rmSync(join(old, "yedekler"), { recursive: true, force: true });

  const whole = join(root, "whole");
  cpSync(old, whole, { recursive: true });
  const { ms } = await run(whole, STEPS);

  const versions = new Set<number>();
  for (let at = 0; at < 10; at += 1) {
    const folder = join(root, `killed-${String(at)}`);
    cpSync(old, folder, { recursive: true });
    const killed = await run(folder, STEPS, Math.round((ms * at) / 10));
    // Killed, unless it was faster this time.
    expect([null, 0]).toContain(killed.code);
    const left = read(folder);
    versions.add(left.version);
    // Every step is there whole or not at all: each adds one to every row.
    expect(left).toEqual({
      version: left.version,
      check: "ok",
      rows: ROWS,
      least: left.version - 1,
      most: left.version - 1,
    });
    expect((await run(folder, STEPS)).code).toBe(0);
    expect(read(folder)).toEqual({
      version: STEPS,
      check: "ok",
      rows: ROWS,
      least: STEPS - 1,
      most: STEPS - 1,
    });
  }
  // It was cut on its way, not only at one end.
  expect(versions.size).toBeGreaterThan(1);
}, 120_000);
