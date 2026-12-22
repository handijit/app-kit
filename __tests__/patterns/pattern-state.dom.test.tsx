import { EmptyState } from "@handijitcom/ui";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { AppKitProvider, PatternState } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const FAILED = "Yüklenemedi; kayıtlarınız yerinde. Yeniden deneyin.";

describe("PatternState", () => {
  test("should show the content when nothing else is going on", async () => {
    renderPattern(
      <PatternState>
        <p>içerik</p>
      </PatternState>
    );
    expect(screen.getByText("içerik").tagName).toBe("P");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should show six skeleton rows and a busy region while loading", async () => {
    const { container } = renderPattern(
      <PatternState isLoading>
        <p>içerik</p>
      </PatternState>
    );
    const region = container.querySelector(".hd-pattern-state--loading");
    expect(region?.getAttribute("aria-busy")).toBe("true");
    expect(region?.querySelector(".hd-visually-hidden")?.textContent).toBe(
      "Yükleniyor"
    );
    expect(region?.children).toHaveLength(7);
    expect(screen.queryByText("içerik")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw as many skeleton rows as asked", () => {
    const { container } = renderPattern(
      <PatternState isLoading skeletonRows={2}>
        <p>içerik</p>
      </PatternState>
    );
    expect(
      container.querySelector(".hd-pattern-state--loading")?.children
    ).toHaveLength(3);
  });

  test("should say why it failed and retry, winning over loading", async () => {
    const onRetry = vi.fn();
    renderPattern(
      <PatternState isLoading error="Bağlantı koptu" onRetry={onRetry}>
        <p>içerik</p>
      </PatternState>
    );
    // 1.8: the screen's sentence alone, never joined to the kit's.
    expect(screen.getByRole("alert").textContent).toBe(
      "Bağlantı koptuYeniden dene"
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should not repeat an empty reason or the failure sentence itself", () => {
    const { rerender } = renderPattern(
      <PatternState error="">
        <p>içerik</p>
      </PatternState>
    );
    expect(screen.getByRole("alert").textContent).toBe(FAILED);
    rerender(
      <PatternState error={FAILED}>
        <p>içerik</p>
      </PatternState>
    );
    expect(screen.getByRole("alert").textContent).toBe(FAILED);
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("should retry with the provider's reload when the pattern has none", () => {
    const reloadAll = vi.fn();
    renderPattern(
      <AppKitProvider reloadAll={reloadAll}>
        <PatternState error="x">
          <p>içerik</p>
        </PatternState>
      </AppKitProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(reloadAll).toHaveBeenCalledTimes(1);
  });

  test("should show its empty state with the way on", async () => {
    renderPattern(
      <PatternState
        isEmpty
        empty={{
          title: "Öğrenci yok",
          description: "İlk öğrenciyi ekleyin.",
          action: <button type="button">Yeni</button>,
        }}
      >
        <p>içerik</p>
      </PatternState>
    );
    expect(screen.getByText("Öğrenci yok").textContent).toBe("Öğrenci yok");
    expect(screen.getByText("İlk öğrenciyi ekleyin.").textContent).toBe(
      "İlk öğrenciyi ekleyin."
    );
    expect(screen.getByRole("button", { name: "Yeni" }).textContent).toBe(
      "Yeni"
    );
    expect(screen.queryByText("içerik")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should name an empty state without content 'Kayıt yok'", () => {
    renderPattern(
      <PatternState isEmpty>
        <p>içerik</p>
      </PatternState>
    );
    expect(screen.getByText("Kayıt yok").textContent).toBe("Kayıt yok");
  });

  test("should skip no heading level right under the page's h1, nor should ui's own", async () => {
    const { container } = renderPattern(
      <>
        <h1>Öğrenciler</h1>
        <EmptyState title="Öğrenci yok" />
        <PatternState isEmpty empty={{ title: "Ders yok" }}>
          <p>içerik</p>
        </PatternState>
      </>
    );
    expect(screen.getByText("Ders yok").textContent).toBe("Ders yok");
    expect(container.querySelectorAll("h1, h2, h3, h4, h5, h6")).toHaveLength(
      1
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
