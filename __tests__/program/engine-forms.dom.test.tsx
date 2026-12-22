import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { toast } from "@handijitcom/ui";
import {
  ReasonDialog,
  useFormSave,
  useNumberSettings,
  useOpeningHours,
} from "../../lib/program-react";
import type {
  FieldProblem,
  SettingsSectionState,
} from "../../lib/program-react";
import { violationsInBothThemes } from "../support/dom";
import {
  press,
  programWith,
  refusal,
  renderEngine,
  type,
} from "./engine-support";

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const Section = ({
  use,
}: {
  readonly use: () => SettingsSectionState;
}): ReactElement => {
  const section = use();
  return (
    <>
      {section.content}
      <output data-testid="state">
        {section.isSaving ? "saving" : section.isDirty ? "dirty" : "clean"}
      </output>
      <button type="button" onClick={() => void section.onSave()}>
        Bölümü kaydet
      </button>
    </>
  );
};
const state = (): string | null => screen.getByTestId("state").textContent;

describe("useFormSave", () => {
  const Form = ({
    work,
    problems = [],
  }: {
    readonly work: () => Promise<unknown>;
    readonly problems?: readonly FieldProblem[];
  }): ReactElement => {
    const save = useFormSave(["name"]);
    const [answer, setAnswer] = useState("");
    return (
      <>
        <p>{`alan:${save.fieldError("name") ?? ""}`}</p>
        <p>{`üst:${save.error ?? ""}`}</p>
        <p>{`kod:${save.code ?? ""}`}</p>
        <p>{answer}</p>
        <button
          type="button"
          onClick={() =>
            void save
              .run(work, problems)
              .then((isSaved) => setAnswer(isSaved ? "yazıldı" : "yazılmadı"))
          }
        >
          Dene
        </button>
      </>
    );
  };

  test("should say a refusal on the drawn field, and over the buttons otherwise", async () => {
    const program = programWith({
      name: refusal("Bu ad var.", [{ field: "name", message: "Bu ad var." }]),
      other: refusal(
        "Dolu.",
        [{ field: "hour", message: "Dolu." }],
        "CONFLICT"
      ),
    });
    const { unmount } = renderEngine(
      program,
      <Form work={() => program.client.run("name")} />
    );
    await press("Dene");
    expect(screen.getByText("alan:Bu ad var.")).toBeTruthy();
    expect(screen.getByText("üst:")).toBeTruthy();
    expect(screen.getByText("yazılmadı")).toBeTruthy();
    unmount();
    renderEngine(program, <Form work={() => program.client.run("other")} />);
    await press("Dene");
    expect(screen.getByText("üst:Dolu.")).toBeTruthy();
    expect(screen.getByText("kod:CONFLICT")).toBeTruthy();
  });

  test("8.8: should say a refusal in a notice once the form is gone", async () => {
    const said = vi.spyOn(toast, "error").mockReturnValue(1);
    let refuse: (cause: Error) => void = () => undefined;
    const { unmount } = renderEngine(
      programWith({}),
      <Form
        work={() =>
          new Promise((_, reject) => {
            refuse = reject;
          })
        }
      />
    );
    await press("Dene");
    unmount();
    refuse(new Error("Olmadı."));
    await settle();
    expect(said).toHaveBeenCalledTimes(1);
    said.mockRestore();
  });

  test("should show what is missing without asking, and save once it is filled", async () => {
    const work = vi.fn(() => Promise.resolve());
    const { unmount } = renderEngine(
      programWith({}),
      <Form work={work} problems={[{ field: "name", message: "Adı yazın." }]} />
    );
    await press("Dene");
    expect(screen.getByText("alan:Adı yazın.")).toBeTruthy();
    expect(work).not.toHaveBeenCalled();
    unmount();
    renderEngine(programWith({}), <Form work={work} />);
    await press("Dene");
    expect(screen.getByText("yazıldı")).toBeTruthy();
    expect(work).toHaveBeenCalledTimes(1);
  });
});

