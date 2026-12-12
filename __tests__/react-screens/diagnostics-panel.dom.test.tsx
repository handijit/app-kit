import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { DiagnosticsPanel } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const create = (): HTMLButtonElement =>
  screen.getByRole<HTMLButtonElement>("button", {
    name: "Tanılama paketi oluştur",
  });

const clickCreate = async (): Promise<void> => {
  await act(async () => {
    fireEvent.click(create());
    await Promise.resolve();
  });
};

describe("DiagnosticsPanel", () => {
  test("should say what the bundle holds and what it never does", () => {
    renderUi(<DiagnosticsPanel onCreate={() => Promise.resolve(null)} />);
    const panel = screen.getByRole("region", { name: "Tanılama paketi" });
    const lists = within(panel).getAllByRole("list");
    expect(lists.map((list) => list.childElementCount)).toEqual([4, 3]);
    expect(
      within(panel).getByRole("heading", { level: 4, name: "Pakette olanlar" })
        .tagName
    ).toBe("H4");
    expect(lists[1]?.textContent).toContain("Kayıtlarınız ve veri dosyası");
  });

  test("should say where the bundle went", async () => {
    let finish: (where: string | null) => void = () => undefined;
    const onCreate = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          finish = resolve;
        })
    );
    renderUi(<DiagnosticsPanel onCreate={onCreate} />);
    await clickCreate();
    expect(create().disabled).toBe(true);
    await act(async () => {
      finish("/Users/ayse/Desktop/tanilama.zip");
      await Promise.resolve();
    });
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(create().disabled).toBe(false);
    expect(screen.getByRole("status").textContent).toBe(
      "Tanılama paketi kaydedildi: /Users/ayse/Desktop/tanilama.zip"
    );
  });

  test("should say nothing when the user cancelled", async () => {
    renderUi(<DiagnosticsPanel onCreate={() => Promise.resolve(null)} />);
    await clickCreate();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(create().disabled).toBe(false);
  });

  test("should say why the bundle could not be made, and drop it on the next try", async () => {
    const onCreate = vi
      .fn<() => Promise<string | null>>()
      .mockRejectedValueOnce(new Error("Diskte yer kalmadı."))
      .mockRejectedValueOnce(new Error("EACCES: permission denied"))
      .mockResolvedValueOnce(null);
    renderUi(<DiagnosticsPanel onCreate={onCreate} />);
    await clickCreate();
    const text = (): string | null =>
      screen.queryByText(/^Tanılama paketi[:;]/)?.textContent ?? null;
    expect(text()).toBe("Tanılama paketi: Diskte yer kalmadı.");
    await clickCreate();
    expect(text()).toBe(
      "Tanılama paketi; kayıtlarınız değişmedi. Yeniden deneyin; sürerse programı kapatıp açın."
    );
    await clickCreate();
    expect(text()).toBeNull();
  });

  test.each([
    ["at rest", async (): Promise<void> => undefined],
    ["after a bundle", clickCreate],
  ])("should pass axe in both themes %s", async (_, step) => {
    renderUi(
      <main>
        <DiagnosticsPanel onCreate={() => Promise.resolve("/tmp/a.zip")} />
      </main>
    );
    await step();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should pass axe in both themes after a failure", async () => {
    renderUi(
      <main>
        <DiagnosticsPanel
          onCreate={() => Promise.reject(new Error("Diskte yer kalmadı."))}
        />
      </main>
    );
    await clickCreate();
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
