import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import type * as FileSystem from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { DataError } from "@handijitcom/data";
import type { DataRequester } from "@handijitcom/data/node";
import { describe, expect, test, vi } from "vitest";

const files = vi.hoisted(() => ({ held: "" }));
vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof FileSystem>();
  return {
    ...real,
    rm: (...given: Parameters<typeof real.rm>) =>
      files.held !== "" && String(given[0]).endsWith(files.held)
        ? Promise.reject(new Error("EBUSY"))
        : real.rm(...given),
  };
});

import {
  createProgramErase,
  ERASE_REFUSALS,
} from "../../lib/program/program-erase";

type Refusal = { code: string; message: string };
/** A computer: its folder and its records outlive the program that runs on it. */
const computer = (
  folder: string = mkdtempSync(join(tmpdir(), "hd-erase-"))
) => {
  const attachments = join(folder, "ekler");
  mkdirSync(attachments);
  writeFileSync(join(attachments, "a.jpg"), "x");
  return { folder, attachments, records: 12, settings: "kullanıcının" };
};
type Computer = ReturnType<typeof computer>;

const programOn = (
  on: Computer,
  {
    backup = async () => [],
    health = "ok",
    refusal = null,
    cutAt = "",
  }: {
    backup?: () => Promise<readonly string[]>;
    health?: string;
    refusal?: Refusal | null;
    /** Where the program goes off. */
    cutAt?: "" | "reset" | "after reset" | "settings" | "after settings";
  } = {}
) => {
  const cut = (at: string): void => {
    if (cutAt === at) throw new Error("the power went");
  };
  const request = vi.fn(async ({ type }: { type: string }) => {
    if (type === "attachments") return ["a.jpg", "b.pdf"];
    if (type === "reset") {
      cut("reset");
      on.records = 0;
      cut("after reset");
    }
    return { health };
  });
  const onErased = vi.fn(async () => undefined);
  const onError = vi.fn();
  const program = createProgramErase({
    data: { request: request as never },
    backup: () => ({
      erase: async (areMissingAccepted, wipe) => {
        const missing = await backup();
        if (missing.length === 0 || areMissingAccepted) await wipe();
        return missing;
      },
    }),
    folder: on.folder,
    attachments: on.attachments,
    guard: { check: () => refusal as never },
    onWiped: async () => {
      cut("settings");
      on.settings = "ilk";
      cut("after settings");
    },
    onErased,
    onError,
  });
  return {
    ...program,
    request,
    onErased,
    onError,
    summary: () =>
      program.handlers["backup:erase-summary"](undefined, {} as never),
    run: (areMissingAccepted?: boolean) =>
      program.handlers["backup:erase-all"](
        areMissingAccepted === undefined ? {} : { areMissingAccepted },
        {} as never
      ),
  };
};

const EMPTY = { records: 0, settings: "ilk", files: [] as string[] };
const FULL = { records: 12, settings: "kullanıcının", files: ["a.jpg"] };
const stateOf = ({ records, settings, attachments }: Computer) => ({
  records,
  settings,
  files: readdirSync(attachments),
});

