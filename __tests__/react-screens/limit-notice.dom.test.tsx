import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { LimitNotice } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const MESSAGE =
  "Denemede en çok 50 cari kaydedebilirsiniz; 50 cariniz var. Abone olunca sınır kalkar.";

describe("LimitNotice", () => {
  test("should say which limit was reached and offer to subscribe", () => {
    const onSubscribe = vi.fn();
    renderUi(<LimitNotice message={MESSAGE} onSubscribe={onSubscribe} />);
    const notice = screen.getByRole("alert");
    expect(notice.textContent).toBe(
      `Deneme sınırına ulaştınız${MESSAGE}Abone ol`
    );
    fireEvent.click(screen.getByRole("button", { name: "Abone ol" }));
    expect(onSubscribe).toHaveBeenCalledTimes(1);
  });

  test("should take the program's own title", () => {
    renderUi(
      <LimitNotice
        message={MESSAGE}
        onSubscribe={() => undefined}
        title="Bu özellik abonelikte"
      />
    );
    expect(screen.getByRole("alert").textContent).toBe(
      `Bu özellik abonelikte${MESSAGE}Abone ol`
    );
  });

  test("should pass axe in both themes", async () => {
    renderUi(
      <main>
        <LimitNotice message={MESSAGE} onSubscribe={() => undefined} />
      </main>
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