describe("ReasonDialog", () => {
  test("should ask why, keep a refusal on the dialog and give the reason trimmed", async () => {
    const program = programWith({
      cancel: ({ reason }: { reason: string }) =>
        reason === "olmaz"
          ? refusal("Bu nedenle olmaz.", [
              { field: "reason", message: "Bu nedenle olmaz." },
            ])
          : null,
    });
    const onClose = vi.fn();
    const { container } = renderEngine(
      program,
      <ReasonDialog
        title="Randevuyu iptal et"
        description="Saat boşalır."
        submitLabel="İptal et"
        onClose={onClose}
        onSubmit={async (reason) => {
          await program.client.run("cancel", { reason });
          onClose();
        }}
      />
    );
    expect(await violationsInBothThemes(container.ownerDocument.body)).toEqual(
      []
    );
    await press("İptal et");
    expect(screen.getByText("Nedenini yazın.")).toBeTruthy();
    expect(program.inputs("cancel")).toEqual([]);
    type(/Neden/, "olmaz");
    await press("İptal et");
    expect(screen.getByText("Bu nedenle olmaz.")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    type(/Neden/, "  Hasta aradı ");
    await press("İptal et");
    expect(program.inputs("cancel").at(-1)).toEqual({ reason: "Hasta aradı" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ReasonDialog without a description", () => {
  test("should be given up without asking anything", async () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn();
    renderEngine(
      programWith({}),
      <ReasonDialog
        title="Tahsilatı geri al"
        submitLabel="Geri al"
        texts={{ label: "Geri alma nedeni" }}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByLabelText(/Geri alma nedeni/)).toBeTruthy();
    await press("Vazgeç");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("useNumberSettings", () => {
  const NUMBERS = [
    {
      key: "calendar.cancelHours",
      label: "Kaç saat önce",
      hint: "Bundan geç iptal geç sayılır.",
      min: 0,
      max: 720,
      refusal: "0 ile 720 arasında yazın.",
    },
    {
      key: "calendar.fee",
      label: "Ücret",
      kind: "money",
      min: 0,
      max: 1_000_000,
      refusal: "En çok 10.000 TL.",
    },
    {
      key: "calendar.rate",
      label: "Oran",
      kind: "percent",
      min: 0,
      max: 10_000,
      refusal: "En çok %100.",
    },
  ] as const;

  test("should save the changed numbers and refuse one outside its limits", async () => {
    const program = programWith({
      "core.settings.get": {
        "calendar.cancelHours": { value: 24, version: 1 },
        "calendar.fee": { value: 15_000, version: 1 },
      },
      "core.settings.save": 2,
    });
    const Page = (): ReactElement => (
      <Section use={() => useNumberSettings(NUMBERS)} />
    );
    renderEngine(program, <Page />);
    expect(
      (screen.getByLabelText("Kaç saat önce") as HTMLInputElement).disabled
    ).toBe(true);
    await settle();
    expect((screen.getByLabelText("Ücret") as HTMLInputElement).value).toBe(
      "150,00"
    );
    const hours = screen.getByLabelText("Kaç saat önce");
    fireEvent.change(hours, { target: { value: "999" } });
    fireEvent.blur(hours);
    expect(state()).toBe("dirty");
    await press("Bölümü kaydet");
    expect(screen.getByText("0 ile 720 arasında yazın.")).toBeTruthy();
    // A number that has no value yet is asked for.
    expect(screen.getByText("En çok %100.")).toBeTruthy();
    fireEvent.change(hours, { target: { value: "48" } });
    fireEvent.blur(hours);
    const rate = screen.getByLabelText("Oran");
    fireEvent.change(rate, { target: { value: "5" } });
    fireEvent.blur(rate);
    await press("Bölümü kaydet");
    expect(program.inputs("core.settings.save")).toEqual([
      { key: "calendar.cancelHours", value: 48, version: 1 },
      { key: "calendar.rate", value: 500 },
    ]);
    expect(state()).toBe("clean");
  });
});

describe("useOpeningHours", () => {
  const HOURS = {
    hours: [
      { day: "1", start: "09:00", end: "18:00" },
      { day: "2", start: "09:00", end: "18:00" },
    ],
    closedDays: [
      {
        id: "c1",
        version: 3,
        date: "2027-01-01",
        name: "Yılbaşı",
        start: null,
        end: null,
      },
      {
        id: "c2",
        version: 1,
        date: "2027-03-29",
        name: "Arife",
        start: "09:00",
        end: "13:00",
      },
    ],
  };
  const Page = (): ReactElement => <Section use={() => useOpeningHours()} />;

  test("should open a day, close another and save the week in its order", async () => {
    const program = programWith({
      "calendar.hours.get": HOURS,
      "calendar.hours.save": {},
    });
    const { container } = renderEngine(program, <Page />);
    await settle();
    expect(await violationsInBothThemes(container)).toEqual([]);
    expect(screen.getByText("Bütün gün kapalı")).toBeTruthy();
    expect(screen.getByText("09:00–13:00")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Cumartesi"));
    fireEvent.click(screen.getByLabelText("Salı"));
    fireEvent.change(screen.getByLabelText("Pazartesi, Açılış"), {
      target: { value: "08:30" },
    });
    expect(state()).toBe("dirty");
    await press("Bölümü kaydet");
    expect(program.inputs("calendar.hours.save")).toEqual([
      {
        hours: [
          { day: "1", start: "08:30", end: "18:00" },
          { day: "6", start: "09:00", end: "18:00" },
        ],
      },
    ]);
    expect(screen.getByText("Çalışma saatleri kaydedildi.")).toBeTruthy();
    expect(state()).toBe("clean");
  });

  test("should say a refused week and keep what was typed", async () => {
    const program = programWith({
      "calendar.hours.get": HOURS,
      "calendar.hours.save": refusal("Bitiş başlangıçtan sonra olmalı."),
    });
    renderEngine(program, <Page />);
    await settle();
    fireEvent.click(screen.getByLabelText("Salı"));
    await press("Bölümü kaydet");
    expect(screen.getByText("Bitiş başlangıçtan sonra olmalı.")).toBeTruthy();
    expect(state()).toBe("dirty");
  });

  test("should write a closed day, whole or half, and take one off", async () => {
    const program = programWith({
      "calendar.hours.get": HOURS,
      "calendar.closedDays.save": {},
      "calendar.closedDays.remove": {},
    });
    renderEngine(program, <Page />);
    await settle();
    await press("Kapalı gün ekle");
    const dialog = within(screen.getByRole("dialog"));
    await press("Kaydet");
    expect(dialog.getByText("Günü seçin.")).toBeTruthy();
    expect(dialog.getByText("Nedenini yazın.")).toBeTruthy();
    const day = dialog.getByLabelText(/^Gün/);
    fireEvent.change(day, { target: { value: "2099-12-30" } });
    fireEvent.blur(day);
    fireEvent.change(dialog.getByLabelText(/^Neden/), {
      target: { value: " Tadilat " },
    });
    fireEvent.change(dialog.getByLabelText("Açılış"), {
      target: { value: "09:00" },
    });
    await press("Kaydet");
    expect(
      dialog.getByText("Yarım günün açılış ve kapanışını birlikte yazın.")
    ).toBeTruthy();
    fireEvent.change(dialog.getByLabelText("Açılış"), {
      target: { value: "" },
    });
    fireEvent.change(dialog.getByLabelText("Kapanış"), {
      target: { value: "13:00" },
    });
    await press("Kaydet");
    expect(
      dialog.getByText("Yarım günün açılış ve kapanışını birlikte yazın.")
    ).toBeTruthy();
    fireEvent.change(dialog.getByLabelText("Açılış"), {
      target: { value: "09:00" },
    });
    await press("Kaydet");
    expect(program.inputs("calendar.closedDays.save")).toEqual([
      { date: "2099-12-30", name: "Tadilat", start: "09:00", end: "13:00" },
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Kaldır" })[0] as HTMLElement
    );
    await settle();
    expect(program.inputs("calendar.closedDays.remove")).toEqual([
      { id: "c1", version: 3 },
    ]);
    // Given up, nothing is written.
    await press("Kapalı gün ekle");
    await press("Vazgeç");
    expect(program.inputs("calendar.closedDays.save")).toHaveLength(1);
  });

  test("should write a day closed whole", async () => {
    const program = programWith({
      "calendar.hours.get": HOURS,
      "calendar.closedDays.save": {},
    });
    renderEngine(program, <Page />);
    await settle();
    await press("Kapalı gün ekle");
    const dialog = within(screen.getByRole("dialog"));
    const day = dialog.getByLabelText(/^Gün/);
    fireEvent.change(day, { target: { value: "2099-12-31" } });
    fireEvent.blur(day);
    fireEvent.change(dialog.getByLabelText(/^Neden/), {
      target: { value: "Yılbaşı" },
    });
    await press("Kaydet");
    expect(program.inputs("calendar.closedDays.save")).toEqual([
      { date: "2099-12-31", name: "Yılbaşı", start: null, end: null },
    ]);
  });
});
