import { UiProvider } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

/** ui's words the record screen's components meet: the dialogs, the toasts, the pickers. */
const UI_LABELS = {
  notifications: "Bildirimler",
  close: "Kapat",
  cancel: "Vazgeç",
  submit: "Kaydet",
  loading: "Yükleniyor",
  selectPlaceholder: "Seçin",
  steps: {
    completed: "tamamlandı",
    current: "şu anki adım",
    upcoming: "sıradaki adım",
  },
};

/** ui's provider with the Turkish labels, as a program wraps its window. */
const Ui = ({ children }: { children: ReactNode }): ReactElement => (
  <UiProvider labels={UI_LABELS}>{children}</UiProvider>
);

export { Ui, UI_LABELS };
