import { AppliedFilters } from "@handijitcom/ui";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { AppKitProvider } from "../../lib/react";

test("should name a list's applied filters in Turkish without the program's words", () => {
  render(
    <AppKitProvider>
      <AppliedFilters
        extraCount={2}
        filters={[
          { key: "a", group: "Durum", label: "Açık", onRemove: vi.fn() },
          { key: "b", group: "", label: "Geciken", onRemove: vi.fn() },
        ]}
        onClearAll={vi.fn()}
      />
    </AppKitProvider>
  );
  expect(
    screen.getByRole("button", { name: /Durum: Açık süzgecini kaldır/ })
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: /Geciken süzgecini kaldır/ })
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Süzgeçleri temizle" })
  ).toBeTruthy();
  expect(screen.getByText("+2 süzgeç daha")).toBeTruthy();
});
