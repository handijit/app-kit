import { renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test } from "vitest";

import { createTextsContext } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderInMain } from "./support";

const DEFAULTS = {
  title: "Cari hesaplar",
  list: { empty: "Kayıt yok", rows: (count: number) => `${count} kayıt` },
};

describe("createTextsContext", () => {
  test("should give the defaults without a provider", () => {
    const { useTexts } = createTextsContext(DEFAULTS);
    const { result } = renderHook(() => useTexts());
    expect(result.current).toBe(DEFAULTS);
  });

  test("should name the context and the provider after the default name", () => {
    const { TextsProvider, Context } = createTextsContext(DEFAULTS);
    expect(Context.displayName).toBe("Texts");
    expect(TextsProvider.displayName).toBe("TextsProvider");
  });

  test("should name the context and the provider after a given name", () => {
    const { TextsProvider, Context } = createTextsContext(DEFAULTS, {
      name: "CariTexts",
    });
    expect(Context.displayName).toBe("CariTexts");
    expect(TextsProvider.displayName).toBe("CariTextsProvider");
  });

  test("should give the defaults through a provider without texts", () => {
    const { TextsProvider, useTexts } = createTextsContext(DEFAULTS);
    const { result } = renderHook(() => useTexts(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <TextsProvider>{children}</TextsProvider>
      ),
    });
    expect(result.current).toBe(DEFAULTS);
  });

  test("should lay a provider's texts over the provider above it", () => {
    const { TextsProvider, useTexts } = createTextsContext(DEFAULTS);
    const outer = { title: "Müşteriler", list: { empty: "Müşteri yok" } };
    const inner = { list: { empty: "Bu filtrede müşteri yok" } };
    const { result } = renderHook(() => useTexts(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <TextsProvider texts={outer}>
          <TextsProvider texts={inner}>{children}</TextsProvider>
        </TextsProvider>
      ),
    });
    expect(result.current.title).toBe("Müşteriler");
    expect(result.current.list.empty).toBe("Bu filtrede müşteri yok");
    expect(result.current.list.rows(3)).toBe("3 kayıt");
  });

  test("should render the screens below it without violations", async () => {
    const { TextsProvider, useTexts } = createTextsContext(DEFAULTS);
    const Title = () => <h1>{useTexts().title}</h1>;
    renderInMain(
      <TextsProvider texts={{ title: "Tedarikçiler" }}>
        <Title />
      </TextsProvider>
    );
    expect(screen.getByRole("heading").textContent).toBe("Tedarikçiler");
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
