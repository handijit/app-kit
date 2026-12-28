import { act, fireEvent, screen, within } from "@testing-library/react";
import { Activity, useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  BackupSettings,
  EXPORT_TEXTS,
  ExportSettings,
  ImportPage,
  ImportSettings,
  MessageButton,
  MessageDialog,
  PhoneWithMessage,
  RecordListSettings,
  SAMPLE_TEXTS,
  SampleSettings,
  useCompanySettings,
  useCompanyVatRate,
  useVatRateHint,
  DOCUMENT_CHOICE_CHANNELS,
  DOCUMENT_CHOICE_TEXTS,
  useDocumentChoiceSettings,
  useMessageTextSettings,
  useSettingsForm,
  useLoad,
} from "../../lib/program-react";
import type {
  MessageDialogProps,
  SettingsSectionState,
} from "../../lib/program-react";
import {
  AppShell,
  ListPage,
  NavigationProvider,
  pressNewRecord,
  ReadOnlyProvider,
  RulesPanel,
  useInPanel,
} from "../../lib/react";
import { RECORD_TEXTS } from "../../lib/records";
import { product } from "../records/support/products";
import { violationsInBothThemes } from "../support/dom";
import {
  press,
  programWith,
  refusal,
  renderEngine,
  renderProgram,
  type,
} from "./engine-support";

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const valueOf = (label: string | RegExp): string =>
  (screen.getByLabelText(label) as HTMLInputElement).value;

/** A section as `SettingsPage` draws it: its content and its save. */
const Section = ({
  use,
}: {
  use: () => SettingsSectionState;
}): ReactElement => {
  const section = use();
  return (
    <>
      {section.content}
      <output data-testid="state">
        {section.isSaving ? "saving" : section.isDirty ? "dirty" : "clean"}
      </output>
      <button onClick={() => void section.onSave()}>Kaydet</button>
    </>
  );
};
const state = (): string | null => screen.getByTestId("state").textContent;

const BACKUPS = {
  autoEnabled: true,
  keepAuto: 14,
  extraFolder: null,
  lastAutoAt: null,
  extraFolderError: null,
};

const CONFLICT = refusal(
  "Bu kayıt başka bir yerde değişti.",
  [],
  "VERSION_CONFLICT"
);

