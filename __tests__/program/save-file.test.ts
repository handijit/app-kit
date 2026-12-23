import type * as Files from "node:fs/promises";
import {
  chmod,
  lstat,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { RENAME_TRIES, saveFile } from "../../lib/program/save-file";

const m = vi.hoisted(() => ({
  writeFile: vi.fn(),
  rename: vi.fn(),
  rm: vi.fn(),
}));
vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof Files>();
  m.writeFile.mockImplementation(real.writeFile);
  m.rename.mockImplementation(real.rename);
  m.rm.mockImplementation(real.rm);
  return { ...real, ...m };
});

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const failure = (code: string): Error =>
  Object.assign(new Error(code), { code });

let folder = "";
let file = "";
const kept = (): Promise<string> => readFile(file, "utf8");

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "save-file-"));
  file = join(folder, "Rapor.xlsx");
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe("saveFile", () => {
  test("should write a new file and replace an old one, leaving nothing beside it", async () => {
    await saveFile(file, bytes("ilk"));
    expect(await kept()).toBe("ilk");
    await saveFile(file, bytes("son"));
    expect(await kept()).toBe("son");
    expect(await readdir(folder)).toEqual(["Rapor.xlsx"]);
  });

  test("should keep the old file and no other when the disk fills halfway", async () => {
    await writeFile(file, "eski");
    const { writeFile: real } =
      await vi.importActual<typeof Files>("node:fs/promises");
    m.writeFile.mockImplementationOnce(async (path: string) => {
      await real(path, "yar");
      throw failure("ENOSPC");
    });
    await expect(saveFile(file, bytes("yarım kalan"))).rejects.toThrow(
      "ENOSPC"
    );
    expect(await kept()).toBe("eski");
    expect(await readdir(folder)).toEqual(["Rapor.xlsx"]);
  });

  test("should say why the write failed though the cleanup fails too", async () => {
    m.writeFile.mockRejectedValueOnce(failure("ENOSPC"));
    m.rm.mockRejectedValueOnce(failure("EIO"));
    await expect(saveFile(file, bytes("x"))).rejects.toThrow("ENOSPC");
  });

  test("should fail for a folder that is not there, and not open it", async () => {
    const missing = join(folder, "yok", "a.xlsx");
    await expect(saveFile(missing, bytes("x"))).rejects.toThrow("ENOENT");
    await expect(saveFile(join(file, "a"), bytes("x"))).rejects.toThrow(
      "ENOENT"
    );
    expect(await readdir(folder)).toEqual([]);
  });

  test("should pass on what keeps the old file from being looked at", async () => {
    await writeFile(file, "eski");
    await expect(saveFile(join(file, "a"), bytes("x"))).rejects.toThrow(
      /ENOTDIR|ENOENT/
    );
  });

  test("should leave a file open in Excel as it was, after waiting a little", async () => {
    await writeFile(file, "eski");
    m.rename.mockClear();
    for (let turn = 0; turn < RENAME_TRIES; turn += 1)
      m.rename.mockRejectedValueOnce(failure("EPERM"));
    await expect(saveFile(file, bytes("yeni"))).rejects.toThrow("EPERM");
    expect(m.rename).toHaveBeenCalledTimes(RENAME_TRIES);
    expect(await kept()).toBe("eski");
    expect(await readdir(folder)).toEqual(["Rapor.xlsx"]);
  });

  test("should wait for a scanner that holds the file, and for nothing else", async () => {
    m.rename.mockRejectedValueOnce(failure("EBUSY"));
    await saveFile(file, bytes("yeni"));
    expect(await kept()).toBe("yeni");
    m.rename.mockClear();
    m.rename.mockRejectedValueOnce(new Error("başka"));
    await expect(saveFile(file, bytes("x"))).rejects.toThrow("başka");
    expect(m.rename).toHaveBeenCalledTimes(1);
  });

  // Windows has neither these permissions nor links without a right of their own.
  test.skipIf(process.platform === "win32")(
    "should keep the permissions, write through a link and refuse a read-only file",
    async () => {
      await writeFile(file, "eski");
      await chmod(file, 0o664);
      const link = join(folder, "bağ.xlsx");
      await symlink(file, link);
      await saveFile(link, bytes("yeni"));
      expect((await lstat(link)).isSymbolicLink()).toBe(true);
      expect(await kept()).toBe("yeni");
      expect((await stat(file)).mode & 0o777).toBe(0o664);
      await chmod(file, 0o444);
      await expect(saveFile(file, bytes("x"))).rejects.toThrow("EACCES");
      expect(await kept()).toBe("yeni");
    }
  );
});
