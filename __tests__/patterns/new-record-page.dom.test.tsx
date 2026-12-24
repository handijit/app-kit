import { fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { NewRecordPage } from "../../lib/react";
import type { NewRecordPageProps } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const renderPage = (props: Partial<NewRecordPageProps> = {}): void => {
  renderPattern(
    <NewRecordPage
      title="Yeni satış"
      saveLabel="Satışı tamamla ve yazdır"
      onSave={vi.fn()}
      more={<input aria-label="Gecikme faizi" />}
      summary="Toplam 18.000,00 TL"
      {...props}
    >
      <input aria-label="Müşteri" />
    </NewRecordPage>
  );
};
/** The closed section: a native `<details>`. */
const section = (name = "Diğer bilgiler"): HTMLDetailsElement =>
  screen.getByText(name).closest("details") as HTMLDetailsElement;
const save = (): void => {
  fireEvent.click(
    screen.getByRole("button", { name: "Satışı tamamla ve yazdır" })
  );
};

describe("NewRecordPage", () => {
  test("should be one screen: no steps, the rest closed, the total at the foot", async () => {
    renderPage();
    expect(screen.queryByText(/Adım/)).toBeNull();
    expect(screen.queryByRole("list", { name: "Adımlar" })).toBeNull();
    expect(section().open).toBe(false);
    expect(screen.getByText("Toplam 18.000,00 TL").tagName).toBe("SPAN");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Müşteri" })
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should save once on Enter in a field", async () => {
    const onSave = vi.fn();
    renderPage({ onSave });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Müşteri" }), {
      key: "Enter",
    });
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  });

  test("should stay and open the closed section on a problem in it", async () => {
    const onSave = vi.fn();
    const Page = (): ReactElement => {
      const [isWrong, setWrong] = useState(false);
      return (
        <NewRecordPage
          title="Yeni satış"
          saveLabel="Satışı tamamla ve yazdır"
          onSave={onSave}
          hasMoreProblem={isWrong}
          validate={() => {
            setWrong(true);
            return "Gecikme faizini yazın.";
          }}
          more={<input aria-label="Gecikme faizi" aria-invalid={isWrong} />}
        >
          <input aria-label="Müşteri" />
        </NewRecordPage>
      );
    };
    renderPattern(<Page />);
    save();
    expect(
      (await screen.findByText("Gecikme faizini yazın.")).tagName
    ).toBeTruthy();
    expect(section().open).toBe(true);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "Gecikme faizi" })
      )
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  test("should let the section be opened by hand and take another name", async () => {
    renderPage({ moreLabel: "Diğer koşullar" });
    fireEvent.click(screen.getByText("Diğer koşullar"));
    await waitFor(() => expect(section("Diğer koşullar").open).toBe(true));
  });

  test("should draw no section without other fields", () => {
    renderPage({ more: undefined });
    expect(screen.queryByText("Diğer bilgiler")).toBeNull();
  });
});
