import { describe, expect, test } from "vitest";

import { clearFields, fillFields } from "../../lib/index";

const BLANK = { name: "", phone: "", make: "" };
const ALI = { name: "Ali Kaya", phone: "0532 111 22 33", make: "" };
const AYSE = { name: "Ayşe Can", phone: "0533 444 55 66" };

describe("fillFields", () => {
  test("fills the blank fields and the one picked in; a detail the record lacks writes nothing", () => {
    expect(
      fillFields({ ...BLANK, name: "ali", make: "Fiat" }, ALI, {
        field: "name",
      })
    ).toEqual({
      values: { name: "Ali Kaya", phone: "0532 111 22 33", make: "Fiat" },
      filled: { name: "Ali Kaya", phone: "0532 111 22 33" },
      kept: [],
    });
  });

  // Guard: a phone the user had typed was gone the moment a customer was picked.
  test("what the user typed is never written over, and is named", () => {
    const { values, filled, kept } = fillFields(
      { ...BLANK, phone: "0555 000 00 00" },
      ALI
    );
    expect(values.phone).toBe("0555 000 00 00");
    expect(kept).toEqual(["phone"]);
    expect(filled).toEqual({ name: "Ali Kaya" });
    // The same text typed by hand is no difference to speak of.
    expect(fillFields({ ...BLANK, phone: ALI.phone }, ALI).kept).toEqual([]);
  });

  test("another pick replaces what the first wrote, not what was changed since", () => {
    const first = fillFields(BLANK, { ...ALI, make: "Fiat" });
    const next = fillFields(first.values, AYSE, { filled: first.filled });
    expect(next.values).toEqual({ ...AYSE, make: "" });
    const changed = { ...first.values, phone: "0555 000 00 00" };
    expect(fillFields(changed, AYSE, { filled: first.filled })).toEqual({
      values: { name: "Ayşe Can", phone: "0555 000 00 00", make: "" },
      filled: { name: "Ayşe Can" },
      kept: ["phone"],
    });
  });

  test("taken back, only what the pick wrote and nobody changed goes", () => {
    const { values, filled } = fillFields({ ...BLANK, make: "Fiat" }, ALI);
    expect(clearFields({ ...values, name: "Ali Kaya (oğlu)" }, filled)).toEqual(
      { name: "Ali Kaya (oğlu)", phone: "", make: "Fiat" }
    );
  });
});
