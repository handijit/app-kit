import { UiProvider } from "@handijitcom/ui";
import type { UiLabels } from "@handijitcom/ui";
import { render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

/** The Turkish words ui's components need, given once as a program does. */
const UI_LABELS: UiLabels = {
  close: "Kapat",
  notifications: "Bildirimler",
  cancel: "Vazgeç",
  submit: "Kaydet",
  loading: "Yükleniyor",
  required: "(zorunlu)",
  selectPlaceholder: "Seçiniz",
  locale: "tr",
  currency: "₺",
  appShell: {
    skipToContent: "İçeriğe atla",
    navigation: "Ana menü",
    openNavigation: "Menüyü aç",
    collapse: "Kenar çubuğunu daralt",
    expand: "Kenar çubuğunu genişlet",
    badge: (count) => `${String(count)} yeni`,
    userMenu: "Hesap",
    more: "Daha fazla",
  },
  steps: { completed: "tamamlandı", current: "şu an", upcoming: "sırada" },
};

const UiWrapper = ({ children }: { children: ReactNode }): ReactElement => (
  <UiProvider labels={UI_LABELS}>{children}</UiProvider>
);

/** Renders inside ui's provider with Turkish labels; `rerender` keeps the provider. */
const renderUi = (ui: ReactElement): RenderResult =>
  render(ui, { wrapper: UiWrapper });

export { renderUi, UI_LABELS };