describe("useCompanySettings", () => {
  const COMPANY = {
    name: "Yılmaz Ltd.",
    legal_name: null,
    tax_office: "Kadıköy",
    tax_number: "1234567890",
    phone: "+902161234567",
    email: null,
    address: null,
    district: null,
    city: "İstanbul",
    postal_code: null,
    first_name: null,
    last_name: null,
    version: 4,
  };
  const setup = async (answers: Record<string, unknown>) => {
    const program = programWith({
      "core.company.get": COMPANY,
      "core.company.logo": null,
      ...answers,
    });
    renderProgram(
      program,
      <Section use={() => useCompanySettings({ texts: { city: "Şehir" } })} />
    );
    await settle();
    return program;
  };

  // Guard: the sections of an open Ayarlar kept the replaced file's values after a restore.
  test("should show the restored file's details, and drop what was typed over the old ones", async () => {
    let isRestored = false;
    const of = (name: string) => ({ ...COMPANY, name });
    const program = programWith({
      "core.company.get": () => of(isRestored ? "Eski Ltd." : "Yeni Ltd."),
      "core.company.logo": () =>
        isRestored ? "data:image/png;base64,AAAA" : null,
      "backup:settings": BACKUPS,
      "backup:list": [
        { fileName: "a.zip", kind: "manual", size: 10, createdAt: 0 },
      ],
      "backup:restore": () => {
        isRestored = true;
        return { restored: true };
      },
    });
    renderProgram(
      program,
      <>
        <Section use={() => useCompanySettings()} />
        <BackupSettings bridge={program.bridge} />
      </>
    );
    await settle();
    expect(valueOf(/Firma adı/)).toBe("Yeni Ltd.");
    expect(screen.queryByRole("img")).toBeNull();
    type(/Firma adı/, "Yazılan");
    await press("Geri yükle");
    await press("Geri yükle");
    await settle();
    expect(valueOf(/Firma adı/)).toBe("Eski Ltd.");
    expect(state()).toBe("clean");
    expect(screen.getByRole("img")).toBeTruthy();
  });

  test("should save the details over the version read, empty ones cleared", async () => {
    const program = await setup({
      "core.company.save": (input: unknown) => ({
        ...COMPANY,
        ...(input as object),
        version: 5,
      }),
    });
    expect(state()).toBe("clean");
    expect(valueOf("Şehir")).toBe("İstanbul");
    expect(await violationsInBothThemes()).toEqual([]);
    type(/Firma adı/, " Yılmaz Oto ");
    type("Vergi dairesi", "");
    expect(state()).toBe("dirty");
    await press("Kaydet");
    expect(program.inputs("core.company.save")).toEqual([
      expect.objectContaining({
        version: 4,
        name: "Yılmaz Oto",
        tax_office: null,
      }),
    ]);
    expect(screen.getByText("Firma bilgileri kaydedildi.")).toBeTruthy();
    expect(valueOf(/Firma adı/)).toBe("Yılmaz Oto");
    expect(state()).toBe("clean");
    await press("Kaydet");
    expect(program.inputs("core.company.save")[1]).toEqual(
      expect.objectContaining({ version: 5 })
    );
  });

  describe("KDV oranı", () => {
    const KEY = "company.vat_rate";
    const LABEL = /^KDV oranı/;
    const withRate = (value: unknown, version: number | null = null) => ({
      "core.settings.get": { [KEY]: { value, version } },
      "core.company.save": { ...COMPANY, version: 5 },
    });
    const saves = (program: { inputs: (channel: string) => unknown[] }) => [
      program.inputs("core.settings.save"),
      program.inputs("core.company.save").length,
    ];

    test("should show the program's rate and save another alone, over the version read", async () => {
      let version = 0;
      const program = await setup({
        ...withRate(2000),
        "core.settings.save": () => (version += 1),
      });
      expect(valueOf(LABEL)).toBe("20");
      expect(state()).toBe("clean");
      expect(await violationsInBothThemes()).toEqual([]);
      type(LABEL, "10");
      expect(state()).toBe("dirty");
      await press("Kaydet");
      expect(state()).toBe("clean");
      type(LABEL, "0");
      await press("Kaydet");
      expect(saves(program)).toEqual([
        [
          { key: KEY, value: 1000 },
          { key: KEY, value: 0, version: 1 },
        ],
        0,
      ]);
      expect(screen.getAllByText("Firma bilgileri kaydedildi.")).toBeTruthy();
    });

    test("should save it with the details when both changed", async () => {
      const program = await setup({
        ...withRate(0, 3),
        "core.settings.save": 4,
      });
      expect(valueOf(LABEL)).toBe("0");
      type(LABEL, "1");
      type(/Firma adı/, "Yeni");
      await press("Kaydet");
      expect(saves(program)).toEqual([
        [{ key: KEY, value: 100, version: 3 }],
        1,
      ]);
    });

    test("should not take an empty rate for %0", async () => {
      const program = await setup(withRate(2000));
      type(LABEL, "");
      await press("Kaydet");
      expect(
        screen.getByText("KDV oranını yazın. KDV yoksa 0 yazın.")
      ).toBeTruthy();
      expect(saves(program)).toEqual([[], 0]);
    });

    test("should keep what was typed over another window's change, then save over it", async () => {
      let version = 1;
      const program = await setup({
        "core.settings.get": () => ({ [KEY]: { value: 2000, version } }),
        "core.settings.save": (input: unknown) =>
          (input as { version: number }).version === version
            ? version + 1
            : CONFLICT,
      });
      version = 2;
      type(LABEL, "8");
      await press("Kaydet");
      await settle();
      expect(valueOf(LABEL)).toBe("8");
      expect(state()).toBe("dirty");
      await press("Kaydet");
      expect(program.inputs("core.settings.save").at(-1)).toEqual({
        key: KEY,
        value: 800,
        version: 2,
      });
      expect(state()).toBe("clean");
    });

    test("should keep what was typed while the rate was saving", async () => {
      let finish: (version: number) => void = () => undefined;
      await setup({
        ...withRate(2000),
        "core.settings.save": () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      });
      type(LABEL, "10");
      await press("Kaydet");
      type(LABEL, "1");
      await act(async () => finish(1));
      await settle();
      expect(valueOf(LABEL)).toBe("1");
      expect(state()).toBe("dirty");
    });

    test.each([
      ["a refusal of another kind", refusal("Oran yazılamadı.")],
      [
        "a version refused by its field",
        refusal("Kayıt değişmiş.", [
          { field: "version", message: "Kayıt değişmiş." },
        ]),
      ],
    ])("should keep the rate typed after %s", async (_, answer) => {
      let reads = 0;
      const program = await setup({
        "core.settings.get": (input: unknown) => {
          // The bank accounts are asked for by themselves.
          if (!(input as { keys: string[] }).keys.includes(KEY)) return {};
          reads += 1;
          return reads === 1
            ? { [KEY]: { value: 2000, version: 1 } }
            : refusal("Okunamadı.");
        },
        "core.settings.save": answer,
      });
      type(LABEL, "8");
      await press("Kaydet");
      await settle();
      expect(valueOf(LABEL)).toBe("8");
      expect(state()).toBe("dirty");
      expect(program.inputs("core.settings.save")).toHaveLength(1);
      expect(program.inputs("core.company.save")).toEqual([]);
    });

    test.each([
      ["gives no rate", { [KEY]: { value: null, version: null } }],
      [
        "has no settings",
        {
          ...refusal("Bu işlem bu programda yok.", [], "FORBIDDEN"),
          details: { reason: "channelUnknown" },
        },
      ],
    ])("should not be there when the engine %s", async (_, answer) => {
      await setup({ "core.settings.get": answer });
      expect(valueOf(/Firma adı/)).toBe("Yılmaz Ltd.");
      expect(screen.queryByLabelText(LABEL)).toBeNull();
    });

    test("should say so when it cannot be read", async () => {
      await setup({ "core.settings.get": refusal("Okunamadı.") });
      expect(screen.getByText("Okunamadı.")).toBeTruthy();
    });

    test("should be there for a page to show", async () => {
      const Shown = (): ReactElement => <p>{String(useCompanyVatRate())}</p>;
      renderProgram(programWith(withRate(1000)), <Shown />);
      expect(await screen.findByText("1000")).toBeTruthy();
    });

    test("should be said under a card's own rate, or its group's instead", async () => {
      const Hints = (): ReactElement => (
        <>
          <p>{useVatRateHint({ rate: 1000, source: "company" })}</p>
          <p>{useVatRateHint({ rate: 100, source: "group" })}</p>
        </>
      );
      renderProgram(programWith(withRate(1000)), <Hints />);
      await screen.findByText("Boş bırakılırsa %10, Firma ayarından.");
      screen.getByText("Boş bırakılırsa %1, grubundan.");
    });
  });

  describe("Banka hesapları", () => {
    const KEY = "company.bank_accounts";
    const FIRST = "TR330006100519786457841326";
    const SECOND = "TR180006200119000006672315";
    const ZIRAAT = { bank: "Ziraat", iban: FIRST, holder: "", isShown: true };
    const GARANTI = {
      bank: "Garanti",
      iban: SECOND,
      holder: "Ayşe Yılmaz",
      isShown: true,
    };
    const withAccounts = (
      value: unknown,
      more: Record<string, unknown> = {},
      suggested?: unknown
    ) => ({
      "core.settings.get": {
        [KEY]: {
          value,
          version: 2,
          ...(suggested === undefined ? {} : { suggested }),
        },
      },
      "core.settings.save": 3,
      "core.company.save": { ...COMPANY, version: 5 },
      ...more,
    });
    const rows = () => screen.queryAllByRole("group", { name: /banka hesabı/ });
    const inRow = (place: number) => within(rows()[place - 1] as HTMLElement);
    const write = (place: number, label: RegExp, value: string): void => {
      fireEvent.change(inRow(place).getByLabelText(label), {
        target: { value },
      });
    };
    const click = (place: number, name: string): void => {
      fireEvent.click(inRow(place).getByRole("button", { name }));
    };
    const read = (label: RegExp) =>
      rows().map(
        (row) => (within(row).getByLabelText(label) as HTMLInputElement).value
      );

    test("should not be there in a program without them", async () => {
      await setup({});
      expect(screen.queryByText("Banka hesapları")).toBeNull();
    });

    test("should say so when they cannot be read", async () => {
      await setup({
        "core.settings.get": (input: unknown) =>
          (input as { keys: string[] }).keys.includes(KEY)
            ? refusal("Dosya okunamadı.")
            : {},
      });
      expect(screen.getByText("Dosya okunamadı.")).toBeTruthy();
      await press("Yeniden dene");
      expect(screen.getByText("Dosya okunamadı.")).toBeTruthy();
    });

    test("should write a pasted account down in fours and save it plain, alone", async () => {
      const program = await setup(withAccounts([]));
      expect(rows()).toEqual([]);
      await press("Banka hesabı ekle");
      // A row opened and left asks for nothing.
      expect(state()).toBe("clean");
      write(1, /Banka adı/, " Ziraat ");
      write(1, /IBAN/, "tr33-0006 1005 1978 6457 8413 26");
      expect(read(/IBAN/)).toEqual(["TR33 0006 1005 1978 6457 8413 26"]);
      await press("Banka hesabı ekle");
      expect(state()).toBe("dirty");
      expect(await violationsInBothThemes()).toEqual([]);
      await press("Kaydet");
      expect(program.inputs("core.settings.save")).toEqual([
        { key: KEY, value: [ZIRAAT], version: 2 },
      ]);
      expect(program.inputs("core.company.save")).toEqual([]);
      expect(state()).toBe("clean");
      fireEvent.click(inRow(1).getByLabelText("Belgelerde göster"));
      await press("Kaydet");
      expect(program.inputs("core.settings.save")[1]).toEqual({
        key: KEY,
        value: [{ ...ZIRAAT, isShown: false }],
        version: 3,
      });
    });

    test("should leave an IBAN corrected in its middle as it is typed", async () => {
      await setup(withAccounts([ZIRAAT]));
      const box = inRow(1).getByLabelText(/IBAN/) as HTMLInputElement;
      const descriptor = { configurable: true, value: 4 };
      Object.defineProperty(box, "selectionStart", descriptor);
      fireEvent.change(box, { target: { value: FIRST } });
      expect(read(/IBAN/)).toEqual([FIRST]);
    });

    test("should put them in order and delete one, the problems gone with it", async () => {
      const program = await setup(withAccounts([ZIRAAT, GARANTI]));
      expect(inRow(1).queryByRole("button", { name: "Yukarı al" })).toBeNull();
      write(1, /Banka adı/, "");
      write(2, /IBAN/, "TR33 0006");
      type(/Firma adı/, "");
      await press("Kaydet");
      expect(screen.getByText("Banka adını yazın.")).toBeTruthy();
      expect(screen.getByText(/IBAN yanlış/)).toBeTruthy();
      expect(program.inputs("core.settings.save")).toEqual([]);
      click(2, "Yukarı al");
      expect(read(/Banka adı/)).toEqual(["Garanti", ""]);
      expect(screen.queryByText("Banka adını yazın.")).toBeNull();
      // The company's own problem stays.
      expect(screen.getByText("Firma adını yazın.")).toBeTruthy();
      click(1, "Sil");
      expect(read(/IBAN/)).toEqual(["TR33 0006 1005 1978 6457 8413 26"]);
    });

    test("should want an IBAN, and each once", async () => {
      await setup(withAccounts([ZIRAAT, GARANTI]));
      write(2, /IBAN/, FIRST);
      await press("Kaydet");
      expect(screen.getByText("Bu IBAN yukarıda yazılı.")).toBeTruthy();
      write(2, /IBAN/, "");
      await press("Kaydet");
      expect(screen.getByText("IBAN yazın.")).toBeTruthy();
    });

    test("should offer the till's accounts, and never write one by itself", async () => {
      const program = await setup(
        withAccounts([ZIRAAT], {}, [
          { bank: "Garanti", iban: SECOND, holder: "Ayşe Yılmaz" },
          { bank: "Akbank", iban: "TR320010009999901234567890" },
        ])
      );
      expect(state()).toBe("clean");
      await press("Ekle: Garanti TR18 0006 2001 1900 0006 6723 15");
      expect(read(/Banka adı/)).toEqual(["Ziraat", "Garanti"]);
      expect(
        screen.queryByRole("button", { name: /^Ekle: Garanti/ })
      ).toBeNull();
      await press(/^Ekle: Akbank/);
      expect(read(/Hesap sahibi/)).toEqual(["", "Ayşe Yılmaz", ""]);
      click(3, "Sil");
      await press("Kaydet");
      expect(program.inputs("core.settings.save")).toEqual([
        { key: KEY, value: [ZIRAAT, GARANTI], version: 2 },
      ]);
    });

    test("should put the engine's refusal under the row it was typed in", async () => {
      await setup(
        withAccounts([ZIRAAT], {
          "core.settings.save": refusal("Geçersiz.", [
            { field: "value.0.bank", message: "En çok 100 karakter yazın." },
            { field: "value.7.bank", message: "Böyle bir satır yok." },
            { field: "value", message: "Başka." },
          ]),
        })
      );
      click(1, "Sil");
      await press("Banka hesabı ekle");
      await press("Banka hesabı ekle");
      write(2, /Banka adı/, "Uzun ad");
      write(2, /IBAN/, SECOND);
      await press("Kaydet");
      expect(inRow(2).getByText("En çok 100 karakter yazın.")).toBeTruthy();
      expect(state()).toBe("dirty");
    });

    test("should keep what was typed over another window's change, then save over it", async () => {
      let version = 2;
      let isReadable = false;
      const program = await setup({
        ...withAccounts([]),
        "core.settings.get": () =>
          version === 2 || isReadable
            ? { [KEY]: { value: [ZIRAAT], version } }
            : refusal("Okunamadı."),
        "core.settings.save": (input: unknown) =>
          (input as { version: number }).version === version
            ? version + 1
            : CONFLICT,
      });
      write(1, /Banka adı/, "Halkbank");
      version = 9;
      // The newer one cannot be read either: the version it has stays.
      await press("Kaydet");
      isReadable = true;
      await press("Kaydet");
      expect(read(/Banka adı/)).toEqual(["Halkbank"]);
      await press("Kaydet");
      expect(state()).toBe("clean");
      expect(
        program
          .inputs("core.settings.save")
          .map((input) => (input as { version: number }).version)
      ).toEqual([2, 2, 9]);
    });

    test("should save them with the details, the first save without a version", async () => {
      const program = await setup({
        ...withAccounts([]),
        "core.settings.get": { [KEY]: { value: [], version: null } },
      });
      await press("Banka hesabı ekle");
      write(1, /Banka adı/, "Ziraat");
      write(1, /IBAN/, FIRST);
      type(/Firma adı/, "Yeni");
      await press("Kaydet");
      expect(program.inputs("core.settings.save")).toEqual([
        { key: KEY, value: [ZIRAAT] },
      ]);
      expect(program.inputs("core.company.save")).toHaveLength(1);
    });
  });

  test("should start empty in a new file and need the name", async () => {
    const program = await setup({
      "core.company.get": null,
      "core.company.save": { ...COMPANY, version: 1 },
    });
    await press("Kaydet");
    expect(screen.getByText("Firma adını yazın.")).toBeTruthy();
    expect(program.inputs("core.company.save")).toEqual([]);
    type(/Firma adı/, "Yeni");
    await press("Kaydet");
    expect(program.inputs("core.company.save")[0]).not.toHaveProperty(
      "version"
    );
  });

  test("should save the details as they are, and say a fault plainly", async () => {
    let isBroken = false;
    await setup({
      "core.company.save": () => {
        if (isBroken) throw new Error("ipc");
        return { ...COMPANY, version: 5 };
      },
    });
    await press("Kaydet");
    expect(screen.getByText("Firma bilgileri kaydedildi.")).toBeTruthy();
    isBroken = true;
    await press("Kaydet");
    expect(screen.queryByText("ipc")).toBeNull();
  });

  test("should ask the owner's name of a company with a T.C. number", async () => {
    await setup({});
    expect(screen.queryByLabelText("Sahibin adı")).toBeNull();
    type("Vergi no", "123 456 789 01");
    expect(screen.getByLabelText("Sahibin adı")).toBeTruthy();
  });

  test("should put a refusal under its field, a hidden one too", async () => {
    await setup({
      "core.company.save": refusal("Bilgiler hatalı.", [
        { field: "tax_number", message: "Vergi no geçersiz." },
        { field: "first_name", message: "Ad çok uzun." },
        { field: "ghost", message: "Yok." },
      ]),
    });
    await press("Kaydet");
    expect(screen.getByText("Vergi no geçersiz.")).toBeTruthy();
    expect(screen.getByText("Ad çok uzun.")).toBeTruthy();
    expect(screen.queryByText("Bilgiler hatalı.")).toBeNull();
  });

  test("should keep what was typed over another window's change, then save over it", async () => {
    let version = 4;
    const program = await setup({
      "core.company.get": () => ({ ...COMPANY, version }),
      "core.company.save": (input: unknown) =>
        (input as { version: number }).version === version
          ? { ...COMPANY, ...(input as object), version: version + 1 }
          : CONFLICT,
    });
    version = 7;
    type(/Firma adı/, "Benimki");
    await press("Kaydet");
    expect(screen.getByText(CONFLICT.message)).toBeTruthy();
    expect(valueOf(/Firma adı/)).toBe("Benimki");
    await press("Kaydet");
    expect(program.inputs("core.company.save")[1]).toEqual(
      expect.objectContaining({ version: 7, name: "Benimki" })
    );
  });

  test("should keep the version it has when the newer one cannot be read, and say a fault plainly", async () => {
    let reads = 0;
    const program = await setup({
      "core.company.get": () => {
        reads += 1;
        if (reads > 1) throw new Error("ipc");
        return COMPANY;
      },
      "core.company.save": (input: unknown) => {
        if ((input as { name: string }).name === "Bozuk")
          throw new Error("SQLITE");
        return CONFLICT;
      },
    });
    type(/Firma adı/, "Benimki");
    await press("Kaydet");
    await press("Kaydet");
    expect(program.inputs("core.company.save")[1]).toEqual(
      expect.objectContaining({ version: 4 })
    );
    type(/Firma adı/, "Bozuk");
    await press("Kaydet");
    expect(screen.getByText("İşlem yapılamadı. Yeniden deneyin.")).toBeTruthy();
    expect(screen.queryByText("SQLITE")).toBeNull();
  });

  test("should keep what is typed while it saves", async () => {
    let answer: (value: unknown) => void = () => undefined;
    await setup({
      "core.company.save": () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    type(/Firma adı/, "Bir");
    await press("Kaydet");
    expect(state()).toBe("saving");
    type(/Firma adı/, "Bir iki");
    await act(async () => {
      answer({ ...COMPANY, name: "Bir", version: 5 });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(valueOf(/Firma adı/)).toBe("Bir iki");
    expect(state()).toBe("dirty");
  });

  test("should show no form when the company cannot be read, and try again", async () => {
    let isBroken = true;
    await setup({
      "core.company.get": () => {
        if (isBroken) throw new Error("disk");
        return COMPANY;
      },
    });
    expect(screen.queryByLabelText(/Firma adı/)).toBeNull();
    expect(state()).toBe("clean");
    isBroken = false;
    await press("Yeniden dene");
    expect(valueOf(/Firma adı/)).toBe("Yılmaz Ltd.");
  });
});

const TEXTS = [
  {
    kind: "ready",
    label: "Aracınız hazır",
    setting: "messaging.text.ready",
    marks: ["plaka"],
  },
  {
    kind: "due",
    label: "Bakım zamanı",
    setting: "messaging.text.due",
    marks: [],
    rows: 5,
  },
] as const;

describe("useDocumentChoiceSettings", () => {
  const { get, save } = DOCUMENT_CHOICE_CHANNELS;
  const CHOICES = {
    logo: true,
    phone: true,
    signs: true,
    vat: true,
    photos: true,
    note: "",
  };
  const ANSWER = { choices: CHOICES, offered: ["logo", "vat", "note"] };
  const setup = async (
    answers: Record<string, unknown>,
    notice: string | null = null
  ) => {
    const program = programWith({ [get]: ANSWER, ...answers });
    renderProgram(
      program,
      <ReadOnlyProvider notice={notice as never}>
        <Section use={useDocumentChoiceSettings} />
      </ReadOnlyProvider>
    );
    await settle();
    return program;
  };
  const choice = (name: string): HTMLInputElement =>
    screen.getByRole("switch", { name: new RegExp(`^${name}`) });

  test("should show what the program's documents offer and save the lot at once", async () => {
    const next = { ...CHOICES, vat: false, note: "Teşekkürler" };
    const program = await setup({ [save]: { ...ANSWER, choices: next } });
    expect(screen.getAllByRole("switch")).toHaveLength(2);
    expect(screen.getByText(DOCUMENT_CHOICE_TEXTS.intro)).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    expect(state()).toBe("clean");
    fireEvent.click(choice("KDV sütunu"));
    type(DOCUMENT_CHOICE_TEXTS.note, " Teşekkürler ");
    expect(state()).toBe("dirty");
    await press("Kaydet");
    await settle();
    expect(program.inputs(save)).toEqual([
      { ...CHOICES, vat: false, note: " Teşekkürler " },
    ]);
    expect(state()).toBe("clean");
    expect(choice("KDV sütunu").checked).toBe(false);
    // Typed on over what was saved.
    fireEvent.click(choice("Logo"));
    expect(state()).toBe("dirty");
    expect(choice("KDV sütunu").checked).toBe(false);
  });

  test("should stop a note too long, and keep what was typed when saving fails", async () => {
    const program = await setup({
      [save]: refusal("Kaydedilemedi, not uzun."),
    });
    type(DOCUMENT_CHOICE_TEXTS.note, "a".repeat(401));
    await press("Kaydet");
    expect(screen.getByText(DOCUMENT_CHOICE_TEXTS.noteTooLong)).toBeTruthy();
    expect(program.inputs(save)).toEqual([]);
    type(DOCUMENT_CHOICE_TEXTS.note, "kısa");
    expect(screen.queryByText(DOCUMENT_CHOICE_TEXTS.noteTooLong)).toBeNull();
    await press("Kaydet");
    await settle();
    expect(state()).toBe("dirty");
  });

  test("should show no note where no document takes one, and change nothing read-only", async () => {
    await setup({ [get]: { ...ANSWER, offered: ["logo"] } }, "Salt okunur");
    expect(screen.queryByLabelText(DOCUMENT_CHOICE_TEXTS.note)).toBeNull();
    expect(choice("Logo").disabled).toBe(true);
  });

  test("should say so when they cannot be read, and save nothing", async () => {
    const program = await setup({ [get]: refusal("Okunamadı.") });
    expect(screen.getByText("Okunamadı.")).toBeTruthy();
    await press("Kaydet");
    expect(program.inputs(save)).toEqual([]);
  });
});

describe("useMessageTextSettings", () => {
  const STORED = {
    "messaging.text.ready": { value: "{plaka} hazır.", version: 2 },
    "messaging.text.due": { value: null, version: null },
  };
  const setup = async (answers: Record<string, unknown>) => {
    const program = programWith({ "core.settings.get": STORED, ...answers });
    renderProgram(
      program,
      <Section
        use={() =>
          useMessageTextSettings({
            texts: TEXTS,
            commonMarks: { recipient: "danışan" },
          })
        }
      />
    );
    await settle();
    return program;
  };

  test("should name the marks of each text and save only the ones that changed", async () => {
    const program = await setup({ "core.settings.save": 1 });
    expect(
      screen.getByText(
        "{danışan}, {plaka}, {firma} ve {telefon} her mesajda kendi değeriyle yazılır."
      )
    ).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    await press("Kaydet");
    expect(screen.getByText("Mesaj metni boş kalmaz.")).toBeTruthy();
    expect(program.inputs("core.settings.save")).toEqual([]);
    type("Bakım zamanı", " Bakım zamanınız geldi. ");
    await press("Kaydet");
    expect(program.inputs("core.settings.save")).toEqual([
      { key: "messaging.text.due", value: "Bakım zamanınız geldi." },
    ]);
    expect(screen.getByText("Kaydedildi.")).toBeTruthy();
    type("Bakım zamanı", "Bakım zamanı.");
    await press("Kaydet");
    expect(program.inputs("core.settings.save")[1]).toEqual({
      key: "messaging.text.due",
      value: "Bakım zamanı.",
      version: 1,
    });
  });

  test("should use the engine's own channels and try a failed read again", async () => {
    let isBroken = true;
    const program = programWith({
      "own.get": () => {
        if (isBroken) throw new Error("disk");
        return STORED;
      },
    });
    renderProgram(
      program,
      <Section
        use={() =>
          useMessageTextSettings({ texts: TEXTS, channels: { get: "own.get" } })
        }
      />
    );
    await settle();
    expect(screen.queryByRole("textbox")).toBeNull();
    await press("Kaydet");
    expect(program.inputs("core.settings.save")).toEqual([]);
    isBroken = false;
    await press("Yeniden dene");
    expect(valueOf("Aracınız hazır")).toBe("{plaka} hazır.");
  });
});

describe("useSettingsForm", () => {
  type Hours = { opens: string; closes: string };
  const Form = (): ReactElement => {
    const { form, setForm, errors, isDirty, save } = useSettingsForm<Hours>({
      keys: ["a", "b"],
      read: (values) => ({
        opens: String(values["a"]),
        closes: String(values["b"]),
      }),
      write: ({ opens, closes }) => ({ a: opens, b: closes }),
    });
    return (
      <>
        <input
          aria-label="Açılış"
          value={form?.opens ?? ""}
          onChange={(event) =>
            setForm({ ...(form as Hours), opens: event.target.value })
          }
        />
        <input
          aria-label="Kapanış"
          value={form?.closes ?? ""}
          onChange={(event) =>
            setForm({
              opens: "",
              ...form,
              closes: event.target.value,
            })
          }
        />
        <p data-testid="errors">{JSON.stringify(errors)}</p>
        <p data-testid="dirty">{String(isDirty)}</p>
        <button onClick={() => void save()}>Kaydet</button>
      </>
    );
  };
  const VALUES = {
    a: { value: "09:00", version: 1 },
    b: { value: "18:00", version: 1 },
  };

  test("should not take what is typed before the settings are read", async () => {
    renderProgram(
      programWith({ "core.settings.get": () => new Promise(() => undefined) }),
      <Form />
    );
    type("Kapanış", "x");
    expect(valueOf("Kapanış")).toBe("");
  });

  test("should write nothing when nothing changed, and say a fault plainly", async () => {
    const program = programWith({
      "core.settings.get": VALUES,
      "core.settings.save": () => {
        throw new Error("ipc");
      },
    });
    renderProgram(program, <Form />);
    await settle();
    await press("Kaydet");
    expect(program.inputs("core.settings.save")).toEqual([]);
    type("Açılış", "10:00");
    await press("Kaydet");
    expect(screen.getByText("İşlem yapılamadı. Yeniden deneyin.")).toBeTruthy();
    expect(screen.getByTestId("dirty").textContent).toBe("true");
  });

  test("should keep the written part and name the refused one", async () => {
    const program = programWith({
      "core.settings.get": VALUES,
      "core.settings.save": (input: unknown) =>
        (input as { key: string }).key === "a"
          ? 2
          : refusal("Hatalı.", [
              { field: "value.to", message: "Kapanış açılıştan sonra olmalı." },
              { field: "key", message: "Bilinmiyor." },
            ]),
    });
    renderProgram(program, <Form />);
    await settle();
    type("Açılış", "10:00");
    type("Kapanış", "08:00");
    await press("Kaydet");
    expect(screen.getByTestId("errors").textContent).toBe(
      '{"b.to":"Kapanış açılıştan sonra olmalı."}'
    );
    expect(screen.getByTestId("dirty").textContent).toBe("true");
    await press("Kaydet");
    expect(
      program
        .inputs("core.settings.save")
        .map((input) => (input as { key: string }).key)
    ).toEqual(["a", "b", "b"]);
  });

  test("should not overwrite a value written elsewhere until the user saves again", async () => {
    let version = 1;
    const program = programWith({
      "core.settings.get": () => ({
        ...VALUES,
        a: { value: "07:00", version },
      }),
      "core.settings.save": (input: unknown) =>
        (input as { version: number }).version === version
          ? version + 1
          : CONFLICT,
    });
    renderProgram(program, <Form />);
    await settle();
    version = 5;
    type("Açılış", "10:00");
    await press("Kaydet");
    expect(screen.getByText(CONFLICT.message)).toBeTruthy();
    expect(valueOf("Açılış")).toBe("10:00");
    await press("Kaydet");
    expect(program.inputs("core.settings.save")[1]).toEqual({
      key: "a",
      value: "10:00",
      version: 5,
    });
    expect(screen.getByTestId("dirty").textContent).toBe("false");
  });

  test("should keep the version it has when the newer one cannot be read", async () => {
    let reads = 0;
    const program = programWith({
      "core.settings.get": () => {
        reads += 1;
        if (reads > 1) throw new Error("ipc");
        return VALUES;
      },
      "core.settings.save": CONFLICT,
    });
    renderProgram(program, <Form />);
    await settle();
    type("Açılış", "10:00");
    await press("Kaydet");
    await press("Kaydet");
    expect(program.inputs("core.settings.save")[1]).toEqual({
      key: "a",
      value: "10:00",
      version: 1,
    });
  });
});

// Guard (8.34): Ayarlar read its values again when its tab came back on view, and what was half written
// there was gone without a question.
describe("what is typed while the values are read again", () => {
  /** A tab hidden and shown again: every effect of it ends and starts, so its loads read again. */
  const Behind = ({ children }: { children: ReactElement }): ReactElement => {
    const [isBehind, setBehind] = useState(false);
    return (
      <>
        <button onClick={() => setBehind(!isBehind)}>Sekme</button>
        <Activity mode={isBehind ? "hidden" : "visible"}>{children}</Activity>
      </>
    );
  };
  const leaveAndReturn = async (): Promise<void> => {
    await press("Sekme");
    await press("Sekme");
    await settle();
  };
  const COMPANY = { name: "Yılmaz Ltd.", version: 4 };

  test("should stay in the company's details, over what another window wrote meanwhile too", async () => {
    let company = COMPANY;
    const program = programWith({
      "core.company.get": () => ({ ...company }),
      "core.company.logo": null,
      "core.company.save": (input: unknown) =>
        (input as { version: number }).version === company.version
          ? { ...COMPANY, ...(input as object), version: company.version + 1 }
          : CONFLICT,
    });
    renderProgram(
      program,
      <Behind>
        <Section use={useCompanySettings} />
      </Behind>
    );
    await settle();
    type(/^Firma adı/, "Yarım Yaz");
    await leaveAndReturn();
    expect(valueOf(/^Firma adı/)).toBe("Yarım Yaz");
    expect(state()).toBe("dirty");
    company = { name: "Başkası Ltd.", version: 5 };
    await leaveAndReturn();
    expect(valueOf(/^Firma adı/)).toBe("Yarım Yaz");
    await press("Kaydet");
    expect(screen.getByText(CONFLICT.message)).toBeTruthy();
    await press("Kaydet");
    expect(state()).toBe("clean");
    expect(valueOf(/^Firma adı/)).toBe("Yarım Yaz");
  });

  test("should stay in the document choices, where only what was touched is written", async () => {
    const { get, save } = DOCUMENT_CHOICE_CHANNELS;
    const CHOICES = { logo: true, phone: true, signs: true, vat: true };
    let choices = { ...CHOICES, photos: true, note: "" };
    const program = programWith({
      [get]: () => ({ choices: { ...choices }, offered: ["logo", "note"] }),
      [save]: (input: unknown) => ({ choices: input, offered: [] }),
    });
    renderProgram(
      program,
      <Behind>
        <Section use={useDocumentChoiceSettings} />
      </Behind>
    );
    await settle();
    type(DOCUMENT_CHOICE_TEXTS.note, "Teşekkürler");
    choices = { ...choices, logo: false };
    await leaveAndReturn();
    expect(valueOf(DOCUMENT_CHOICE_TEXTS.note)).toBe("Teşekkürler");
    await press("Kaydet");
    expect(program.inputs(save)).toEqual([{ ...choices, note: "Teşekkürler" }]);
  });

  test("should stay in a section's settings, over the versions it was typed on", async () => {
    let entry = { value: "09:00", version: 1 };
    const program = programWith({
      "core.settings.get": () => ({ a: { ...entry } }),
      "core.settings.save": (input: unknown) =>
        (input as { version: number }).version === entry.version
          ? entry.version + 1
          : CONFLICT,
    });
    const Opens = (): ReactElement => {
      const { form, setForm, save } = useSettingsForm<string>({
        keys: ["a"],
        read: (values) => String(values["a"]),
        write: (a) => ({ a }),
      });
      return (
        <>
          <input
            aria-label="Açılış"
            value={form ?? ""}
            onChange={(event) => setForm(event.target.value)}
          />
          <button onClick={() => void save()}>Kaydet</button>
        </>
      );
    };
    renderProgram(
      program,
      <Behind>
        <Opens />
      </Behind>
    );
    await settle();
    type("Açılış", "10:00");
    entry = { value: "07:00", version: 5 };
    await leaveAndReturn();
    expect(valueOf("Açılış")).toBe("10:00");
    await press("Kaydet");
    expect(screen.getByText(CONFLICT.message)).toBeTruthy();
    expect(program.inputs("core.settings.save")).toEqual([
      { key: "a", value: "10:00", version: 1 },
    ]);
  });

  test("should show another window's value where nothing is typed", async () => {
    let company = COMPANY;
    renderProgram(
      programWith({
        "core.company.get": () => ({ ...company }),
        "core.company.logo": null,
      }),
      <Behind>
        <Section use={useCompanySettings} />
      </Behind>
    );
    await settle();
    type(/^Firma adı/, "Yarım");
    type(/^Firma adı/, COMPANY.name);
    company = { name: "Başkası Ltd.", version: 5 };
    await leaveAndReturn();
    expect(valueOf(/^Firma adı/)).toBe("Başkası Ltd.");
    expect(state()).toBe("clean");
  });
});

describe("MessageDialog", () => {
  const setup = async (
    answers: Record<string, unknown>,
    props: Partial<MessageDialogProps> = {}
  ) => {
    const onClose = vi.fn();
    const program = programWith({
      "core.settings.get": {
        "messaging.text.ready": {
          value: "Sayın {müşteri}, {plaka} hazır. {firma} {telefon}",
        },
      },
      "core.company.get": { name: "Yılmaz Oto", phone: "+902161234567" },
      ...answers,
    });
    renderProgram(
      program,
      <MessageDialog
        texts={TEXTS}
        asks={[{ kind: "ready", values: { plaka: "34 ABC 12" } }]}
        recipient={{ name: "Ayşe", phone: "+905321234567" }}
        onClose={onClose}
        {...props}
      />
    );
    await settle();
    return { program, onClose };
  };

  test("should open the program's text filled with the record's and the company's values", async () => {
    const { program } = await setup({});
    expect(valueOf("Mesaj")).toMatch(
      /^Sayın Ayşe, 34 ABC 12 hazır\. Yılmaz Oto .*216.*45.*67$/
    );
    expect(program.inputs("core.settings.get")).toEqual([
      { keys: ["messaging.text.ready", "messaging.text.due"] },
    ]);
  });

  test("should do without a company, a stored text or a known kind", async () => {
    await setup(
      { "core.company.get": null },
      {
        asks: [
          { kind: "ready", values: { plaka: "1" } },
          { kind: "due", values: {} },
          { kind: "other", values: {} },
        ],
      }
    );
    expect(valueOf("Mesaj")).toContain("Sayın Ayşe, 1 hazır.");
    fireEvent.click(screen.getByText("Bakım zamanı"));
    expect(valueOf("Mesaj")).toBe("");
    expect(screen.getByText("other")).toBeTruthy();
  });

  test("should read the engine's own channels, and say a failure and close", async () => {
    const { onClose } = await setup(
      { "own.settings": refusal("Metinler okunamadı.") },
      { channels: { settings: "own.settings", company: "own.company" } }
    );
    expect(screen.getByText("Metinler okunamadı.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("should write from a row without opening the row", () => {
    const onRow = vi.fn();
    const onWrite = vi.fn();
    renderProgram(
      programWith({}),
      <table>
        <tbody>
          <tr onClick={onRow}>
            <td>
              <PhoneWithMessage phone="+905321234567" onWrite={onWrite} />
              <PhoneWithMessage
                phone="+905321234567"
                onWrite={onWrite}
                label="Hatırlat"
              />
              <MessageButton onClick={onWrite} label="Çağır" />
            </td>
          </tr>
        </tbody>
      </table>
    );
    for (const name of ["Mesaj yaz", "Hatırlat", "Çağır"])
      fireEvent.click(screen.getByRole("button", { name }));
    expect(onWrite).toHaveBeenCalledTimes(3);
    expect(onRow).not.toHaveBeenCalled();
    expect(screen.getAllByText(/532/)).toHaveLength(2);
  });
});

describe("RecordListSettings", () => {
  const rows = [product("p1", { name: "Çay" }), product("p2", { name: null })];
  /** A list of 450 as the engine's channel answers it: by cursor, searched on the server. */
  const LONG = Array.from({ length: 250 }, (_, at) =>
    product(`p${String(at)}`, { name: `Ürün ${String(at + 1)}` })
  );
  const pageOf = (input: unknown) => {
    const {
      cursor,
      limit,
      search = "",
    } = input as {
      cursor?: string;
      limit: number;
      search?: string;
    };
    const found = LONG.filter((row) => String(row["name"]).includes(search));
    const next = Number(cursor ?? 0) + limit;
    return {
      rows: found.slice(next - limit, next),
      total: found.length,
      nextCursor: next < found.length ? String(next) : null,
    };
  };
  const setup = async (
    answers: Record<string, unknown> = {},
    props: object = {}
  ) => {
    const program = programWith({
      "products:list": { rows, total: 2 },
      "products:save": (input: unknown) => ({
        ok: true,
        row: product("p9", input as object),
      }),
      ...answers,
    });
    renderEngine(
      program,
      <RecordListSettings
        record="product"
        label="Ürünler"
        addLabel="Ürün ekle"
        columns={[
          {
            key: "name",
            label: "Ad",
            render: (row) => String(row["name"] ?? "—"),
          },
        ]}
        emptyMessage="Henüz ürün yok."
        fields={["name"]}
        {...props}
      />
    );
    await settle();
    return program;
  };

  test("should list the rows, open one and add another", async () => {
    const onChanged = vi.fn();
    const program = await setup({}, { onChanged, filters: { active: [true] } });
    expect(program.inputs("products:list")).toEqual([
      { limit: 100, filters: { active: [true] } },
    ]);
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByText("Çay"));
    await settle();
    expect(screen.getByRole("dialog", { name: "Çay" })).toBeTruthy();
    await press("Vazgeç");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(within(screen.getByRole("table")).getByText("—"));
    await settle();
    expect(screen.getByRole("dialog", { name: "Ürünler" })).toBeTruthy();
    await press("Vazgeç");
    await press("Ürün ekle");
    type(/Ürün adı/, "Ayran");
    await press("Kaydet");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(program.inputs("products:list")).toHaveLength(2);
  });

  test("should edit a field's column in place, and open the record from its name", async () => {
    const onChanged = vi.fn();
    const row = product("p1", { name: "Çay", phone: null, stock: 10_000 });
    const text = (key: string) => (shown: Record<string, unknown>) =>
      String(shown[key] ?? "–");
    const program = await setup(
      {
        "products:list": { rows: [row], total: 1 },
        "products:get": { ok: true, row },
      },
      {
        onChanged,
        columns: [
          { key: "name", label: "Ad", render: text("name") },
          { key: "phone", label: "Telefon", render: text("phone") },
          {
            key: "stock",
            label: "Stok",
            render: text("stock"),
            readOnly: "log",
          },
          { key: "created_by", label: "Ekleyen", render: text("created_by") },
          { key: "open_jobs", label: "Açık iş", render: () => "2" },
        ],
      }
    );
    expect(
      screen
        .getAllByRole("columnheader")
        .map((heading) => heading.getAttribute("data-ui-edit"))
    ).toEqual(["page", "yes", "log", "computed", null]);
    expect(await violationsInBothThemes()).toEqual([]);
    await press(/^Telefon /);
    const field = screen.getByRole("textbox", { name: "Telefon" });
    fireEvent.change(field, { target: { value: "0532 123 45 67" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(program.inputs("products:save")).toEqual([
      expect.objectContaining({ id: "p1", phone: "+905321234567" }),
    ]);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(program.inputs("products:list")).toHaveLength(2);
    await press("Çay");
    expect(screen.getByRole("dialog", { name: "Çay" })).toBeTruthy();
    await press("Vazgeç");
    // A cell that is not edited opens the record too.
    fireEvent.click(screen.getByRole("cell", { name: "2" }));
    await settle();
    expect(screen.getByRole("dialog", { name: "Çay" })).toBeTruthy();
  });

  test("should leave a name the column draws itself, or an empty one, as it is", async () => {
    await setup(
      {},
      {
        columns: [
          {
            key: "name",
            label: "Ad",
            render: (row: Record<string, unknown>) =>
              row["name"] === null ? "" : <strong>Çay</strong>,
          },
        ],
      }
    );
    expect(screen.getByText("Çay").closest("button")).toBeNull();
    expect(within(screen.getByRole("table")).queryAllByRole("button")).toEqual(
      []
    );
  });

  test("should put its button where the page's primary stands, in a page's tab", async () => {
    const { container } = renderEngine(
      programWith({ "products:list": { rows, total: 2 } }),
      <NavigationProvider<{ view: string }> initial={{ view: "stock" }}>
        <AppShell<{ view: string }>
          brand={{ name: "Stok Takip" }}
          groups={[
            {
              id: "main",
              items: [{ id: "stock", label: "Stok", route: { view: "stock" } }],
            },
          ]}
        >
          <ListPage
            title="Stok"
            panel={
              <RecordListSettings
                record="product"
                label="Ürünler"
                addLabel="Yeni ürün"
                columns={[
                  { key: "name", label: "Ad", render: (row) => String(row.id) },
                ]}
                emptyMessage="Henüz ürün yok."
                fields={["name"]}
              />
            }
          />
        </AppShell>
      </NavigationProvider>
    );
    await settle();
    const add = screen.getByRole("button", { name: "Yeni ürün" });
    expect(add.closest(".hd-list__panel")).toBeNull();
    expect(add.closest(".hd-card")).toBeNull();
    expect(
      container.querySelector(".hd-app-shell__actions")?.contains(add)
    ).toBe(true);
    await press("Yeni ürün");
    expect(screen.getByRole("dialog", { name: "Yeni ürün" })).toBeTruthy();
  });

  describe("several lists in one tab (8.23.2)", () => {
    const SHORT = { id: "main", items: [] };
    const listOf = (name: string): ReactElement => (
      <RecordListSettings
        record="product"
        label={name}
        addLabel={`Yeni ${name}`}
        columns={[
          { key: "name", label: "Ad", render: ({ id }) => `${name} ${id}` },
        ]}
        emptyMessage="Henüz kayıt yok."
        fields={["name"]}
      />
    );
    const panelOf = (names: readonly string[]): ReactElement => (
      <RulesPanel
        sections={names.map((name) => ({
          id: name,
          label: name,
          content: listOf(name),
        }))}
      />
    );
    const Page = ({ start }: { start: readonly string[] }): ReactElement => {
      const [names, setNames] = useState<readonly string[] | null>(start);
      return (
        <NavigationProvider<{ view: string }> initial={{ view: "stock" }}>
          <AppShell<{ view: string }>
            brand={{ name: "Stok Takip" }}
            groups={[SHORT]}
          >
            <button onClick={() => setNames(["kural"])}>Bir liste</button>
            <button onClick={() => setNames(["kural", "hedef", "kısıt"])}>
              Üç liste
            </button>
            <button onClick={() => setNames(null)}>Listesiz</button>
            <ListPage
              title="Stok"
              panel={names === null ? <p>Boş</p> : panelOf(names)}
            />
          </AppShell>
        </NavigationProvider>
      );
    };
    const open = async (start: readonly string[]) => {
      const { container } = renderEngine(
        programWith({ "products:list": { rows, total: 2 } }),
        <Page start={start} />
      );
      await settle();
      return {
        inBar: () =>
          [...container.querySelectorAll(".hd-app-shell__actions button")].map(
            ({ textContent }) => textContent
          ),
        primaries: () =>
          container.querySelectorAll('[class*="ui-button--primary"]').length,
      };
    };
    const add = (name: string): HTMLElement =>
      screen.getByRole("button", { name: `Yeni ${name}` });
    const ctrlN = async (): Promise<string> => {
      act(() => void pressNewRecord());
      await settle();
      const name = screen.getByRole("dialog").getAttribute("aria-labelledby");
      const title = document.getElementById(String(name))?.textContent;
      await press("Vazgeç");
      return String(title);
    };

    test("should keep each button in its own card, none of them a primary", async () => {
      const page = await open(["kural", "hedef", "kısıt"]);
      expect(page.inBar()).toEqual([]);
      expect(page.primaries()).toBe(0);
      for (const name of ["kural", "hedef", "kısıt"]) {
        const card = add(name).closest(".hd-settings-page__card");
        expect(add(name).closest(".hd-settings-page__head")).not.toBeNull();
        expect(
          within(card as HTMLElement).getByRole("heading").textContent
        ).toBe(name);
      }
    });

    test("should count the lists that are drawn, as they come and go", async () => {
      const page = await open(["kural"]);
      expect(page.inBar()).toEqual(["Yeni kural"]);
      await press("Üç liste");
      expect(page.inBar()).toEqual([]);
      await press("Bir liste");
      expect(page.inBar()).toEqual(["Yeni kural"]);
      expect(page.primaries()).toBe(1);
      await press("Listesiz");
      expect(page.inBar()).toEqual([]);
      await press("Bir liste");
      expect(page.inBar()).toEqual(["Yeni kural"]);
    });

    test("should stand above its table without a shell or a section's heading", async () => {
      const Probe = (): ReactElement => (
        <p>{useInPanel() ? "içinde" : "dışında"}</p>
      );
      const draw = (panel: ReactElement): ReactElement => (
        <>
          <Probe />
          <ListPage title="Stok" panel={panel} />
        </>
      );
      const program = programWith({ "products:list": { rows, total: 2 } });
      const { unmount } = renderEngine(program, draw(listOf("kural")));
      await settle();
      expect(add("kural").closest(".hd-card__tools")).not.toBeNull();
      expect(screen.getByText("dışında")).toBeTruthy();
      unmount();
      renderEngine(
        program,
        <NavigationProvider<{ view: string }> initial={{ view: "stock" }}>
          <AppShell<{ view: string }>
            brand={{ name: "Stok Takip" }}
            groups={[SHORT]}
          >
            {draw(
              <>
                <Probe />
                {listOf("kural")}
                {listOf("hedef")}
              </>
            )}
          </AppShell>
        </NavigationProvider>
      );
      await settle();
      expect(screen.getByText("içinde")).toBeTruthy();
      for (const name of ["kural", "hedef"])
        expect(add(name).closest(".hd-card__tools")).not.toBeNull();
    });

    test("should press the button of the card the focus is in, else the first list's", async () => {
      await open(["kural", "hedef", "kısıt"]);
      expect(await ctrlN()).toBe("Yeni kural");
      act(() => add("kısıt").focus());
      expect(await ctrlN()).toBe("Yeni kısıt");
      // A row of the second list.
      act(() => screen.getByRole("button", { name: "hedef p1" }).focus());
      expect(await ctrlN()).toBe("Yeni hedef");
      // Outside every card: the first again.
      act(() => screen.getByRole("button", { name: "Üç liste" }).focus());
      expect(await ctrlN()).toBe("Yeni kural");
    });
  });

  test("should search a page's tab in its card", async () => {
    const { container } = renderEngine(
      programWith({ "products:list": pageOf }),
      <NavigationProvider<{ view: string }> initial={{ view: "stock" }}>
        <AppShell<{ view: string }>
          brand={{ name: "Stok Takip" }}
          groups={[
            {
              id: "main",
              items: [{ id: "stock", label: "Stok", route: { view: "stock" } }],
            },
          ]}
        >
          <ListPage
            title="Stok"
            panel={
              <RecordListSettings
                record="product"
                label="Ürünler"
                addLabel="Yeni ürün"
                columns={[
                  {
                    key: "name",
                    label: "Ad",
                    render: (row) => String(row["name"]),
                  },
                ]}
                emptyMessage="Henüz ürün yok."
                fields={["name"]}
              />
            }
          />
        </AppShell>
      </NavigationProvider>
    );
    await settle();
    expect(
      container
        .querySelector(".hd-card__head")
        ?.contains(screen.getByLabelText("Ürünler içinde ara"))
    ).toBe(true);
  });

  const drawn = (): number => screen.getAllByText(/^Ürün \d+$/).length;

  test("should bring the rest of a list longer than it shows", async () => {
    await setup({ "products:list": pageOf });
    expect(drawn()).toBe(100);
    expect(screen.getByText("250 kayıttan ilk 100 tanesi")).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    await press("Daha fazla göster");
    expect(drawn()).toBe(200);
    await press("Daha fazla göster");
    expect(drawn()).toBe(250);
    expect(screen.getByText("Ürün 250")).toBeTruthy();
    expect(screen.queryByText(/tanesi/)).toBeNull();
    expect(screen.queryByText("Daha fazla göster")).toBeNull();
    // What was on the screen stays there after a save.
    await press("Ürün ekle");
    type(/Ürün adı/, "Ayran");
    await press("Kaydet");
    expect(drawn()).toBe(250);
    expect(screen.getByLabelText("Ürünler içinde ara")).toBeTruthy();
  });

  test("should search a long list on the server, and only a long one", async () => {
    const pause = async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
    };
    const program = await setup({ "products:list": pageOf });
    type("Ürünler içinde ara", " Ürün 249 ");
    await pause();
    expect(drawn()).toBe(1);
    expect(program.inputs("products:list").at(-1)).toEqual({
      limit: 100,
      search: "Ürün 249",
    });
    type("Ürünler içinde ara", "yok");
    await pause();
    expect(screen.getByText("Aramaya uyan kayıt yok.")).toBeTruthy();
    type("Ürünler içinde ara", "");
    await pause();
    expect(drawn()).toBe(100);
  });

  test("should remove a row at once and bring it back from its notice", async () => {
    const onChanged = vi.fn();
    const answer = (input: unknown) => ({
      ok: true,
      row: {
        ...product("p1", { name: "Çay" }),
        ...(input as object),
        version: 8,
      },
    });
    const program = await setup(
      { "products:remove": answer, "products:restore": answer },
      {
        onChanged,
        canRemove: (row: { id: string }) => row.id === "p1",
        rowActions: () => <button>Kopyala</button>,
      }
    );
    expect(await violationsInBothThemes()).toEqual([]);
    expect(screen.getAllByRole("button", { name: "Kopyala" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Sil: / })).toHaveLength(1);
    // Pressed twice, it is asked for once; the row under it does not open.
    fireEvent.click(screen.getByRole("button", { name: "Sil: Çay" }));
    fireEvent.click(screen.getByRole("button", { name: "Sil: Çay" }));
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(program.inputs("products:remove")).toEqual([
      { id: "p1", version: rows[0]?.["version"] },
    ]);
    expect(screen.getByText("Ürün silindi: Çay")).toBeTruthy();
    expect(program.inputs("products:list")).toHaveLength(2);
    await press("Geri al");
    expect(program.inputs("products:restore")).toEqual([
      { id: "p1", version: 8 },
    ]);
    expect(screen.getByText("Geri getirildi: Çay")).toBeTruthy();
    expect(program.inputs("products:list")).toHaveLength(3);
    expect(onChanged).toHaveBeenCalledTimes(2);
  });

  test("should say why a row is not removed, or not brought back", async () => {
    await setup(
      {
        "products:remove": refusal("Bu ürün bir satışta kullanılmış."),
      },
      { canRemove: true }
    );
    await press("Sil: Çay");
    expect(screen.getByText(/Bu ürün bir satışta kullanılmış\./)).toBeTruthy();
    // A row without a name is called by the list's.
    expect(screen.getByRole("button", { name: "Sil: Ürünler" })).toBeTruthy();
  });

  test("should say why a removed row does not come back", async () => {
    await setup(
      {
        "products:remove": {
          ok: true,
          row: { ...product("p1", {}), version: 8 },
        },
        "products:restore": refusal("Bu kod artık başka bir üründe."),
      },
      { canRemove: true }
    );
    await press("Sil: Çay");
    await press("Geri al");
    expect(screen.getByText(/Bu kod artık başka bir üründe\./)).toBeTruthy();
  });

  test("should offer a reference's own records in its form", async () => {
    const program = await setup(
      { "party.supplier:list": { rows: [{ id: "s1", name: "Rize Çay" }] } },
      {
        fields: ["name", "supplier"],
        refFilters: { supplier: { active: true } },
      }
    );
    fireEvent.click(screen.getByRole("button", { name: "Çay" }));
    await settle();
    const supplier = screen.getByLabelText(/Tedarikçi/);
    fireEvent.click(supplier);
    await act(async () => {
      fireEvent.change(supplier, {
        target: { value: "riz" },
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    expect(program.inputs("party.supplier:list")).toContainEqual(
      expect.objectContaining({ search: "riz", filters: { active: true } })
    );
  });

  test("should have no search box for a short list", async () => {
    await setup();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  test("should say a failed read instead of an empty list", async () => {
    await setup({ "products:list": refusal("Liste okunamadı.") });
    expect(screen.getByText("Liste okunamadı.")).toBeTruthy();
    expect(screen.queryByText("Henüz ürün yok.")).toBeNull();
  });
});

describe("SampleSettings", () => {
  test("should delete the sample in one step, after asking", async () => {
    let rows = 12;
    const onCleared = vi.fn();
    renderProgram(
      programWith({
        "sample.status": () => ({ rows }),
        "sample.clear": () => {
          const cleared = rows;
          rows = 0;
          return { rows: cleared };
        },
      }),
      <SampleSettings onCleared={onCleared} />
    );
    await settle();
    expect(screen.getByText(SAMPLE_TEXTS.some(12))).toBeTruthy();
    // What every program can keep: no promise about the records' names.
    expect(SAMPLE_TEXTS.some(12)).not.toContain("(örnek)");
    await press(SAMPLE_TEXTS.clear);
    expect(screen.getByText(SAMPLE_TEXTS.answer)).toBeTruthy();
    await press("Vazgeç");
    expect(screen.queryByRole("dialog")).toBeNull();
    await press(SAMPLE_TEXTS.clear);
    await press(SAMPLE_TEXTS.clear);
    expect(screen.getByText("12 örnek kayıt silindi.")).toBeTruthy();
    expect(screen.getByText(SAMPLE_TEXTS.none)).toBeTruthy();
    expect(onCleared).toHaveBeenCalledTimes(1);
  });

  test("should say how many sample records the business's own ones hold", async () => {
    renderProgram(
      programWith({
        "sample.status": { rows: 12 },
        "sample.clear": { rows: 9, kept: 3 },
      }),
      <SampleSettings />
    );
    await settle();
    await press(SAMPLE_TEXTS.clear);
    await press(SAMPLE_TEXTS.clear);
    expect(
      screen.getByText(
        "9 örnek kayıt silindi. 3 örnek kayıt kaldı: kendi kayıtlarınız bunları kullanıyor."
      )
    ).toBeTruthy();
  });

  test("should say why the sample was not deleted", async () => {
    renderProgram(
      programWith({
        "sample.status": { rows: 3 },
        "sample.clear": refusal("Örnek kayıt kullanılıyor."),
      }),
      <SampleSettings />
    );
    await settle();
    await press(SAMPLE_TEXTS.clear);
    await press(SAMPLE_TEXTS.clear);
    expect(screen.getByText("Örnek kayıt kullanılıyor.")).toBeTruthy();
    expect(screen.getByText(SAMPLE_TEXTS.some(3))).toBeTruthy();
  });

  test("should not take a failed read for a program without a sample", async () => {
    renderProgram(
      programWith({ "own.status": refusal("Okunamadı.") }),
      <SampleSettings channels={{ status: "own.status" }} />
    );
    await settle();
    expect(screen.getByText("Okunamadı.")).toBeTruthy();
    expect(screen.queryByText(SAMPLE_TEXTS.none)).toBeNull();
  });
});

describe("ImportSettings and ImportPage", () => {
  const words = RECORD_TEXTS.importing;
  const KINDS = [
    { kind: "product", label: "Ürünler" },
    { kind: "ghost", label: "Hayalet" },
    { kind: "party.supplier", label: "Tedarikçiler" },
  ];
  const sheet = (name: string, rows: unknown[][]) => ({ name, rows });

  test("should lead to the import", async () => {
    const onStart = vi.fn();
    renderProgram(programWith({}), <ImportSettings onStart={onStart} />);
    await press("İçe aktarmayı başlat");
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  test("should offer the kinds the engine has and read the first sheet with rows", async () => {
    const answers = [
      { fileName: null, error: null, sheets: [] },
      { fileName: null, error: "Dosya bozuk.", sheets: [] },
      { fileName: "bos.xlsx", error: null, sheets: [sheet("Sayfa1", [])] },
      {
        fileName: "urunler.xlsx",
        error: null,
        sheets: [
          sheet("Boş", []),
          sheet("Ürünler", [
            ["Ürün adı", null, 5],
            ["Çay", null, 1],
          ]),
        ],
      },
    ];
    const onDone = vi.fn();
    renderEngine(
      programWith({
        "transfer.import.kinds": KINDS,
        "transfer:read-sheet": () => answers.shift(),
      }),
      <ImportPage onDone={onDone} />
    );
    await settle();
    expect(screen.queryByText("Hayalet")).toBeNull();
    await press(words.pick);
    expect(screen.getByText("Dosya seçilmedi.")).toBeTruthy();
    await press(words.pick);
    expect(screen.getByText(/Dosya bozuk\./)).toBeTruthy();
    await press(words.pick);
    expect(screen.getByText(/Bu dosyada satır yok/)).toBeTruthy();
    await press(words.pick);
    expect(screen.getByText("urunler.xlsx · 1 satır")).toBeTruthy();
    // Another kind takes the file already chosen, from the first step.
    const suppliers = screen.getByRole("radio", { name: "Tedarikçiler" });
    suppliers.focus();
    fireEvent.click(suppliers);
    expect(document.activeElement).toBe(suppliers);
    fireEvent.click(screen.getByRole("radio", { name: "Tedarikçiler" }));
    expect(screen.getByText("urunler.xlsx · 1 satır")).toBeTruthy();
    await press("Vazgeç");
    expect(onDone).not.toHaveBeenCalled();
    await press("Sil ve çık");
    expect(onDone.mock.calls).toEqual([["cancelled"]]);
  });

  // Guard: only the first sheet with rows was read, so a program's own export of many records could
  // be imported from its first sheet alone.
  test("should offer every filled sheet, the one that fits the record first (7.10)", async () => {
    const preview = vi.fn(() => ({
      rows: [],
      createCount: 2,
      updateCount: 0,
      errorCount: 0,
    }));
    renderEngine(
      programWith({
        "transfer.import.kinds": KINDS.slice(2),
        "transfer:read-sheet": {
          fileName: "aktarim.xlsx",
          error: null,
          sheets: [
            sheet("Boş", []),
            sheet("Notlar", [["Konu"], ["Bir"]]),
            sheet("Tedarikçiler", [["Ad"], ["Yılmaz"], ["Kaya"]]),
            sheet("Eski", [["Ad"], ["Demir"]]),
          ],
        },
        "party.supplier:import-preview": preview,
      }),
      <ImportPage />
    );
    await settle();
    await press(words.pick);
    expect(screen.getByText("aktarim.xlsx · 2 satır")).toBeTruthy();
    expect(screen.getByText(words.sheetHint("3"))).toBeTruthy();
    const picker = screen.getByRole("combobox", { name: /^Sayfa/ });
    expect(picker.textContent).toContain("Tedarikçiler · 2 satır");
    fireEvent.click(picker);
    fireEvent.click(screen.getByRole("option", { name: "Eski · 1 satır" }));
    expect(screen.getByText("aktarim.xlsx · 1 satır")).toBeTruthy();
    await press("İleri");
    await press("İleri");
    expect(preview).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: "aktarim.xlsx", rows: [["Demir"]] })
    );
  });

  // Guard: a reservation's pick-up in a real date cell reached the engine as its day.
  test("should read a sheet's times, and show a day and a moment as people write them (8.5)", async () => {
    const asked = vi.fn(() => ({
      fileName: "a.xlsx",
      error: null,
      sheets: [
        sheet("S", [
          ["Ad", "Not", "Telefon"],
          ["2030-03-05T14:30:00", "2030-03-05", "14:30:00"],
        ]),
      ],
    }));
    renderEngine(
      programWith({
        "transfer.import.kinds": KINDS.slice(2),
        "transfer:read-sheet": asked,
      }),
      <ImportPage />
    );
    await settle();
    await press(words.pick);
    expect(asked).toHaveBeenCalledWith({ withTime: true });
    await press("İleri");
    expect(screen.getByText("Örnek: 05.03.2030 14:30")).toBeTruthy();
    fireEvent.click(screen.getByRole("combobox", { name: words.column("Ad") }));
    fireEvent.click(screen.getByRole("option", { name: "B · Not" }));
    expect(screen.getByText("Örnek: 05.03.2030")).toBeTruthy();
    fireEvent.click(screen.getByRole("combobox", { name: words.column("Ad") }));
    fireEvent.click(screen.getByRole("option", { name: "C · Telefon" }));
    expect(screen.getByText("Örnek: 14:30")).toBeTruthy();
  });

  test("should say an import was written, and later taken back without touching the next one", async () => {
    const report = {
      rows: [],
      createCount: 1,
      updateCount: 0,
      errorCount: 0,
    };
    const onDone = vi.fn();
    renderEngine(
      programWith({
        "transfer.import.kinds": KINDS.slice(2),
        "transfer:read-sheet": {
          fileName: "tedarikciler.xlsx",
          error: null,
          sheets: [sheet("Sayfa1", [["Ad"], ["Yılmaz"]])],
        },
        "party.supplier:import-preview": report,
        "party.supplier:import-commit": { ok: true, batchId: "b1", report },
        "party.supplier:import-undo": { done: 1, skipped: [] },
      }),
      <ImportPage onDone={onDone} />
    );
    await settle();
    await press(words.pick);
    await press("İleri");
    await press("İleri");
    await press(words.commit);
    expect(onDone.mock.calls).toEqual([["imported"]]);
    // The next file is chosen, then the first import is taken back.
    await press(words.pick);
    await press(words.undo);
    expect(onDone.mock.calls).toEqual([["imported"], ["undone"]]);
    expect(screen.getByText("tedarikciler.xlsx · 1 satır")).toBeTruthy();
  });

  test("should tell the screen opened meanwhile that the import was taken back (8.11)", async () => {
    const report = {
      rows: [],
      createCount: 1,
      updateCount: 0,
      errorCount: 0,
    };
    const read = vi.fn(async () => "kayıt");
    const Records = (): ReactElement => <p>{useLoad(read, []).data}</p>;
    const Screens = (): ReactElement => {
      const [isImporting, setImporting] = useState(true);
      return isImporting ? (
        <ImportPage onDone={() => setImporting(false)} />
      ) : (
        <Records />
      );
    };
    renderEngine(
      programWith({
        "transfer.import.kinds": KINDS.slice(2),
        "transfer:read-sheet": {
          fileName: "tedarikciler.xlsx",
          error: null,
          sheets: [sheet("Sayfa1", [["Ad"], ["Yılmaz"]])],
        },
        "party.supplier:import-preview": report,
        "party.supplier:import-commit": { ok: true, batchId: "b1", report },
        "party.supplier:import-undo": { done: 1, skipped: [] },
      }),
      <Screens />
    );
    await settle();
    await press(words.pick);
    await press("İleri");
    await press("İleri");
    await press(words.commit);
    expect(screen.getByText("kayıt")).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(1);
    await press(words.undo);
    expect(read).toHaveBeenCalledTimes(2);
  });

  test("should not ask what to import when there is one kind, and say when there is none", async () => {
    const one = renderEngine(
      programWith({ "own.kinds": KINDS.slice(0, 1) }),
      <ImportPage channel="own.kinds" />
    );
    await settle();
    expect(screen.queryByText("Ne aktarılacak?")).toBeNull();
    await press("Vazgeç");
    expect(screen.getByRole("button", { name: words.pick })).toBeTruthy();
    one.unmount();
    renderEngine(programWith({ "transfer.import.kinds": [] }), <ImportPage />);
    await settle();
    expect(
      screen.getByText("Bu programda dosyadan aktarılacak kayıt yok.")
    ).toBeTruthy();
  });
});

describe("ExportSettings", () => {
  const setup = (answer: unknown, kinds?: readonly string[]) => {
    const program = programWith({ "transfer:export-excel": answer });
    renderEngine(
      program,
      <ReadOnlyProvider notice={{ message: "Süre doldu.", tooltip: "Kapalı" }}>
        <ExportSettings {...(kinds === undefined ? {} : { kinds })} />
      </ReadOnlyProvider>
    );
    return program;
  };

  test("should save every record in one file, also while the program is read-only", async () => {
    const program = setup({ fileName: "kayitlar.xlsx", error: null });
    expect(await violationsInBothThemes()).toEqual([]);
    await press(EXPORT_TEXTS.start);
    expect(program.inputs("transfer:export-excel")).toEqual([{}]);
    expect(screen.getByText(EXPORT_TEXTS.done)).toBeTruthy();
    expect(screen.getByText("kayitlar.xlsx")).toBeTruthy();
  });

  test("should write the records named and say nothing when the dialog is closed", async () => {
    const program = setup({ fileName: null, error: null }, ["product"]);
    await press(EXPORT_TEXTS.start);
    expect(program.inputs("transfer:export-excel")).toEqual([
      { kinds: ["product"] },
    ]);
    expect(screen.queryByText(EXPORT_TEXTS.done)).toBeNull();
    expect(screen.queryByText(EXPORT_TEXTS.failed)).toBeNull();
  });

  test("should say why no file was written", async () => {
    setup({ fileName: null, error: "Disk dolu." });
    await press(EXPORT_TEXTS.start);
    expect(screen.getByText(EXPORT_TEXTS.failed)).toBeTruthy();
    expect(screen.getByText("Disk dolu.")).toBeTruthy();
  });

  test("should not show a fault's own words", async () => {
    setup(() => {
      throw new Error("ENOENT");
    });
    await press(EXPORT_TEXTS.start);
    expect(screen.getByText(EXPORT_TEXTS.failed)).toBeTruthy();
    expect(screen.queryByText(/ENOENT/)).toBeNull();
  });
});
