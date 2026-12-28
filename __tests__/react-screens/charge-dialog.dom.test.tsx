import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  ChargeDialog,
  useAcceptQuestion,
} from "../../lib/react";
import type { ChargeDialogProps } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const TODAY = "2026-12-28";

const open = async (props: Partial<ChargeDialogProps> = {}) => {
  const onSave = vi.fn();
  renderUi(
    <main>
      <ChargeDialog
        party="Ahmet Kara"
        today={TODAY}
        onSave={onSave}
        onClose={vi.fn()}
        {...props}
      />
    </main>
  );
  // Its button, not its words: a dialog is drawn a step before it is open.
  await screen.findByRole("button", { name: "Kaydet" });
  const dialog = within(screen.getByRole("dialog"));
  return {
    onSave,
    dialog,
    write: (label: string | RegExp, value: string) =>
      fireEvent.change(dialog.getByLabelText(label), { target: { value } }),
    save: () =>
      act(async () => {
        fireEvent.click(dialog.getByRole("button", { name: "Kaydet" }));
      }),
  };
};

describe("ChargeDialog", () => {
  test("a new debt is of today; a past day and a word on it may be written", async () => {
    const { dialog, onSave, save, write } = await open();
    expect(
      screen.getByRole("dialog", { name: "Borç yaz · Ahmet Kara" })
    ).toBeTruthy();
    const day = dialog.getByLabelText<HTMLInputElement>(/Tarih/);
    expect(day.value).toBe(TODAY);
    write(/Tutar/, "1,500");
    await save();
    expect(onSave).toHaveBeenLastCalledWith({
      amount: 150000,
      date: TODAY,
      description: "",
    });
    write(/Tarih/, "2026-11-02");
    write("Açıklama", "  Eski defterden ");
    await save();
    expect(onSave).toHaveBeenLastCalledWith({
      amount: 150000,
      date: "2026-11-02",
      description: "Eski defterden",
    });
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("an amount is asked for, and a day that is there and not ahead", async () => {
    const { dialog, onSave, save, write } = await open();
    write(/Tarih/, "2026-12-29");
    expect(dialog.queryByText("Borcun tutarını yazın.")).toBeNull();
    await save();
    expect(dialog.getByText("Borcun tutarını yazın.")).toBeTruthy();
    expect(dialog.getByText("Bugünden ileri bir gün olamaz.")).toBeTruthy();
    write(/Tarih/, "");
    write(/Tutar/, "0");
    await save();
    expect(dialog.getByText("Borcun tutarını yazın.")).toBeTruthy();
    expect(dialog.getByText("Borcun gününü seçin.")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  test("one being corrected opens as it was; a refusal stays in the dialog", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("Tahsilatı var."));
    const { dialog, save } = await open({
      value: { amount: 25000, date: "2026-12-01", description: "Lastik" },
      onSave,
    });
    expect(
      screen.getByRole("dialog", { name: "Borcu düzelt · Ahmet Kara" })
    ).toBeTruthy();
    expect(dialog.getByLabelText<HTMLInputElement>("Açıklama").value).toBe(
      "Lastik"
    );
    await save();
    expect(onSave).toHaveBeenCalledWith({
      amount: 25000,
      date: "2026-12-01",
      description: "Lastik",
    });
    expect(dialog.getByRole("alert").textContent).toContain(
      "Borç kaydedilemedi"
    );
  });

  test("one gone back to correct says nothing more than its question did", async () => {
    const refusal = Object.assign(new Error("Aynı borç bugün yazıldı."), {
      details: { accept: "same_debt" },
    });
    const Asking = () => {
      const write = useAcceptQuestion();
      return (
        <ChargeDialog
          party="Ahmet Kara"
          today={TODAY}
          value={{ amount: 25000, date: TODAY, description: "" }}
          onSave={async () => {
            if ((await write(() => Promise.reject(refusal))) === null)
              throw refusal;
          }}
          onClose={vi.fn()}
        />
      );
    };
    renderUi(
      <AppKitProvider>
        <Asking />
      </AppKitProvider>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Kaydet" }));
    fireEvent.click(await screen.findByRole("button", { name: "Düzelt" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Düzelt" })).toBeNull()
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.getByRole("dialog", { name: "Borcu düzelt · Ahmet Kara" })
    ).toBeTruthy();
  });
});
