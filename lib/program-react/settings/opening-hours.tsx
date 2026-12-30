import { formatDay, todayIso } from "@handijitcom/app-kit";
import {
  PatternState,
  TableCard,
  WriteButton,
  WriteFormDialog,
} from "@handijitcom/app-kit/react";
import {
  Checkbox,
  DataTable,
  DateField,
  Field,
  FormGrid,
  FormGridItem,
  Input,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import { flushSync } from "react-dom";

import { useFormSave } from "../forms/use-form-save";
import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";
import type { SettingsSectionState } from "./use-settings-form";

/** A weekday's hours: "1" is Monday. */
type DayHours = {
  readonly day: string;
  readonly start: string;
  readonly end: string;
};
type ClosedDay = {
  readonly id: string;
  readonly version: number;
  readonly date: string;
  readonly name: string;
  /** The only hours it is open; null for a day closed whole. */
  readonly start: string | null;
  readonly end: string | null;
};
/** What the `get` channel answers. */
type OpeningHours = {
  readonly hours: readonly DayHours[];
  readonly closedDays: readonly ClosedDay[];
};

const OPENING_HOURS_CHANNELS = Object.freeze({
  get: "calendar.hours.get",
  /** `{ hours }`. */
  save: "calendar.hours.save",
  /** `{ date, name, start, end }`. */
  close: "calendar.closedDays.save",
  /** `{ id, version }`. */
  reopen: "calendar.closedDays.remove",
});

const OPENING_HOURS_TEXTS = Object.freeze({
  label: "Çalışma saatleri",
  weekdays: [
    "Pazartesi",
    "Salı",
    "Çarşamba",
    "Perşembe",
    "Cuma",
    "Cumartesi",
    "Pazar",
  ] as readonly string[],
  openDays: "Açık günler",
  opens: "Açılış",
  closes: "Kapanış",
  closed: "Kapalı",
  saved: "Çalışma saatleri kaydedildi.",
  closedDays: "Kapalı günler",
  addClosedDay: "Kapalı gün ekle",
  noClosedDays: "Yazılmış kapalı gün yok; bayramları buraya ekleyin.",
  day: "Gün",
  dayRequired: "Günü seçin.",
  reason: "Neden",
  reasonRequired: "Nedenini yazın.",
  reasonHint: "Ramazan Bayramı, tadilat…",
  openOn: "Açık olduğu saat",
  closedWhole: "Bütün gün kapalı",
  halfDayHint: "Yarım günse yazın.",
  halfDay: "Yarım günün açılış ve kapanışını birlikte yazın.",
  remove: "Kaldır",
  actions: "İşlemler",
  submit: "Kaydet",
});

type Words = Required<OwnTexts<typeof OPENING_HOURS_TEXTS>>;

/** A week as it is stored and compared: in its days' order, nothing but the hours. */
const weekOf = (hours: readonly DayHours[]): DayHours[] =>
  [...hours]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map(({ day, start, end }) => ({ day, start, end }));

/** What a day is first opened with. */
const USUAL = { start: "09:00", end: "18:00" };

type OpeningHoursOptions = {
  readonly channels?: Partial<
    Record<keyof typeof OPENING_HOURS_CHANNELS, string>
  >;
  readonly texts?: OwnTexts<typeof OPENING_HOURS_TEXTS>;
  /** The hours a day that has none stored starts with once it is ticked. Default 09:00 to 18:00. */
  readonly usual?: { readonly start: string; readonly end: string };
};

/**
 * Takvim › Kurallar › Çalışma saatleri (8.3): the week the calendar is drawn by and the days the
 * business is closed, to spread into a `RulesPanel` section.
 */
const useOpeningHours = ({
  channels,
  texts,
  usual = USUAL,
}: OpeningHoursOptions = {}): SettingsSectionState => {
  const client = useProgramClient();
  const names = { ...OPENING_HOURS_CHANNELS, ...channels };
  const words = withOwnTexts(OPENING_HOURS_TEXTS, texts);
  const load = useLoad(() => client.run<OpeningHours>(names.get), [names.get]);
  const [typed, setTyped] = useState<readonly DayHours[] | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [isAdding, setAdding] = useState(false);
  const stored = load.data?.hours ?? [];
  const hours = typed ?? stored;
  const days = words.weekdays.map((label, index) => ({
    day: String(index + 1),
    label,
  }));
  type Day = (typeof days)[number];
  const change = (
    day: string,
    next: Pick<DayHours, "end" | "start"> | null
  ): void =>
    setTyped([
      ...hours.filter((row) => row.day !== day),
      ...(next === null ? [] : [{ day, start: next.start, end: next.end }]),
    ]);
  const attempt = async (work: () => Promise<void>): Promise<void> => {
    try {
      await work();
    } catch (error) {
      toast.error(sayError(error));
    }
  };
  const part = (key: "end" | "start", heading: string) => ({
    key,
    label: heading,
    isAlwaysVisible: true,
    render: ({ day, label }: Day) => {
      const own = hours.find((row) => row.day === day);
      return own === undefined ? (
        words.closed
      ) : (
        <Input
          type="time"
          aria-label={`${label}, ${heading}`}
          value={own[key]}
          onChange={(event) =>
            change(day, { ...own, [key]: event.target.value })
          }
        />
      );
    },
  });
  return {
    // A day closed and opened again is the week as it was: nothing to save, nothing to ask.
    isDirty: JSON.stringify(weekOf(hours)) !== JSON.stringify(weekOf(stored)),
    isSaving,
    onSave: async () => {
      setSaving(true);
      await attempt(async () => {
        await client.run(names.save, {
          hours: weekOf(hours),
        });
        // Drawn before the notice: whoever goes on as soon as it shows is not asked about saved work.
        flushSync(() => {
          setTyped(null);
          setSaving(false);
          load.reload();
        });
        toast.success(words.saved);
      });
      setSaving(false);
    },
    content: (
      <PatternState
        isLoading={load.data === null}
        error={load.error}
        onRetry={load.reload}
      >
        <FormGrid>
          <FormGridItem span={12}>
            <DataTable<Day>
              label={words.label}
              rows={days}
              getRowKey={({ day }) => day}
              columns={[
                {
                  key: "day",
                  label: words.openDays,
                  isAlwaysVisible: true,
                  render: ({ day, label }) => (
                    <Checkbox
                      label={label}
                      checked={hours.some((row) => row.day === day)}
                      onChange={(event) =>
                        change(
                          day,
                          // Closed by mistake: it opens with its own hours again.
                          event.target.checked
                            ? (stored.find((row) => row.day === day) ?? usual)
                            : null
                        )
                      }
                    />
                  ),
                },
                part("start", words.opens),
                part("end", words.closes),
              ]}
            />
          </FormGridItem>
          <FormGridItem span={12}>
            <TableCard
              title={words.closedDays}
              toolbar={
                <WriteButton
                  type="button"
                  variant={UIVariant.SECONDARY}
                  size={UISize.SMALL}
                  onClick={() => setAdding(true)}
                >
                  {words.addClosedDay}
                </WriteButton>
              }
            >
              <DataTable<ClosedDay>
                label={words.closedDays}
                rows={[...(load.data?.closedDays ?? [])]}
                getRowKey={(row) => row.id}
                emptyMessage={words.noClosedDays}
                columns={[
                  {
                    key: "date",
                    label: words.day,
                    isAlwaysVisible: true,
                    render: (row) => formatDay(row.date),
                  },
                  {
                    key: "name",
                    label: words.reason,
                    render: (row) => row.name,
                  },
                  {
                    key: "hours",
                    label: words.openOn,
                    render: (row) =>
                      row.start === null || row.end === null
                        ? words.closedWhole
                        : `${row.start}–${row.end}`,
                  },
                  {
                    key: "actions",
                    srLabel: words.actions,
                    render: (row) => (
                      <WriteButton
                        type="button"
                        variant={UIVariant.GHOST}
                        size={UISize.XSMALL}
                        onClick={() =>
                          attempt(async () => {
                            await client.run(names.reopen, {
                              id: row.id,
                              version: row.version,
                            });
                            load.reload();
                          })
                        }
                      >
                        {words.remove}
                      </WriteButton>
                    ),
                  },
                ]}
              />
            </TableCard>
          </FormGridItem>
        </FormGrid>
        {isAdding && (
          <ClosedDayDialog
            words={words}
            onSave={(day) => client.run(names.close, day)}
            onClose={() => setAdding(false)}
            onSaved={() => {
              setAdding(false);
              load.reload();
            }}
          />
        )}
      </PatternState>
    ),
  };
};

/** Kapalı gün: the whole day, or the only hours it is open. */
const ClosedDayDialog = ({
  words,
  onSave,
  onClose,
  onSaved,
}: {
  readonly words: Words;
  readonly onSave: (day: Omit<ClosedDay, "id" | "version">) => Promise<unknown>;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactElement => {
  const [form, setForm] = useState({ date: "", name: "", start: "", end: "" });
  const save = useFormSave(["date", "name", "start", "end"]);
  const set = (field: keyof typeof form, value: string): void =>
    setForm((now) => ({ ...now, [field]: value }));
  const half = (field: "end" | "start", label: string, hint?: string) => (
    <FormGridItem span={6}>
      <Field label={label} hint={hint} error={save.fieldError(field)}>
        {(props) => (
          <Input
            {...props}
            type="time"
            value={form[field]}
            onChange={(event) => set(field, event.target.value)}
          />
        )}
      </Field>
    </FormGridItem>
  );
  return (
    <WriteFormDialog
      isOpen
      onClose={onClose}
      title={words.addClosedDay}
      submitLabel={words.submit}
      isSubmitting={save.isSaving}
      isDirty={Object.values(form).some((value) => value !== "")}
      error={save.error}
      onSubmit={async () => {
        const isSaved = await save.run(
          () =>
            onSave({
              date: form.date,
              name: form.name.trim(),
              start: form.start === "" ? null : form.start,
              end: form.end === "" ? null : form.end,
            }),
          [
            ...(form.date === ""
              ? [{ field: "date", message: words.dayRequired }]
              : []),
            ...(form.name.trim() === ""
              ? [{ field: "name", message: words.reasonRequired }]
              : []),
            // One of the two alone would close the day whole without a word.
            ...((form.start === "") === (form.end === "")
              ? []
              : [
                  {
                    field: form.start === "" ? "start" : "end",
                    message: words.halfDay,
                  },
                ]),
          ]
        );
        if (isSaved) onSaved();
      }}
      size="compact"
      testId="closed-day"
    >
      <FormGrid>
        <FormGridItem span={12}>
          <Field label={words.day} isRequired error={save.fieldError("date")}>
            {(props) => (
              <DateField
                {...props}
                min={todayIso()}
                value={form.date}
                onChange={(event) => set("date", event.target.value)}
              />
            )}
          </Field>
        </FormGridItem>
        <FormGridItem span={12}>
          <Field
            label={words.reason}
            isRequired
            hint={words.reasonHint}
            error={save.fieldError("name")}
          >
            {(props) => (
              <Input
                {...props}
                value={form.name}
                onChange={(event) => set("name", event.target.value)}
              />
            )}
          </Field>
        </FormGridItem>
        {half("start", words.opens, words.halfDayHint)}
        {half("end", words.closes)}
      </FormGrid>
    </WriteFormDialog>
  );
};

export type { ClosedDay, DayHours, OpeningHours, OpeningHoursOptions };
export { OPENING_HOURS_CHANNELS, OPENING_HOURS_TEXTS, useOpeningHours };
