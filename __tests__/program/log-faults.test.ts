import { DataError } from "@handijitcom/data";
import { describe, expect, test, vi } from "vitest";

import { logFaults } from "../../lib/program/log-faults";

const REQUEST = {
  type: "op",
  channel: "party.risk.flag",
  input: { name: "Ayşe Yılmaz" },
  actorId: null,
} as never;

const watched = (request: () => Promise<unknown>) => {
  const error = vi.fn();
  const client = {
    request: request as <T>(asked: never) => Promise<T>,
    stop: vi.fn(),
  };
  return { error, client, data: logFaults(client, { error }) };
};

describe("logFaults", () => {
  test("should log a fault with its operation and its cause, never the input", async () => {
    const fault = new DataError("Cannot read properties of undefined");
    const { data, error } = watched(() => Promise.reject(fault));
    await expect(data.request(REQUEST)).rejects.toBe(fault);
    expect(error.mock.calls).toEqual([
      [
        "An operation failed",
        {
          operation: "party.risk.flag",
          cause: "DataError: Cannot read properties of undefined",
        },
      ],
    ]);
    expect(JSON.stringify(error.mock.calls)).not.toContain("Ayşe");
  });

  test("should name a request that is no operation by its type", async () => {
    const { data, error } = watched(() => Promise.reject(new Error("gone")));
    await expect(data.request({ type: "manifest" } as never)).rejects.toThrow(
      "gone"
    );
    expect(error).toHaveBeenCalledWith("An operation failed", {
      operation: "manifest",
      cause: "Error: gone",
    });
  });

  test("should pass a refusal and an answer on without a line in the log", async () => {
    const refusal = new DataError("Bu kayıt değişti.", "VERSION_CONFLICT");
    const refused = watched(() => Promise.reject(refusal));
    await expect(refused.data.request(REQUEST)).rejects.toBe(refusal);
    expect(refused.error).not.toHaveBeenCalled();
    const answered = watched(() => Promise.resolve({ ok: true }));
    await expect(answered.data.request(REQUEST)).resolves.toEqual({ ok: true });
    expect(answered.error).not.toHaveBeenCalled();
    expect(answered.data.stop).toBe(answered.client.stop);
  });
});
