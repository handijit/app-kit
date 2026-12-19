import {
  BackupError,
  DATA_TEXTS,
  DataError,
  SchemaTooNewError,
  ServiceError,
} from "@handijitcom/data";
import { describe, expect, test, vi } from "vitest";

import {
  DEFAULT_LABELS,
  failedResult,
  isUserFacing,
  UserError,
  userMessageOf,
  withUserErrors,
} from "@handijitcom/app-kit";

const UNEXPECTED = DEFAULT_LABELS.errors.unexpected;

class CariError extends ServiceError {
  constructor(message: string) {
    super(message, "CARI_CLOSED");
    this.name = "CariError";
  }
}

const enospc = (): Error =>
  Object.assign(new Error("ENOSPC: no space left on device"), {
    code: "ENOSPC",
  });

describe("UserError", () => {
  test("should carry its message, name and code", () => {
    const error = new UserError("Bu işlem için yetkiniz yok.", "FORBIDDEN");
    expect(error.message).toBe("Bu işlem için yetkiniz yok.");
    expect(error.name).toBe("UserError");
    expect(error.code).toBe("FORBIDDEN");
    expect(error instanceof Error).toBe(true);
  });

  test("should default its code to FAILED", () => {
    expect(new UserError("Olmadı.").code).toBe("FAILED");
  });
});

describe("isUserFacing", () => {
  test("should trust main's UserError and a package's ServiceError", () => {
    expect(isUserFacing(new UserError("Yetki yok."))).toBe(true);
    expect(isUserFacing(new CariError("Cari kapalı."))).toBe(true);
    expect(isUserFacing(new BackupError("Yedek değil.", "NOT_A_BACKUP"))).toBe(
      true
    );
  });

  test("should trust a DataError with one of the data process's codes", () => {
    expect(isUserFacing(new DataError("Disk dolu.", "DISK_FULL"))).toBe(true);
    expect(isUserFacing(new DataError("Zaman aşımı.", "TIMEOUT"))).toBe(true);
  });

  test("should trust a DataError with one of the program's refusal codes", () => {
    const conflict = new DataError("Başkası değiştirdi.", "CONFLICT");
    expect(isUserFacing(conflict)).toBe(false);
    expect(
      isUserFacing(conflict, { refusalCodes: ["INVALID", "CONFLICT"] })
    ).toBe(true);
    expect(
      isUserFacing(conflict, { refusalCodes: new Set(["CONFLICT"]) })
    ).toBe(true);
  });

  test("should not trust a schema version's developer message", () => {
    expect(isUserFacing(new SchemaTooNewError(3, 2))).toBe(false);
  });

  test("should not trust anything else", () => {
    expect(isUserFacing(new Error("Stok yetersiz."))).toBe(false);
    expect(isUserFacing(new DataError("x", "DATA_ERROR"))).toBe(false);
    expect(isUserFacing("Stok yetersiz.")).toBe(false);
    expect(isUserFacing(null)).toBe(false);
    expect(isUserFacing(undefined)).toBe(false);
  });
});

describe("userMessageOf", () => {
  test("should show a user-facing failure's own message", () => {
    expect(userMessageOf(new UserError("Lisansın süresi doldu."))).toBe(
      "Lisansın süresi doldu."
    );
    expect(userMessageOf(new CariError("Cari kapalı."))).toBe("Cari kapalı.");
    expect(
      userMessageOf(new DataError("Kendi metni.", "CONFLICT"), {
        refusalCodes: ["CONFLICT"],
      })
    ).toBe("Kendi metni.");
  });

  test("should write the data process's sentence for a code that came without one", () => {
    expect(userMessageOf(new DataError("", "DISK_FULL"))).toBe(
      DATA_TEXTS.host.diskFull
    );
    expect(userMessageOf(new DataError("", "DATA_CORRUPT"))).toBe(
      DATA_TEXTS.host.corrupt
    );
    expect(userMessageOf(new DataError("", "PROCESS_EXIT"))).toBe(
      DATA_TEXTS.client.processExit
    );
    expect(
      userMessageOf(new DataError("", "CONFLICT"), {
        refusalCodes: ["CONFLICT"],
      })
    ).toBe(UNEXPECTED);
    expect(userMessageOf(new UserError(""), { unexpected: "Olmadı." })).toBe(
      "Olmadı."
    );
    expect(userMessageOf(new CariError(""))).toBe(UNEXPECTED);
  });

  test("should write the schema sentence for a file a newer build wrote", () => {
    expect(userMessageOf(new SchemaTooNewError(3, 2))).toBe(
      DATA_TEXTS.host.schemaTooNew
    );
    expect(
      userMessageOf(new DataError("file v3, known v2", "SCHEMA_TOO_NEW"))
    ).toBe(DATA_TEXTS.host.schemaTooNew);
  });

  test("should recognise a full disk", () => {
    expect(userMessageOf(enospc())).toBe(DATA_TEXTS.host.diskFull);
    expect(userMessageOf({ code: "ENOSPC" })).toBe(UNEXPECTED);
    expect(
      userMessageOf("disk", { isDiskFull: (cause) => cause === "disk" })
    ).toBe(DATA_TEXTS.host.diskFull);
    expect(userMessageOf(enospc(), { isDiskFull: () => false })).toBe(
      UNEXPECTED
    );
  });

  test("should answer the general sentence for anything else", () => {
    expect(userMessageOf(new Error("Cannot read properties of null"))).toBe(
      UNEXPECTED
    );
    expect(userMessageOf(undefined)).toBe(UNEXPECTED);
    expect(userMessageOf(new Error("x"), { unexpected: "Genel." })).toBe(
      "Genel."
    );
  });
});

