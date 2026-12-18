import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test } from "vitest";

import type { Navigation } from "../../lib/react";
import { AppKitProvider, NavigationProvider, Page } from "../../lib/react";
import { useNavigation } from "../../lib/react/navigation/navigation";
import { violationsInBothThemes } from "../support/dom";
import { renderInMain } from "./support";

type Route = { view: string };

/** Renders `children` inside a navigation and hands its current value out. */
const withNavigation = (children: ReactNode) => {
  const seen: { current: Navigation<Route> | null } = { current: null };
  const Spy = () => {
    seen.current = useNavigation<Route>();
    return null;
  };
  renderInMain(
    <NavigationProvider initial={{ view: "list" }}>
      <Spy />
      {children}
    </NavigationProvider>
  );
  return seen;
};

describe("Page", () => {
  test("should draw only the title and the body by default", async () => {
    renderInMain(
      <Page title="Ürünler">
        <p>liste</p>
      </Page>
    );
    const section = document.querySelector("section");
    expect(section?.className).toBe("hd-page hd-page--fill");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Ürünler"
    );
    expect(screen.getByText("liste").parentElement?.className).toBe(
      "hd-page__body"
    );
    expect(document.querySelector(".hd-page__subtitle")).toBeNull();
    expect(document.querySelector(".hd-page__actions")).toBeNull();
    expect(document.querySelector(".hd-page__toolbar")).toBeNull();
    expect(document.querySelector("footer")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw the subtitle, actions, toolbar and footer it is given", async () => {
    renderInMain(
      <Page
        title="Fatura"
        subtitle="Taslak"
        actions={<button type="button">Kaydet</button>}
        toolbar={<input aria-label="Ara" />}
        footer={<span>Toplam 10 ₺</span>}
        layout="scroll"
        testId="invoice"
      >
        <p>satırlar</p>
      </Page>
    );
    const section = screen.getByTestId("invoice");
    expect(section.className).toBe("hd-page hd-page--scroll");
    expect(screen.getByText("Taslak").className).toBe("hd-page__subtitle");
    expect(
      screen.getByRole("button", { name: "Kaydet" }).parentElement?.className
    ).toBe("hd-page__actions");
    expect(
      screen.getByRole("textbox", { name: "Ara" }).parentElement?.className
    ).toBe("hd-page__toolbar");
    expect(document.querySelector("footer")?.textContent).toBe("Toplam 10 ₺");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw no back arrow outside a navigation", () => {
    renderInMain(
      <Page title="Detay">
        <p>kayıt</p>
      </Page>
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("6.0 (S1): every page has Back, the history's, disabled on the first screen", async () => {
    const navigation = withNavigation(
      <Page title="Liste">
        <p>kayıtlar</p>
      </Page>
    );
    const first = screen.getByRole("button", { name: "Geri" });
    expect((first as HTMLButtonElement).disabled).toBe(true);
    act(() => {
      navigation.current?.navigate({ view: "detail" });
    });
    const back = screen.getByRole("button", { name: "Geri" });
    expect((back as HTMLButtonElement).disabled).toBe(false);
    expect(back.getAttribute("title")).toBe("Geri (Alt+←)");
    expect(back.getAttribute("data-qa-back")).toBe("history");
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(back);
    expect(navigation.current?.route).toEqual({ view: "list" });
    expect(
      (screen.getByRole("button", { name: "Geri" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  test("should name the back arrow with the provider's labels", () => {
    const navigation = withNavigation(
      <AppKitProvider labels={{ page: { back: "Back", backHint: "Back" } }}>
        <Page title="Detail">
          <p>record</p>
        </Page>
      </AppKitProvider>
    );
    act(() => {
      navigation.current?.navigate({ view: "detail" });
    });
    expect(screen.getByRole("button", { name: "Back" }).title).toBe("Back");
  });
});
