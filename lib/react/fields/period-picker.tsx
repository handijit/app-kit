import {
  EVERY_DAY,
  PERIOD_CHOICES,
  periodChoiceOf,
  periodOf,
  todayIso,
} from "@handijitcom/app-kit";
import type { Period, PeriodChoice } from "@handijitcom/app-kit";
import {
  Button,
  DateRange,
  IconButton,
  Select,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import { XLg } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

type PeriodPickerProps = {
  /** The days looked at; start with `EVERY_DAY`, the user narrows them. */
  value: Period;
  onChange: (value: Period) => void;
  /** The company's day, which "Bu ay" and "Bu yıl" end on. Default today in Turkey. */
  today?: string | undefined;
  /** What the days are of, for a screen with more than one ("Vade"). Default "Dönem". */
  label?: string | undefined;
  /** Whether every day may be asked for; false offers neither "Tümü" nor an open end. */
  hasEveryDay?: boolean | undefined;
  testId?: string | undefined;
};

/**
 * The one period picker of every list, statement and report, on one line: Bugün, Bu ay, Geçen ay, Bu
 * yıl, Geçen yıl, Tümü, or "Tarih seç", which alone shows the two boxes for days of the user's own;
 * "Tümünü göster" takes a narrowed period back in one press.
 */
const PeriodPicker = ({
  value,
  onChange,
  today = todayIso(),
  label,
  hasEveryDay = true,
  testId,
}: PeriodPickerProps): ReactElement => {
  const words = useAppKit().labels.templates.period;
  const name = label ?? words.label;
  // "Tarih seç" stays chosen while the days in the boxes happen to have a name.
  const [isOwn, setOwn] = useState(false);
  const chosen = isOwn ? "custom" : periodChoiceOf(value, today);
  const offered: readonly (PeriodChoice | "custom")[] = [
    ...PERIOD_CHOICES.filter((choice) => hasEveryDay || choice !== "all"),
    "custom",
  ];
  const showAll = (): void => {
    setOwn(false);
    onChange(EVERY_DAY);
  };
  return (
    <span className="hd-period" data-testid={testId}>
      <Select<PeriodChoice | "custom">
        size="sm"
        label={name}
        value={chosen}
        options={offered.map((choice) => ({
          value: choice,
          label: words.choices[choice],
        }))}
        onChange={(choice) => {
          setOwn(choice === "custom");
          if (choice !== "custom") onChange(periodOf(choice, today));
        }}
      />
      {chosen === "custom" && (
        <DateRange
          size="sm"
          startLabel={
            label === undefined ? words.from : `${name}: ${words.from}`
          }
          endLabel={label === undefined ? words.to : `${name}: ${words.to}`}
          value={{ start: value.from ?? "", end: value.to ?? "" }}
          onChange={({ start, end }) => {
            // An emptied box opens its end; where every day is not offered the day before it stays.
            if (!hasEveryDay && (start === "" || end === "")) return;
            onChange({
              from: start === "" ? null : start,
              to: end === "" ? null : end,
            });
          }}
        />
      )}
      {hasEveryDay &&
        chosen !== "all" &&
        // Beside the boxes the line has room for its sign alone.
        (chosen === "custom" ? (
          <IconButton
            type="button"
            size="sm"
            label={words.showAll}
            icon={<XLg aria-hidden />}
            onClick={showAll}
          />
        ) : (
          <Button
            type="button"
            size={UISize.SMALL}
            variant={UIVariant.GHOST}
            onClick={showAll}
          >
            {words.showAll}
          </Button>
        ))}
    </span>
  );
};

export type { PeriodPickerProps };
export { PeriodPicker };
