import { act, fireEvent, screen } from "@testing-library/react";
import { DateField, DateRange } from "@handijitcom/ui";
import type { DateRangeValue } from "@handijitcom/ui";
import { useState } from "react";
import { describe, expect, test } from "vitest";

import { useDayRange } from "../../lib/react";
import { renderUi } from "../react-screens/ui";

const TODAY = "2027-01-02";
/** What the browser tells while 28.12.2026 is typed over 02.01.2027. */
const TYPED = [
  "2027-01-28",
  "2027-12-28",
  "0002-12-28",
  "0020-12-28",
  "0202-12-28",
  "2026-12-28",
];

const Fields = ({
  from = TODAY,
  to = from,
  keeps,
}: {
  from?: string;
  to?: string;
  keeps?: "end" | "length";
}) => {
  const [range, setRange] = useState({ start: from, end: to });
  const days = useDayRange(range, setRange, keeps && { keeps });
  return (
    <>
      <DateField
        aria-label="İlk gün"
        value={range.start}
        onChange={(event) => days.setStart(event.target.value)}
      />
      <DateField
        aria-label="Son gün"
        value={range.end}
        onChange={(event) => days.setEnd(event.target.value)}
      />
      <button onClick={() => setRange({ start: TODAY, end: "2027-01-09" })}>
        Hafta
      </button>
    </>
  );
};

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const enter = (name: string) => act(() => field(name).focus());
const type = (name: string, ...values: string[]): void => {
  for (const value of values)
    fireEvent.change(field(name), { target: { value } });
};
const shown = () => [field("İlk gün").value, field("Son gün").value];

describe("useDayRange (8.40)", () => {
  test("the last day of one day follows the first, whatever is read while it is typed", () => {
    renderUi(<Fields />);
    enter("İlk gün");
    for (const value of TYPED) {
      type("İlk gün", value);
      expect(shown()).toEqual([value, value]);
    }
  });

  test("of more days it moves only while the first is past it, and comes back", () => {
    renderUi(<Fields to="2027-01-05" />);
    enter("İlk gün");
    type("İlk gün", "2027-01-08");
    expect(shown()).toEqual(["2027-01-08", "2027-01-08"]);
    type("İlk gün", "2027-01-03");
    expect(shown()).toEqual(["2027-01-03", "2027-01-05"]);
    type("İlk gün", ...TYPED);
    expect(shown()).toEqual(["2026-12-28", "2027-01-05"]);
  });

  test("each time the field is entered the range that stands there is the one that counts", () => {
    renderUi(<Fields to="2027-01-05" />);
    enter("İlk gün");
    type("İlk gün", "2027-01-08");
    enter("Son gün");
    enter("İlk gün");
    type("İlk gün", "2027-01-03");
    expect(shown()).toEqual(["2027-01-03", "2027-01-03"]);
  });

  test("another window looked at meanwhile does not end the typing", () => {
    renderUi(<Fields to="2027-01-05" />);
    enter("İlk gün");
    type("İlk gün", "2027-01-08");
    fireEvent.focusOut(field("İlk gün"));
    type("İlk gün", "2027-01-03");
    expect(shown()).toEqual(["2027-01-03", "2027-01-05"]);
  });

  test("a first day that is empty or half typed leaves the last one as it was, also when it is come back to", () => {
    renderUi(<Fields />);
    enter("İlk gün");
    type("İlk gün", "2027-12-28", "");
    expect(shown()).toEqual(["", TODAY]);
    enter("Son gün");
    enter("İlk gün");
    type("İlk gün", "2026-12-28");
    expect(shown()).toEqual(["2026-12-28", "2026-12-28"]);
  });

  test("a last day given by hand is the one that counts", () => {
    renderUi(<Fields />);
    enter("İlk gün");
    type("İlk gün", "2027-01-04", "");
    enter("Son gün");
    type("Son gün", "2027-01-06");
    enter("İlk gün");
    type("İlk gün", "2027-01-05");
    expect(shown()).toEqual(["2027-01-05", "2027-01-06"]);
  });

  test("a last day set while the first is in hand counts once that is left too", () => {
    renderUi(<Fields />);
    enter("İlk gün");
    type("İlk gün", "2027-01-04");
    type("Son gün", "2027-01-08");
    enter("Son gün");
    enter("İlk gün");
    type("İlk gün", "2027-01-05");
    expect(shown()).toEqual(["2027-01-05", "2027-01-08"]);
  });

  test("a range set from elsewhere is the one that counts", () => {
    renderUi(<Fields />);
    enter("İlk gün");
    type("İlk gün", "2027-01-04");
    fireEvent.click(screen.getByText("Hafta"));
    type("İlk gün", "2027-01-05");
    expect(shown()).toEqual(["2027-01-05", "2027-01-09"]);
  });

  test("a stay keeps its nights, counted from the range the field was entered with", () => {
    renderUi(<Fields from="2027-02-02" to="2027-02-04" keeps="length" />);
    enter("İlk gün");
    // The days on the way, a half-typed one and the 31st of February among them.
    for (const [value, last] of [
      ["2027-10-02", "2027-10-04"],
      ["", "2027-02-04"],
      ["2027-10-31", "2027-11-02"],
      ["2027-02-31", "2027-02-04"],
      ["0002-10-31", "0002-11-02"],
      ["9999-12-31", "2027-02-04"],
      ["2026-10-31", "2026-11-02"],
    ] as const) {
      type("İlk gün", value);
      expect(shown()[1]).toBe(last);
    }
    enter("Son gün");
    type("Son gün", "2026-11-05");
    enter("İlk gün");
    type("İlk gün", "2026-11-01");
    expect(shown()).toEqual(["2026-11-01", "2026-11-06"]);
  });

  test("without nights to keep the last day goes with the first as it does elsewhere", () => {
    const { unmount } = renderUi(
      <Fields from="2027-02-04" to="2027-02-02" keeps="length" />
    );
    type("İlk gün", "2027-02-01");
    expect(shown()).toEqual(["2027-02-01", "2027-02-02"]);
    unmount();
    renderUi(<Fields from="" keeps="length" />);
    type("İlk gün", "2027-02-01");
    expect(shown()).toEqual(["2027-02-01", "2027-02-01"]);
  });

  test("DateRange takes it as its onChange", () => {
    const seen: DateRangeValue[] = [];
    const Range = () => {
      const [range, setRange] = useState({ start: TODAY, end: TODAY });
      const days = useDayRange(range, (next) => {
        seen.push(next);
        setRange(next);
      });
      return (
        <>
          <DateRange
            startLabel="İlk gün"
            endLabel="Son gün"
            value={range}
            onChange={days.setRange}
          />
          <button onClick={() => days.setRange(range)}>Aynı</button>
        </>
      );
    };
    renderUi(<Range />);
    enter("İlk gün");
    type("İlk gün", ...TYPED);
    expect(shown()).toEqual(["2026-12-28", "2026-12-28"]);
    enter("Son gün");
    type("Son gün", "2026-12-31");
    expect(shown()).toEqual(["2026-12-28", "2026-12-31"]);
    const count = seen.length;
    fireEvent.click(screen.getByText("Aynı"));
    expect(seen).toHaveLength(count);
  });
});
