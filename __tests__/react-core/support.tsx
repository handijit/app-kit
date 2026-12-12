import { UiProvider } from "@handijitcom/ui";
import { render } from "@testing-library/react";
import type { RenderOptions, RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

/** The words of ui's own controls a program gives once, on its provider. */
const UI_LABELS = {
  close: "Kapat",
  cancel: "Vazgeç",
  submit: "Kaydet",
  loading: "Yükleniyor",
};

/**
 * The program's frame around a screen: ui's provider with Turkish labels, and the main
 * landmark every screen is drawn inside.
 */
const Main = ({ children }: { children: ReactNode }): ReactElement => (
  <UiProvider labels={UI_LABELS}>
    <main>{children}</main>
  </UiProvider>
);

/** Renders `ui` inside the program's frame (`Main`), as a program's screens are. */
const renderInMain = (
  ui: ReactElement,
  options: Omit<RenderOptions, "wrapper"> = {}
): RenderResult => render(ui, { ...options, wrapper: Main });

export { Main, renderInMain };
