import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { DataError, ServiceError } from "@handijitcom/data";
import type { DataCapacity, DataKey } from "@handijitcom/data";
import { resolveDataKey, unwrapDataKey } from "@handijitcom/data/node";
import * as dataNode from "@handijitcom/data/node";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  createProgramEncryption,
  ENCRYPTION_ERRORS,
} from "../../lib/program/program-encryption";
import { PLAIN_ENCRYPTION_HANDLERS } from "../../lib/program/program-opening";

vi.mock("@handijitcom/data/node", async (original) => {
  const real = await original<typeof dataNode>();
  return {
    ...real,
    readRecoveryEnvelope: vi.fn(real.readRecoveryEnvelope),
    resolveDataKey: vi.fn(real.resolveDataKey),
    renewRecoveryCode: vi.fn(real.renewRecoveryCode),
  };
});

const EVENT = {} as never;
let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "app-kit-key-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const createVault = (kept = new Map<string, string>()) => ({
  read: vi.fn(async (name: string) => {
    const value = kept.get(name);
    return value === undefined
      ? { status: "missing" }
      : { status: "found", value };
  }),
  set: vi.fn(async (name: string, value: string) => void kept.set(name, value)),
});

const setup = ({
  vault = createVault(),
  open = vi.fn(async () => undefined),
  memory = () => 64 * 1024 ** 3,
  capacity,
}: {
  capacity?: () => Promise<DataCapacity | null | undefined>;
  vault?: ReturnType<typeof createVault>;
  open?: ReturnType<typeof vi.fn<() => Promise<undefined>>>;
  memory?: () => number;
} = {}) => {
  const rekey = vi.fn<(key: DataKey) => Promise<undefined>>(
    async () => undefined
  );
  const onError = vi.fn();
  const encryption = createProgramEncryption({
    vault: vault as never,
    dataFile: join(folder, "veri.db"),
    open,
    rekey,
    onError,
    memory,
    ...(capacity === undefined ? {} : { capacity }),
  });
  const { handlers } = encryption;
  return {
    encryption,
    vault,
    open,
    rekey,
    onError,
    state: async () => handlers["encryption:state"](undefined as never, EVENT),
    confirm: async (typed: string) =>
      handlers["encryption:confirm-code"]({ typed }, EVENT),
    unlock: async (recoveryCode: string) =>
      handlers["encryption:unlock"]({ recoveryCode }, EVENT),
    retry: async () => handlers["encryption:retry"](undefined as never, EVENT),
    renew: async () =>
      handlers["encryption:renew-code"](undefined as never, EVENT),
    cancel: async () =>
      handlers["encryption:cancel-renewal"](undefined as never, EVENT),
  };
};

/** The first start past its code; what the user has on paper. */
const started = async (options: Parameters<typeof setup>[0] = {}) => {
  const program = setup(options);
  await program.encryption.start();
  const state = await program.state();
  if (state.status !== "new-code") throw new Error(state.status);
  await program.confirm(state.recoveryCode.slice(-9));
  return { ...program, code: state.recoveryCode };
};

