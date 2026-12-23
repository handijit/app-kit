import { AppKitProvider, hasUnsavedWork, SettingsPage } from "../../lib/react";
import { ToastHub } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, expect, test, vi } from "vitest";

import {
  useCompanySettings,
  useOpeningHours,
  useSettingsForm,
} from "../../lib/program-react";
import type { SettingsSectionState } from "../../lib/program-react";
import { useNavigation } from "../../lib/react";
import { RecordForm, recordTerms } from "../../lib/records";
import { createProducts, PRODUCT, term } from "../records/support/products";
import { programWith, renderProgram, type } from "./engine-support";

/*
 * Guard (8.14): the notice "Kaydedildi." was drawn before the screen knew it was saved, so a user who
 * pressed the menu at that moment was asked about unsaved changes of saved work.
 */

const act_ = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
afterEach(() => {
  act_.IS_REACT_ACT_ENVIRONMENT = true;
});

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

/** Presses `save` and does `then` the moment the notice is in the page, before anything else runs. */
const atTheNotice = async (
  text: string | RegExp,
  save: string,
  then: () => void
): Promise<void> => {
  // As in the program: React draws when it does, not when a test's act ends.
  act_.IS_REACT_ACT_ENVIRONMENT = false;
  await new Promise<void>((resolve) => {
    const observer = new MutationObserver(() => {
      if (screen.queryByText(text) === null) return;
      observer.disconnect();
      then();
      resolve();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    fireEvent.click(screen.getByRole("button", { name: save }));
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
};

const Screen = ({ use }: { use: () => SettingsSectionState }): ReactElement => {
  const { navigate, route } = useNavigation<{ view: string }>();
  const section = use();
  return (
    <>
      <button onClick={() => navigate({ view: "orders" })}>Siparişler</button>
      {route.view === "home" ? (
        <SettingsPage
          title="Ayarlar"
          current="company"
          onSelect={() => undefined}
          sections={[{ id: "company", label: "Bölüm", ...section }]}
        />
      ) : (
        <p>sipariş ekranı</p>
      )}
    </>
  );
};

const useOneSetting = (): SettingsSectionState => {
  const { form, setForm, ...section } = useSettingsForm<string>({
    keys: ["a"],
    read: (values) => String(values["a"]),
    write: (value) => ({ a: value }),
  });
  return {
    isDirty: section.isDirty,
    isSaving: section.isSaving,
    onSave: section.save,
    content: (
      <input
        aria-label="Değer"
        value={form ?? ""}
        onChange={(event) => setForm(event.target.value)}
      />
    ),
  };
};

const HOURS = {
  hours: [{ day: "1", start: "09:00", end: "18:00" }],
  closedDays: [],
};

test.each([
  ["a setting", useOneSetting, "Değer", "yeni", /^Kaydedildi/],
  [
    "the opening hours",
    () => useOpeningHours(),
    /Pazartesi, Aç/,
    "10:00",
    /kaydedildi/i,
  ],
  [
    "the company",
    () => useCompanySettings(),
    /Firma adı/,
    "Yeni Ltd.",
    /kaydedildi/i,
  ],
] as const)(
  "should let the user go on as soon as the notice says %s is saved",
  async (_name, use, field, value, notice) => {
    renderProgram(
      programWith({
        "core.settings.get": { a: { value: "eski", version: 1 } },
        "core.settings.save": 2,
        "calendar.hours.get": HOURS,
        "calendar.hours.save": HOURS,
        "core.company.get": { id: "c", name: "Eski", version: 1 },
        "core.company.save": { id: "c", name: value, version: 2 },
        "core.company.logo": null,
      }),
      <Screen use={use} />
    );
    await settle();
    type(field, value);
    expect(hasUnsavedWork()).toBe(true);
    await atTheNotice(notice, "Kaydet", () =>
      fireEvent.click(screen.getByRole("button", { name: "Siparişler" }))
    );
    expect(screen.queryByText("Kaydedilmemiş değişiklikler var")).toBeNull();
    expect(screen.getByText("sipariş ekranı")).toBeTruthy();
  }
);

test("should hold nothing unsaved when a record's notice shows", async () => {
  render(
    <AppKitProvider>
      <RecordForm
        definition={PRODUCT}
        terms={recordTerms(PRODUCT, term)}
        client={createProducts().client}
        row={null}
        onSaved={vi.fn()}
      />
      <ToastHub />
    </AppKitProvider>
  );
  type(/^Ürün adı|^Ad/, "Vida");
  let isUnsaved = true;
  await atTheNotice(/Vida/, "Kaydet", () => {
    isUnsaved = hasUnsavedWork();
  });
  expect(isUnsaved).toBe(false);
});
