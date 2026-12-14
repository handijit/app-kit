import { fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { FormDialog, UiProvider } from "@handijitcom/ui";
import { describe, expect, test, vi } from "vitest";

import {
  APP_KIT_UI_LABELS,
  AppKitProvider,
  AppShell,
  NavigationProvider,
  RecordPage,
  layerUiLabels,
} from "../../lib/react";

/* W2's screenshot findings on the 1.8 templates, each held by a guard. */

type Route = { view: string };

describe("ui's words under AppKitProvider", () => {
  test("a FormDialog's cancel is named without a UiProvider of the program's", () => {
    render(
      <AppKitProvider>
        <FormDialog
          isOpen
          onClose={vi.fn()}
          title="Müşteri ekle"
          submitLabel="Kaydet"
          onSubmit={vi.fn()}
        >
          <p>alanlar</p>
        </FormDialog>
      </AppKitProvider>
    );

    expect(screen.getByRole("button", { name: "Vazgeç" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Kapat" })).toBeTruthy();
  });

  test("an outer UiProvider's words and the program's uiLabels win, group by group", () => {
    render(
      <UiProvider labels={{ cancel: "İptal", appShell: { more: "Fazlası" } }}>
        <AppKitProvider uiLabels={{ close: "Pencereyi kapat" }}>
          <FormDialog
            isOpen
            onClose={vi.fn()}
            title="T"
            submitLabel="Kaydet"
            onSubmit={vi.fn()}
          >
            <p>alanlar</p>
          </FormDialog>
        </AppKitProvider>
      </UiProvider>
    );

    expect(screen.getByRole("button", { name: "İptal" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Pencereyi kapat" })
    ).toBeTruthy();
    const layered = layerUiLabels(
      APP_KIT_UI_LABELS,
      { appShell: { more: "Fazlası" } },
      undefined
    );
    expect(layered.appShell?.more).toBe("Fazlası");
    expect(layered.appShell?.navigation).toBe("Bölümler");
    expect(APP_KIT_UI_LABELS.appShell?.badge?.(3)).toBe("3 bekleyen");
    expect(APP_KIT_UI_LABELS.tour?.progress?.(2, 5)).toBe("2 / 5");
  });
});

describe("the shell's title on a record page", () => {
  test("reads the list's name and the record's identity, and loses the record on leaving", () => {
    const { rerender } = render(
      <AppKitProvider>
        <NavigationProvider<Route> initial={{ view: "record" }}>
          <AppShell<Route>
            brand={{ name: "Oto Servis" }}
            items={[
              {
                id: "orders",
                label: "İş emirleri",
                route: { view: "orders" },
                matches: ["record"],
              },
            ]}
            toasts={false}
          >
            <RecordPage
              title="34 ABC 123 · Ahmet Yılmaz"
              tabs={[{ id: "s", label: "Özet", content: <p>özet</p> }]}
            />
          </AppShell>
        </NavigationProvider>
      </AppKitProvider>
    );

    expect(document.querySelector(".hd-app-shell__title")?.textContent).toBe(
      "İş emirleri / 34 ABC 123 · Ahmet Yılmaz"
    );
    rerender(
      <AppKitProvider>
        <NavigationProvider<Route> initial={{ view: "record" }}>
          <AppShell<Route>
            brand={{ name: "Oto Servis" }}
            items={[
              {
                id: "orders",
                label: "İş emirleri",
                route: { view: "orders" },
                matches: ["record"],
              },
            ]}
            toasts={false}
          >
            <p>liste</p>
          </AppShell>
        </NavigationProvider>
      </AppKitProvider>
    );
    expect(document.querySelector(".hd-app-shell__title")?.textContent).toBe(
      "İş emirleri"
    );
    fireEvent.click(screen.getByRole("link", { name: "İş emirleri" }));
  });

  test("a record page outside the shell draws without a trail", () => {
    render(
      <RecordPage
        title="Kayıt"
        tabs={[{ id: "s", label: "Özet", content: <p>özet</p> }]}
      />
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Kayıt" })
    ).toBeTruthy();
  });
});

describe("one selection look", () => {
  test("the settings list marks its section as the sidebar marks its item", () => {
    const css = readFileSync("lib/react/styles.css", "utf8");
    const rule =
      /\.hd-settings__nav-item\[aria-current="page"\],[^{]*\{([^}]*)\}/.exec(
        css
      )?.[1] ?? "";
    const bar =
      /\.hd-settings__nav-item\[aria-current="page"\]::after\s*\{([^}]*)\}/.exec(
        css
      )?.[1] ?? "";

    expect(rule).toContain("var(--hd-primary-soft-hover)");
    expect(rule).toContain("var(--hd-primary-text)");
    expect(bar).toContain("width: 2px");
    expect(bar).toContain("var(--hd-primary)");
  });
});