describe("createProgramEncryption", () => {
  test("should hold the data closed until the code's end is typed from the paper", async () => {
    const program = setup();
    const waiting = program.encryption.key();
    await program.encryption.start();
    const state = await program.state();
    expect(state).toMatchObject({ status: "new-code" });
    const { recoveryCode } = state as { recoveryCode: string };
    expect(await program.confirm("0000 0000")).toEqual({
      error: ENCRYPTION_ERRORS.mistyped,
      state,
    });
    // A retry changes nothing while a code waits: the same one stays on the screen.
    expect(await program.retry()).toBe(state);
    expect(program.open).not.toHaveBeenCalled();
    expect(program.encryption.isOpen()).toBe(false);
    expect(
      await program.confirm(` ${recoveryCode.slice(-9).toLowerCase()} `)
    ).toEqual({ error: null, state: { status: "ready", isMemoryLow: false } });
    expect(program.encryption.isOpen()).toBe(true);
    expect(await waiting).toBe(await program.encryption.key());
    expect(await program.confirm("x")).toMatchObject({
      error: null,
      state: { status: "ready" },
    });
    expect(await program.unlock("x")).toMatchObject({ error: null });
    expect(program.onError).not.toHaveBeenCalled();
  });

  test("should open by itself at the next start", async () => {
    const { vault } = await started();
    writeFileSync(join(folder, "veri.db"), "x");
    const next = setup({ vault });
    await next.encryption.start();
    expect(await next.state()).toEqual({ status: "ready", isMemoryLow: false });
    expect(await next.retry()).toMatchObject({ status: "ready" });
    expect(next.open).toHaveBeenCalledTimes(1);
  });

  test("should say when the key store refuses, and try again", async () => {
    const vault = createVault();
    vault.read.mockRejectedValueOnce(new Error("locked"));
    const program = setup({ vault });
    await program.encryption.start();
    expect(await program.state()).toEqual({
      status: "failed",
      reason: "key-store",
      message: ENCRYPTION_ERRORS.keyStore,
    });
    const next = await program.retry();
    expect(next.status).toBe("new-code");
    vault.set.mockRejectedValueOnce(new Error("locked"));
    const end = (next as { recoveryCode: string }).recoveryCode.slice(-9);
    expect(await program.confirm(end)).toEqual({
      error: ENCRYPTION_ERRORS.keyStore,
      state: next,
    });
    expect(await program.confirm(end)).toMatchObject({
      error: null,
      state: { status: "ready" },
    });
  });

  test("should ask for the code where the data came from another computer", async () => {
    const { encryption, code } = await started();
    const { recovery } = await encryption.key();
    const vault = createVault();
    vi.mocked(resolveDataKey).mockResolvedValueOnce({
      status: "needs-code",
      recover: async (typed) => {
        const dataKey = unwrapDataKey(recovery, typed);
        await vault.set("data-key", "x");
        return dataKey;
      },
    });
    vi.mocked(dataNode.readRecoveryEnvelope)
      .mockReturnValueOnce(recovery)
      .mockReturnValueOnce(recovery);
    const program = setup({ vault });
    await program.encryption.start();
    expect(await program.state()).toEqual({ status: "needs-code" });
    expect((await program.unlock("abc")).error).toMatch(/kod/i);
    program.vault.set.mockRejectedValueOnce(new Error("locked"));
    expect(await program.unlock(code)).toMatchObject({
      error: ENCRYPTION_ERRORS.keyStore,
    });
    expect(await program.unlock(code)).toMatchObject({
      error: null,
      state: { status: "ready" },
    });
    expect(JSON.stringify(program.onError.mock.calls)).not.toContain(code);
  });

  test("should say that a damaged file is not the code's fault", async () => {
    const { encryption } = await started();
    const { recovery } = await encryption.key();
    writeFileSync(join(folder, "veri.db"), "x");
    // Sound at the start, gone when the code is tried.
    vi.mocked(dataNode.readRecoveryEnvelope).mockReturnValueOnce(recovery);
    const program = setup();
    await program.encryption.start();
    expect(await program.unlock("ABCD")).toEqual({
      error: ENCRYPTION_ERRORS.unreadable,
      state: { status: "needs-code" },
    });
  });

  describe("a damaged file on a computer without its key", () => {
    const corrupt = () => new DataError("m", "DATA_CORRUPT");
    const LOST = {
      status: "failed",
      reason: "damaged",
      message: ENCRYPTION_ERRORS.damaged,
      isKeyMissing: true,
    };
    const lost = async (options: Parameters<typeof setup>[0] = {}) => {
      writeFileSync(join(folder, "veri.db"), "x");
      const program = setup(options);
      await program.encryption.start();
      return program;
    };

    // Guard: the code was asked for, and no code could open anything: a dead end beside sound
    // backups.
    test("should lead to the backups, not to a code that opens nothing", async () => {
      const program = await lost();
      expect(await program.state()).toEqual(LOST);
      expect(program.encryption.isKeyMissing()).toBe(true);
      expect(await program.encryption.backupKey()).toBeNull();
      expect(await program.retry()).toEqual(LOST);
      expect(program.open).not.toHaveBeenCalled();
    });

    test("should keep the key a backup's code gave, and open what was restored", async () => {
      const open = vi
        .fn(async () => undefined)
        .mockRejectedValueOnce(corrupt());
      const program = await lost({ open });
      const { dataKey } = dataNode.createDataKey();
      program.vault.set.mockRejectedValueOnce(new Error("locked"));
      await expect(program.encryption.adopt(dataKey)).rejects.toMatchObject({
        message: ENCRYPTION_ERRORS.keyStore,
      });
      expect(program.encryption.isKeyMissing()).toBe(true);
      await program.encryption.adopt(dataKey);
      expect(program.encryption.isKeyMissing()).toBe(false);
      expect(await program.encryption.backupKey()).toBe(dataKey);
      const state = await program.state();
      expect(state).toMatchObject({ status: "failed", reason: "damaged" });
      expect(state).not.toHaveProperty("isKeyMissing");
      expect(await program.retry()).toMatchObject({ status: "ready" });
    });

    test("should start over only once the new code is on paper", async () => {
      const open = vi
        .fn(async () => undefined)
        .mockRejectedValueOnce(corrupt());
      const program = await lost({ open });
      const empty = vi.fn(async () => undefined);
      await program.encryption.startOver(empty);
      const state = await program.retry();
      expect(state).toMatchObject({ status: "new-code" });
      expect(empty).not.toHaveBeenCalled();
      expect(program.vault.set).not.toHaveBeenCalled();
      const { recoveryCode } = state as { recoveryCode: string };
      expect(await program.confirm(recoveryCode.slice(-9))).toEqual({
        error: null,
        state: { status: "ready", isMemoryLow: false },
      });
      expect(empty).toHaveBeenCalledTimes(1);
      expect(program.encryption.isOpen()).toBe(true);
    });

    test("should stay on the damaged screen when the file cannot be put aside", async () => {
      const open = vi
        .fn(async () => undefined)
        .mockRejectedValueOnce(corrupt());
      const program = await lost({ open });
      await program.encryption.startOver(() =>
        Promise.reject(new DataError("m", "READ_ONLY"))
      );
      const { recoveryCode } = (await program.state()) as {
        recoveryCode: string;
      };
      expect(await program.confirm(recoveryCode.slice(-9))).toMatchObject({
        error: null,
        state: { status: "failed", reason: "damaged" },
      });
      // The key is this computer's now: from here on it is a damaged file like any other.
      expect(program.encryption.isKeyMissing()).toBe(false);
    });

    test("should empty nothing when the file opens after all", async () => {
      const program = await lost();
      const empty = vi.fn(async () => undefined);
      await program.encryption.startOver(empty);
      const { recoveryCode } = (await program.state()) as {
        recoveryCode: string;
      };
      await program.confirm(recoveryCode.slice(-9));
      expect(await program.state()).toMatchObject({ status: "ready" });
      expect(empty).not.toHaveBeenCalled();
    });
  });

  test("should ask for the code when this computer's key is another file's", async () => {
    const other = await started();
    const { recovery } = await other.encryption.key();
    const program = await started();
    vi.mocked(dataNode.readRecoveryEnvelope).mockReturnValueOnce(recovery);
    const open = vi
      .fn(async () => undefined)
      .mockRejectedValueOnce(
        new DataError("wrong key", "ENCRYPTION_KEY_WRONG")
      );
    const next = setup({ vault: program.vault, open });
    await next.encryption.start();
    expect(await next.state()).toEqual({ status: "needs-code" });
    expect(await next.unlock(other.code)).toMatchObject({
      error: null,
      state: { status: "ready" },
    });
    expect((await next.encryption.key()).key).toEqual(
      (await other.encryption.key()).key
    );
  });

  test.each([
    [new DataError("m", "OUT_OF_MEMORY"), 64, "memory"],
    [new DataError("m", "PROCESS_EXIT" as never), 1, "memory"],
    [new DataError("m", "PROCESS_EXIT" as never), 64, "other"],
    [new Error("m"), 64, "other"],
    [new ServiceError("Kendi cümlesi.", "CONFLICT"), 64, "other"],
    [new DataError("m", "DATA_ERROR"), 64, "other"],
    [new DataError("m", "DATA_CORRUPT"), 64, "damaged"],
    [null, 64, "other"],
  ])(
    "should tell why the data did not open: %s",
    async (cause, gib, reason) => {
      const { vault } = await started();
      const open = vi.fn(async () => undefined).mockRejectedValueOnce(cause);
      const program = setup({ vault, open, memory: () => gib * 1024 ** 3 });
      await program.encryption.start();
      const state = await program.state();
      expect(state).toMatchObject({ status: "failed", reason });
      if (cause instanceof ServiceError && cause.code === "CONFLICT")
        expect(state).toMatchObject({ message: "Kendi cümlesi." });
      if (cause instanceof DataError && cause.code === "DATA_ERROR")
        expect(state).toMatchObject({ message: ENCRYPTION_ERRORS.other });
      expect(program.onError).toHaveBeenCalledWith(cause);
      expect(await program.retry()).toEqual({
        status: "ready",
        isMemoryLow: gib === 1,
      });
    }
  );

  test.each([
    [79, null, undefined],
    [80, 14, { percent: 80, monthsLeft: 14 }],
    [100.4, null, { percent: 100, monthsLeft: null }],
  ])(
    "should tell how full the data is from 80 percent on: %s",
    async (percent, monthsLeft, room) => {
      const { vault } = await started();
      const program = setup({
        vault,
        capacity: async () => ({
          bytes: percent * 10,
          maxBytes: 1000,
          monthsLeft,
        }),
      });
      await program.encryption.start();
      expect(await program.state()).toEqual({
        status: "ready",
        isMemoryLow: false,
        ...(room === undefined ? {} : { room }),
      });
    }
  );

  test("should open the data when nobody can tell how full it is", async () => {
    const { vault } = await started();
    const cause = new Error("no answer");
    // An earlier data package answers nothing.
    for (const [capacity, told] of [
      [async () => undefined, []],
      [() => Promise.reject(cause), [[cause]]],
    ] as const) {
      const program = setup({ vault, capacity });
      await program.encryption.start();
      expect(await program.state()).toEqual({
        status: "ready",
        isMemoryLow: false,
      });
      expect(program.onError.mock.calls).toEqual(told);
    }
  });

  test("should renew the code only once it is on paper", async () => {
    const program = await started();
    const before = await program.encryption.key();
    // An action that fails does not hold the next one.
    vi.mocked(dataNode.renewRecoveryCode).mockImplementationOnce(() => {
      throw new Error("no randomness");
    });
    await expect(program.renew()).rejects.toThrow("no randomness");
    const first = await program.renew();
    expect(first.recoveryCode).not.toBe(program.code);
    expect(await program.cancel()).toBe(true);
    await program.confirm(String(first.recoveryCode).slice(-9));
    expect(program.rekey).not.toHaveBeenCalled();
    const { recoveryCode } = await program.renew();
    expect(await program.confirm("0")).toMatchObject({
      error: ENCRYPTION_ERRORS.mistyped,
    });
    expect(await program.confirm(String(recoveryCode).slice(-9))).toMatchObject(
      { error: null }
    );
    const after = await program.encryption.key();
    expect(program.rekey).toHaveBeenCalledWith(after);
    expect(after.key).toEqual(before.key);
    expect(unwrapDataKey(after.recovery, String(recoveryCode)).key).toEqual(
      before.key
    );
    // The next start finds the renewed key kept and confirmed.
    expect(
      await resolveDataKey({
        vault: program.vault as never,
        dataFile: join(folder, "veri.db"),
      })
    ).toMatchObject({ status: "ready" });
  });

  test("should renew nothing before the data is open", async () => {
    const program = setup();
    await program.encryption.start();
    expect(await program.renew()).toEqual({ recoveryCode: null });
    expect(await program.cancel()).toBe(true);
    // The first start's code still waits.
    expect(await program.state()).toMatchObject({ status: "new-code" });
  });

  test("should answer that a plain program has no key", () => {
    const off = { status: "off" };
    const call = (channel: keyof typeof PLAIN_ENCRYPTION_HANDLERS): unknown =>
      PLAIN_ENCRYPTION_HANDLERS[channel]({} as never, EVENT);
    expect(call("encryption:state")).toEqual(off);
    expect(call("encryption:retry")).toEqual(off);
    expect(call("encryption:confirm-code")).toEqual({
      error: null,
      state: off,
    });
    expect(call("encryption:unlock")).toEqual({ error: null, state: off });
    expect(call("encryption:renew-code")).toEqual({ recoveryCode: null });
    expect(call("encryption:cancel-renewal")).toBe(true);
  });
});
