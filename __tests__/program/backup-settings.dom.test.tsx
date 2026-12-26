import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { BACKUP_TEXTS as T, BackupSettings } from "../../lib/program-react";

const SETTINGS = {
  autoEnabled: true,
  keepAuto: 14,
  extraFolder: null as string | null,
  lastAutoAt: null,
  extraFolderError: null,
};
const ENTRIES = [
  {
    fileName: "a.zip",
    kind: "automatic",
    size: 4_620,
    createdAt: Date.UTC(2026, 11, 14, 9),
  },
  {
    fileName: "b.zip",
    kind: "manual",
    size: 3_400_000,
    createdAt: Date.UTC(2026, 11, 13, 9),
  },
];

const bridgeWith = (fail: ReadonlySet<string> = new Set()) => {
  const calls: [string, unknown][] = [];
  const invoke = vi.fn(async (channel: string, input?: unknown) => {
    calls.push([channel, input]);
    if (fail.has(channel)) throw new Error(channel);
    if (channel === "backup:list") return ENTRIES;
    if (channel === "backup:choose-folder")
      return { ...SETTINGS, extraFolder: "/Volumes/USB" };
    return SETTINGS;
  });
  return { bridge: { invoke }, calls };
};

describe("BackupSettings", () => {
  test("should list the backups and take, choose, switch and restore", async () => {
    const { bridge, calls } = bridgeWith();
    render(<BackupSettings bridge={bridge} />);
    expect(await screen.findByText("Otomatik")).toBeTruthy();
    expect(screen.getByText("5 KB")).toBeTruthy();
    expect(screen.getByText("3,2 MB")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Şimdi yedek al" }));
    expect(await screen.findByText("Yedek alındı.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "İkinci klasörü seç" }));
    await waitFor(() =>
      expect(
        calls.some(([channel]) => channel === "backup:choose-folder")
      ).toBe(true)
    );
    fireEvent.click(screen.getByRole("switch", { name: /Otomatik yedek al/ }));
    await waitFor(() =>
      expect(calls).toContainEqual([
        "backup:save-settings",
        { autoEnabled: false },
      ])
    );
    fireEvent.click(
      screen.getAllByRole("button", { name: "Geri yükle" })[0] as HTMLElement
    );
    const dialog = await screen
      .findByRole("alertdialog")
      .catch(() => screen.findByRole("dialog"));
    fireEvent.click(
      [...dialog.querySelectorAll("button")].find(
        (node) => node.textContent === "Geri yükle"
      ) as HTMLElement
    );
    await waitFor(() =>
      expect(calls).toContainEqual(["backup:restore", { fileName: "a.zip" }])
    );
  });

  test("should wait for the folder's dialog on its own button and take no backup meanwhile", async () => {
    let chosen: () => void = () => undefined;
    const { bridge, calls } = bridgeWith();
    render(
      <BackupSettings
        bridge={{
          invoke: async (channel, input) => {
            const answer = await bridge.invoke(channel, input);
            if (channel === "backup:choose-folder")
              await new Promise<void>((resolve) => {
                chosen = resolve;
              });
            return answer;
          },
        }}
      />
    );
    const named = async (name: string) =>
      (await screen.findByRole("button", { name })) as HTMLButtonElement;
    const folder = await named("İkinci klasörü seç");
    const take = await named("Şimdi yedek al");
    fireEvent.click(folder);
    fireEvent.click(folder);
    fireEvent.click(take);
    await waitFor(() => expect(folder.getAttribute("aria-busy")).toBe("true"));
    expect(take.getAttribute("aria-busy")).not.toBe("true");
    expect(take.disabled).toBe(true);
    chosen();
    expect(await screen.findByText("Kaydedildi.")).toBeTruthy();
    expect(
      calls.filter(([channel]) =>
        ["backup:choose-folder", "backup:create"].includes(channel)
      )
    ).toHaveLength(1);
  });

  test("should close the restore question without restoring", async () => {
    const { bridge, calls } = bridgeWith();
    render(<BackupSettings bridge={bridge} />);
    fireEvent.click(
      (
        await screen.findAllByRole("button", { name: "Geri yükle" })
      )[0] as HTMLElement
    );
    const dialog = await screen
      .findByRole("alertdialog")
      .catch(() => screen.findByRole("dialog"));
    // Its cancel button: the first of the dialog's buttons that does not restore.
    const cancel = [...dialog.querySelectorAll("button")].filter(
      (node) => node.textContent !== "Geri yükle"
    );
    fireEvent.click(cancel.at(-1) as HTMLElement);
    await new Promise((done) => setTimeout(done, 50));
    expect(calls.some(([channel]) => channel === "backup:restore")).toBe(false);
  });

  test("should say when the backups cannot be read or a step fails", async () => {
    render(
      <BackupSettings
        bridge={bridgeWith(new Set(["backup:settings"])).bridge}
      />
    );
    expect(await screen.findByText(/Yedek bilgileri okunamadı/)).toBeTruthy();
    const failing = bridgeWith(new Set(["backup:create"]));
    render(<BackupSettings bridge={failing.bridge} />);
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Şimdi yedek al",
      })[1] as HTMLElement
    );
    expect(await screen.findByText(/İşlem yapılamadı/)).toBeTruthy();
  });

  const bridgeOf = (answers: Record<string, unknown>) => ({
    invoke: vi.fn(async (channel: string) => {
      const answer = {
        "backup:list": ENTRIES,
        "backup:settings": SETTINGS,
        ...answers,
      }[channel];
      if (answer instanceof Error) throw answer;
      return answer;
    }),
  });
  const press = async (name: string): Promise<void> => {
    fireEvent.click(await screen.findByRole("button", { name }));
  };

  // 7.6: a plain program had no way back from a USB drive.
  test("should restore a file the user picks and say why another is refused", async () => {
    const answers: Record<string, unknown> = {
      "backup:restore": {
        restored: false,
        refusal: { code: "WRONG_PROGRAM", message: "Başka programın yedeği." },
      },
    };
    const invoke = vi.fn((channel: string) =>
      bridgeOf(answers).invoke(channel)
    );
    render(<BackupSettings bridge={{ invoke }} />);
    const pick = async (): Promise<void> => {
      await press(T.chooseBackup);
      await press(T.chooseConfirm);
    };
    await pick();
    expect(await screen.findByText("Başka programın yedeği.")).toBeTruthy();
    answers["backup:restore"] = { restored: true };
    await pick();
    expect(await screen.findByText(T.restored)).toBeTruthy();
    expect(screen.queryByText("Başka programın yedeği.")).toBeNull();
    answers["backup:restore"] = { restored: true, missing: ["a.pdf"] };
    await pick();
    expect(await screen.findByText(T.restoredMissing(["a.pdf"]))).toBeTruthy();
    expect(screen.queryByText(T.restored)).toBeNull();
    expect(invoke).toHaveBeenCalledWith("backup:restore", {});
  });

  test("should not call a backup done while it lacks files, and say what the second folder lacks", async () => {
    const missing = ["1.pdf", "2.pdf", "3.pdf", "4.pdf", "5.pdf", "6.pdf"];
    render(
      <BackupSettings
        bridge={bridgeOf({
          "backup:create": { ...ENTRIES[0], missing },
          "backup:settings": {
            ...SETTINGS,
            missing,
            extraFolderError: "İkinci klasöre yazılamadı.",
          },
        })}
      />
    );
    const warning = await screen.findByText(
      /1\.pdf, 2\.pdf, 3\.pdf, 4\.pdf, 5\.pdf ve 1 dosya daha/
    );
    expect(warning.textContent).toBe(T.backupMissing(missing));
    expect(screen.getByText("İkinci klasöre yazılamadı.")).toBeTruthy();
    await press("Şimdi yedek al");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Şimdi yedek al" })
      ).toHaveProperty("disabled", false)
    );
    expect(screen.queryByText("Yedek alındı.")).toBeNull();
  });

  test("should say why a backup was not taken", async () => {
    render(
      <BackupSettings
        bridge={bridgeOf({
          "backup:create": {
            ok: false,
            code: "DISK_FULL",
            message: "Hedef diskte yer kalmadı.",
          },
        })}
      />
    );
    await press("Şimdi yedek al");
    expect(await screen.findByText("Hedef diskte yer kalmadı.")).toBeTruthy();
  });
});
