import { fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { FormDialog, UiProvider } from "@handijitcom/ui";
import { describe, expect, test, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";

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

describe("the shell's crumb on a record page", () => {
  test("reads the list's name and the record's reference, and loses them on leaving", () => {
    const toList = vi.fn();
    const shell = (page: ReactNode): ReactElement => (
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
            {page}
          </AppShell>
        </NavigationProvider>
      </AppKitProvider>
    );
    const { rerender } = render(
      shell(
        <RecordPage
          title="34 ABC 123 · Ahmet Yılmaz"
          reference="IE-1042"
          back={{ label: "İş emirleri", onClick: toList }}
          tabs={[{ id: "s", label: "Özet", content: <p>özet</p> }]}
        />
      )
    );

    const crumb = document.querySelector(".hd-shell-bar__crumb");
    expect(crumb?.textContent).toContain("İş emirleri");
    expect(crumb?.textContent).toContain("IE-1042");
    // 6.0: no arrow in the crumb; Back is the shell's own button (the history).
    expect(crumb?.querySelector("svg")).toBeNull();
    const back = document.querySelector<HTMLButtonElement>(
      '.hd-shell-bar [data-qa-back="history"]'
    );
    expect(back?.getAttribute("aria-label")).toBe("Geri");
    expect(back?.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "İş emirleri" }));
    expect(toList).toHaveBeenCalledTimes(1);
    expect(
      screen
        .getByRole("link", { name: "İş emirleri" })
        .getAttribute("aria-current")
    ).toBe("page");

    rerender(shell(<p>liste</p>));
    expect(document.querySelector(".hd-shell-bar__crumb")).toBeNull();
  });

  test("a record page outside the shell names the record as the page's heading", () => {
    render(
      <RecordPage
        title="Kayıt"
        back={{ label: "Liste", onClick: () => undefined }}
        tabs={[{ id: "s", label: "Özet", content: <p>özet</p> }]}
      />
    );

    expect(screen.getByRole("heading", { name: "Kayıt" })).toBeTruthy();
    expect(document.querySelector(".hd-shell-bar__crumb")).toBeNull();
  });
});

describe("one selection look", () => {
  test("the settings list raises its section as the canvas draws it", () => {
    const css = readFileSync("lib/react/styles.css", "utf8");
    const rule =
      /\.hd-settings__nav-item\[aria-current="page"\],[^{]*\{([^}]*)\}/.exec(
        css
      )?.[1] ?? "";

    // The canvas: the chosen section is a raised card on the inset list, in the primary's text.
    expect(rule).toContain("var(--hd-bg-surface)");
    expect(rule).toContain("var(--hd-shadow-1)");
    expect(rule).toContain("var(--hd-primary-text)");
    // The light page is white like the surface: the chosen section keeps its hairline.
    expect(rule).toContain("border-color: var(--hd-border)");
    const hover =
      /\.hd-settings__nav-item:hover \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(hover).not.toContain("var(--hd-bg-surface)");
  });
});
