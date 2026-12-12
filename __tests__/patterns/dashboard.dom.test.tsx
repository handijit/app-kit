import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { Dashboard, DASHBOARD_KEYS } from "../../lib/react";
import type { DashboardProps, DashboardTile } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const tile = (
  id: string,
  title: string,
  extra: Partial<DashboardTile> = {}
): DashboardTile => ({
  id,
  title,
  render: () => <p>{`${title} içeriği`}</p>,
  ...extra,
});

const renderDashboard = (
  props: Partial<DashboardProps> = {}
): ReturnType<typeof renderPattern> =>
  renderPattern(
    <Dashboard
      tiles={[
        tile("sales", "Satışlar", { span: 2 }),
        tile("stock", "Stok"),
        tile("due", "Vadesi geçen"),
        tile("tasks", "Bugünün işleri"),
      ]}
      {...props}
    />
  );

const boxes = (): HTMLElement[] => screen.getAllByRole("article");

/** Lays the boxes out two per row (jsdom does no layout). */
const twoPerRow = (): void => {
  boxes().forEach((box, index) => {
    Object.defineProperty(box, "offsetTop", {
      configurable: true,
      value: Math.floor(index / 2) * 100,
    });
  });
};

describe("Dashboard", () => {
  test("should draw its boxes in a named grid", async () => {
    renderDashboard({ testId: "pano", columns: 3 });
    const region = screen.getByTestId("pano");
    expect(region.getAttribute("aria-label")).toBe("Pano");
    expect(region.querySelector(".hd-dashboard__grid--3")).not.toBeNull();
    expect(boxes().map((box) => box.className)).toEqual([
      "hd-dashboard__tile hd-dashboard__tile--span-2",
      "hd-dashboard__tile hd-dashboard__tile--span-1",
      "hd-dashboard__tile hd-dashboard__tile--span-1",
      "hd-dashboard__tile hd-dashboard__tile--span-1",
    ]);
    expect(screen.getByRole("article", { name: "Stok" }).textContent).toBe(
      "StokStok içeriği"
    );
    expect(screen.queryByRole("button", { name: "Yenile (F5)" })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should document its keys", () => {
    expect(DASHBOARD_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["dashboard.move", "ArrowRight"],
      ["dashboard.open", "Enter"],
      ["dashboard.refresh", "F5"],
    ]);
  });

  test.each([
    ["ArrowRight", 1, 2],
    ["ArrowLeft", 1, 0],
    ["ArrowDown", 1, 3],
    ["ArrowUp", 3, 1],
    ["Home", 2, 0],
    ["End", 0, 3],
    ["ArrowRight", 3, 3],
    ["ArrowLeft", 0, 0],
    ["ArrowDown", 2, 3],
    ["ArrowUp", 1, 0],
  ])("should move with %s from box %i to box %i", (key, from, to) => {
    renderDashboard();
    twoPerRow();
    const start = boxes()[from] as HTMLElement;
    start.focus();
    fireEvent.keyDown(start, { key });
    expect(document.activeElement).toBe(boxes()[to]);
  });

  test("should move down a whole row when every box is in one row", () => {
    renderDashboard();
    const first = boxes()[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(boxes()[3]);
  });

  test("should open the list behind a box with Enter or its title", async () => {
    const onOpen = vi.fn();
    renderDashboard({
      tiles: [tile("sales", "Satışlar", { onOpen }), tile("stock", "Stok")],
    });
    const [sales, stock] = boxes() as [HTMLElement, HTMLElement];
    fireEvent.keyDown(sales, { key: "Enter" });
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Satışlar" }));
    expect(onOpen).toHaveBeenCalledTimes(2);
    // A box without a list takes no Enter.
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    stock.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should leave the keys of a box's own controls to them", () => {
    renderDashboard({
      tiles: [
        tile("sales", "Satışlar", {
          action: <button type="button">Ayarlar</button>,
        }),
        tile("stock", "Stok"),
      ],
    });
    const action = screen.getByRole("button", { name: "Ayarlar" });
    action.focus();
    fireEvent.keyDown(action, { key: "ArrowRight" });
    expect(document.activeElement).toBe(action);
    fireEvent.keyDown(boxes()[0] as HTMLElement, { key: "a" });
    expect(document.activeElement).toBe(action);
  });

  test("should read every box again with F5 and its button", () => {
    const onRefresh = vi.fn();
    renderDashboard({ onRefresh, label: "Günün özeti" });
    expect(screen.getByRole("region", { name: "Günün özeti" }).tagName).toBe(
      "SECTION"
    );
    fireEvent.keyDown(boxes()[1] as HTMLElement, { key: "F5" });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Yenile (F5)" }));
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  test("should leave F5 alone without a refresh", () => {
    renderDashboard();
    const event = new KeyboardEvent("keydown", {
      key: "F5",
      bubbles: true,
      cancelable: true,
    });
    (boxes()[0] as HTMLElement).dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  test("should give each box its own four states", async () => {
    const onRetry = vi.fn();
    renderDashboard({
      tiles: [
        tile("sales", "Satışlar", { isLoading: true }),
        tile("stock", "Stok", { error: "Rapor okunamadı", onRetry }),
        tile("due", "Vadesi geçen", {
          isEmpty: true,
          empty: { title: "Vadesi geçen yok" },
        }),
        tile("tasks", "Bugünün işleri"),
      ],
    });
    const [sales, stock, due, tasks] = boxes() as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ];
    expect(sales.getAttribute("aria-busy")).toBe("true");
    expect(
      sales.querySelector(".hd-pattern-state--loading")?.children
    ).toHaveLength(4);
    expect(stock.getAttribute("aria-busy")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(due.textContent).toBe("Vadesi geçenVadesi geçen yok");
    expect(tasks.textContent).toBe("Bugünün işleriBugünün işleri içeriği");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw its own loading, failed and empty states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderDashboard({ isLoading: true });
    expect(screen.queryByRole("article")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Dashboard tiles={[]} error="Pano okunamadı" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Dashboard tiles={[]} empty={{ title: "Kutu seçilmedi" }} />);
    expect(screen.getByText("Kutu seçilmedi").textContent).toBe(
      "Kutu seçilmedi"
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