describe("Tüm verileri sil", () => {
  test("says how many files would go", async () => {
    expect(await programOn(computer()).summary()).toEqual({ files: 2 });
  });

  test("deletes everything and starts as new", async () => {
    const on = computer();
    const { onErased, run } = programOn(on);
    expect(await run()).toEqual({ erased: true });
    expect(stateOf(on)).toEqual(EMPTY);
    expect(readdirSync(on.folder)).toEqual(["ekler"]);
    expect(onErased).toHaveBeenCalledTimes(1);
  });

  test("leaves the license's record and secret, beside the companies, as they were", async () => {
    const userData = mkdtempSync(join(tmpdir(), "hd-user-data-"));
    const kept = {
      "license.json": '{"key":"stays"}',
      [join("secrets", "license.clock.bin")]: "encrypted",
    };
    mkdirSync(join(userData, "secrets"));
    for (const [name, text] of Object.entries(kept))
      writeFileSync(join(userData, name), text);
    const folder = join(userData, "companies", "firma");
    mkdirSync(folder, { recursive: true });
    const on = computer(folder);

    expect(await programOn(on).run()).toEqual({ erased: true });

    expect(stateOf(on)).toEqual(EMPTY);
    for (const [name, text] of Object.entries(kept))
      expect(readFileSync(join(userData, name), "utf8")).toBe(text);
  });

  test.each([
    [
      "the backup's own sentence",
      new DataError("Diskte yer yok.", "BACKUP_NO_SPACE"),
      { code: "BACKUP_NO_SPACE", message: "Diskte yer yok." },
    ],
    [
      "a plain sentence for a fault",
      new Error("EIO"),
      { code: "BACKUP_FAILED", message: ERASE_REFUSALS.failed },
    ],
    [
      "a plain sentence for a fault without a code",
      new DataError("for developers", "DATA_ERROR"),
      { code: "BACKUP_FAILED", message: ERASE_REFUSALS.failed },
    ],
  ])("deletes nothing without a backup: %s", async (_name, error, refusal) => {
    const on = computer();
    const { onErased, onError, run } = programOn(on, {
      backup: () => Promise.reject(error),
    });
    expect(await run()).toEqual({ erased: false, refusal });
    expect(stateOf(on)).toEqual(FULL);
    expect(onErased).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(error);
    await programOn(on).finish();
    expect(stateOf(on)).toEqual(FULL);
  });

  test("asks again when the backup could not take a file, and goes on once accepted", async () => {
    const on = computer();
    const { run } = programOn(on, { backup: async () => ["rapor.pdf"] });
    expect(await run()).toEqual({ erased: false, missing: ["rapor.pdf"] });
    expect(stateOf(on)).toEqual(FULL);
    expect(await run(true)).toEqual({ erased: true });
  });

  test("touches neither a damaged file nor a read-only program", async () => {
    const on = computer();
    expect(await programOn(on, { health: "corrupt" }).run()).toEqual({
      erased: false,
      refusal: { code: "DATA_CORRUPT", message: ERASE_REFUSALS.damaged },
    });
    const refusal = { code: "READ_ONLY", message: "Lisans bitti." };
    expect(await programOn(on, { refusal }).run()).toEqual({
      erased: false,
      refusal,
    });
    expect(stateOf(on)).toEqual(FULL);
  });

  test("says so when another program holds a file open", async () => {
    files.held = "ekler";
    const { onErased, onError, run } = programOn(computer());
    expect(await run()).toEqual({ erased: true, areFilesLeft: true });
    files.held = "";
    expect(onErased).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalled();
  });
});

describe("an erasure cut short", () => {
  test.each(["reset", "after reset", "settings", "after settings"] as const)(
    "is finished by the next start: %s",
    async (cutAt) => {
      const on = computer();
      const cut = programOn(on, { cutAt });
      expect(await cut.run()).toEqual({
        erased: false,
        refusal: {
          code: "ERASE_UNFINISHED",
          message: ERASE_REFUSALS.unfinished,
        },
      });
      expect(cut.onErased).not.toHaveBeenCalled();
      // Whatever is written until then would be deleted with the rest, so nothing is.
      const held = cut.hold({ request: vi.fn() });
      await expect(held.request({ type: "manifest" })).rejects.toThrow(
        ERASE_REFUSALS.gone
      );

      await programOn(on).finish();
      expect(stateOf(on)).toEqual(EMPTY);
      const later = programOn(on);
      on.records = 1;
      await later.finish();
      expect(on.records).toBe(1);
    }
  );

  test("leaves the records when it went off before the mark was whole", async () => {
    const on = computer();
    writeFileSync(join(on.folder, "erasing.part"), "");
    await programOn(on).finish();
    expect(stateOf(on)).toEqual(FULL);
  });

  test("keeps the mark, and says so, when the mark itself cannot be deleted", async () => {
    const on = computer();
    files.held = "erasing";
    const stuck = programOn(on);
    expect((await stuck.run()).refusal?.code).toBe("ERASE_UNFINISHED");
    files.held = "";
    expect(existsSync(join(on.folder, "erasing"))).toBe(true);
    // Asked again in the same program, it ends.
    expect(await stuck.run()).toEqual({ erased: true });
  });
});

describe("what else reaches the records meanwhile", () => {
  test.each<[string, () => Promise<string[]>, boolean]>([
    ["waits and is refused once they are gone", async () => [], false],
    [
      "waits and goes on when nothing was deleted",
      async () => ["rapor.pdf"],
      true,
    ],
  ])("%s", async (_name, backup, goesOn) => {
    let end!: () => void;
    const taking = new Promise<void>((resolve) => (end = resolve));
    const { hold, run } = programOn(computer(), {
      backup: async () => {
        await taking;
        return backup();
      },
    });
    const request = vi.fn(async () => "yazıldı");
    const held = hold({
      request: request as unknown as DataRequester["request"],
      name: "ortak",
    });
    expect(held.name).toBe("ortak");
    const work = run();
    await vi.waitFor(async () => {
      await Promise.resolve();
    });
    const write = held.request({ type: "manifest" }).catch(String);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(request).not.toHaveBeenCalled();
    end();
    await work;
    expect(await write).toBe(
      goesOn ? "yazıldı" : `DataError: ${ERASE_REFUSALS.gone}`
    );
    expect(request).toHaveBeenCalledTimes(goesOn ? 1 : 0);
    expect(await held.request({ type: "manifest" })).toBe("yazıldı");
  });
});
