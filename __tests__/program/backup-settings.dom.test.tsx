import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { BackupSettings } from "../../lib/program-react";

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
});