describe("failedResult", () => {
  test("should answer a failure branch with the user's sentence", () => {
    expect(failedResult(new UserError("Yetki yok."))).toEqual({
      ok: false,
      code: "FAILED",
      message: "Yetki yok.",
    });
    expect(failedResult(new Error("x"), { unexpected: "Olmadı." })).toEqual({
      ok: false,
      code: "FAILED",
      message: "Olmadı.",
    });
  });
});

describe("withUserErrors", () => {
  class IpcError extends Error {
    constructor(
      readonly channel: string,
      readonly detail: string
    ) {
      super(`[HANDLER_FAILED] ${channel}: ${detail}`);
    }
  }

  const setup = (options: { refusalCodes?: string[] } = {}) => {
    const onUnexpected = vi.fn();
    const toIpcError = vi.fn(
      (channel: string, message: string) => new IpcError(channel, message)
    );
    const wrap = <H extends Record<string, (...args: never[]) => unknown>>(
      handlers: H
    ): H =>
      withUserErrors(handlers, {
        isIpcError: (cause) => cause instanceof IpcError,
        toIpcError,
        onUnexpected,
        ...options,
      });
    return { onUnexpected, toIpcError, wrap };
  };

  test("should pass a handler's answer through", async () => {
    const { wrap } = setup();
    const handlers = wrap({
      sum: (a: number, b: number) => a + b,
      later: async (text: string) => Promise.resolve(text.toUpperCase()),
    });
    await expect(handlers.sum(2, 3)).resolves.toBe(5);
    await expect(handlers.later("a")).resolves.toBe("A");
    expect(Object.keys(handlers)).toEqual(["sum", "later"]);
  });

  test("should turn a refusal into an IPC error with its sentence, unlogged", async () => {
    const { wrap, onUnexpected, toIpcError } = setup();
    const handlers = wrap({
      "documents:save": () => {
        throw new UserError("Bu belge kesinleşti.");
      },
    });
    const failure = handlers["documents:save"]();
    await expect(failure).rejects.toBeInstanceOf(IpcError);
    await expect(failure).rejects.toMatchObject({
      channel: "documents:save",
      detail: "Bu belge kesinleşti.",
    });
    expect(toIpcError).toHaveBeenCalledTimes(1);
    expect(onUnexpected).toHaveBeenCalledTimes(0);
  });

  test("should log an unexpected failure and send the general sentence", async () => {
    const { wrap, onUnexpected } = setup();
    const cause = new TypeError("x is undefined");
    const handlers = wrap({
      "documents:get": async () => Promise.reject(cause),
    });
    await expect(handlers["documents:get"]()).rejects.toMatchObject({
      detail: UNEXPECTED,
    });
    expect(onUnexpected).toHaveBeenCalledTimes(1);
    expect(onUnexpected).toHaveBeenCalledWith("documents:get", cause);
  });

  test("should use the program's refusal codes", async () => {
    const { wrap, onUnexpected } = setup({ refusalCodes: ["CONFLICT"] });
    const handlers = wrap({
      save: () => {
        throw new DataError("Başkası değiştirdi.", "CONFLICT");
      },
    });
    await expect(handlers.save()).rejects.toMatchObject({
      detail: "Başkası değiştirdi.",
    });
    expect(onUnexpected).toHaveBeenCalledTimes(0);
  });

  test("should pass an IPC error through as it is", async () => {
    const { wrap, onUnexpected, toIpcError } = setup();
    const own = new IpcError("x", "Kendi metni.");
    const handlers = wrap({
      x: () => {
        throw own;
      },
    });
    await expect(handlers.x()).rejects.toBe(own);
    expect(toIpcError).toHaveBeenCalledTimes(0);
    expect(onUnexpected).toHaveBeenCalledTimes(0);
  });
});
