import { describe, expect, test } from "vitest";

import { paymentBalance } from "@handijitcom/app-kit";

const line = (method: "cash" | "card", amount: number | null) => ({
  id: `${method}-${amount}`,
  method,
  amount,
});

describe("paymentBalance", () => {
  test.each([
    ["nothing typed yet", [line("cash", null)], [0, 1000, 0, 0, false]],
    [
      "a part paid",
      [line("cash", 300), line("card", 200)],
      [500, 500, 0, 0, false],
    ],
    [
      "paid exactly",
      [line("cash", 300), line("card", 700)],
      [1000, 0, 0, 0, true],
    ],
    [
      "over in cash",
      [line("cash", 600), line("card", 700)],
      [1300, 0, 300, 0, true],
    ],
    ["over by card", [line("card", 1200)], [1200, 0, 0, 200, false]],
    [
      "over by more than the cash",
      [line("cash", 100), line("card", 1200)],
      [1300, 0, 100, 200, false],
    ],
  ])(
    "should balance %s",
    (_case, lines, [paid, remaining, change, excess, isSettled]) => {
      expect(paymentBalance(1000, lines, ["cash"])).toEqual({
        paid,
        remaining,
        change,
        excess,
        isSettled,
      });
    }
  );
});
