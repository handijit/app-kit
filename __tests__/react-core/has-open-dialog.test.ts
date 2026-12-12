import { describe, expect, test } from "vitest";

import { hasOpenDialog } from "../../lib/react/platform/has-open-dialog";

describe("hasOpenDialog", () => {
  test("should be false without a document", () => {
    expect(typeof document).toBe("undefined");
    expect(hasOpenDialog()).toBe(false);
  });
});
