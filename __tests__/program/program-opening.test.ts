import { ServiceError } from "@handijitcom/data";
import { describe, expect, test, vi } from "vitest";

import {
  createProgramOpening,
  OPENING_ERRORS,
} from "../../lib/program/program-opening";

const EVENT = {} as never;
const failure = (code: string): Error =>
  Object.assign(new Error("technical"), { code });

describe("createProgramOpening", () => {
  test("should say why plain data did not open until it does", async () => {
    const open = vi.fn(async () => undefined);
    const onError = vi.fn();
    const opening = createProgramOpening({ open, onError });
    const state = () => opening.handlers["encryption:state"](undefined, EVENT);
    const retry = () => opening.handlers["encryption:retry"](undefined, EVENT);
    open.mockRejectedValueOnce(failure("DATA_CORRUPT"));
    await opening.start();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(opening.isOpen()).toBe(false);
    expect(await state()).toEqual({
      status: "failed",
      reason: "damaged",
      message: OPENING_ERRORS.damaged,
    });
    open.mockRejectedValueOnce(failure("OUT_OF_MEMORY"));
    expect(await retry()).toMatchObject({ reason: "memory" });
    open.mockRejectedValueOnce(failure("PROCESS_EXIT"));
    expect(await retry()).toMatchObject({ message: OPENING_ERRORS.other });
    open.mockRejectedValueOnce(
      new ServiceError("Programı güncelleyin.", "SCHEMA_TOO_NEW")
    );
    expect(await retry()).toEqual({
      status: "failed",
      reason: "other",
      message: "Programı güncelleyin.",
    });
    // A second click while the first is at work opens nothing twice.
    open.mockClear();
    expect(await Promise.all([retry(), retry()])).toEqual([
      { status: "off" },
      { status: "off" },
    ]);
    expect(open).toHaveBeenCalledTimes(1);
    expect(opening.isOpen()).toBe(true);
    expect(await state()).toEqual({ status: "off" });
  });
});
