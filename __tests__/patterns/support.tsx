import { render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import { UiProvider } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

/** The words ui's components read from their provider (Turkish, as a program gives them). */
const UI_LABELS = {
  close: "Kapat",
  cancel: "Vazgeç",
  submit: "Kaydet",
  loading: "Yükleniyor",
  notifications: "Bildirimler",
  steps: { completed: "tamamlandı", current: "şu an", upcoming: "sırada" },
  calendar: {
    instructions:
      "Oklarla etkinlikler arasında gezinin, Enter ile açın; ⌘ ve oklarla taşıyın.",
    cancelled: "İptal",
    more: (count: number) => `+${String(count)} daha`,
    moved: (title: string, when: string) => `${title} taşındı: ${when}`,
  },
};

const UiLabels = ({ children }: { children: ReactNode }): ReactElement => (
  <UiProvider labels={UI_LABELS}>
    <main>{children}</main>
  </UiProvider>
);

/** Renders a pattern inside ui's provider and a page's landmark, as a program does. */
const renderPattern = (ui: ReactElement): RenderResult =>
  render(ui, { wrapper: UiLabels });

export { renderPattern, UiLabels };
