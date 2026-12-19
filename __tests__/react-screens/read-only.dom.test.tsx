import { act, fireEvent, screen } from "@testing-library/react";
import { createRef } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import type { ReadOnlyNotice } from "../../lib/index";
import {
  AppKitProvider,
  ReadOnlyBanner,
  ReadOnlyProvider,
  useReadOnly,
  WriteButton,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const NOTICE: ReadOnlyNotice = {
  message:
    "Lisansın süresi doldu. Kayıtlarınız duruyor ama yeni kayıt yapılamaz; uzatmak için Han Dijit ile görüşün.",
  tooltip: "Program şu an yalnız okunur",
};

const Probe = (): ReactElement => {
  const notice = useReadOnly();
  return (
    <p data-testid="probe">
      {notice === null ? "yazılabilir" : notice.tooltip}
    </p>
  );
};

describe("ReadOnlyProvider", () => {
  test("should tell what is below it whether the program is read-only", () => {
    const view = renderUi(
      <ReadOnlyProvider notice={NOTICE}>
        <Probe />
      </ReadOnlyProvider>
    );
    expect(screen.getByTestId("probe").textContent).toBe(
      "Program şu an yalnız okunur"
    );
    view.rerender(
      <ReadOnlyProvider notice={null}>
        <Probe />
      </ReadOnlyProvider>
    );
    expect(screen.getByTestId("probe").textContent).toBe("yazılabilir");
  });

  test("should say writing is allowed without a provider", () => {
    renderUi(<Probe />);
    expect(screen.getByTestId("probe").textContent).toBe("yazılabilir");
  });
});

describe("ReadOnlyBanner", () => {
  test("should draw the provider's notice with the program's ways on", () => {
    const onCheck = vi.fn();
    renderUi(
      <ReadOnlyProvider notice={NOTICE}>
        <ReadOnlyBanner
          actions={
            <button type="button" onClick={onCheck}>
              Şimdi denetle
            </button>
          }
        />
      </ReadOnlyProvider>
    );
    const banner = screen.getByRole("status", { name: "Salt okunur kullanım" });
    expect(banner.getAttribute("data-testid")).toBe("read-only-banner");
    expect(
      banner.querySelector(".hd-read-only-banner__text")?.textContent
    ).toBe(NOTICE.message);
    expect(
      banner
        .querySelector(".hd-read-only-banner__icon")
        ?.getAttribute("aria-hidden")
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Şimdi denetle" }));
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  test("should draw the given notice over the provider's, without actions", () => {
    renderUi(
      <ReadOnlyProvider notice={NOTICE}>
        <ReadOnlyBanner
          notice={{ message: "Lisans doğrulanamadı.", tooltip: "x" }}
        />
      </ReadOnlyProvider>
    );
    expect(screen.getByRole("status").textContent).toBe(
      "Lisans doğrulanamadı."
    );
    expect(document.querySelector(".hd-read-only-banner__actions")).toBeNull();
  });

  test("should draw nothing while writing is allowed", () => {
    const view = renderUi(<ReadOnlyBanner />);
    expect(view.container.innerHTML).toBe("");
    view.rerender(
      <ReadOnlyProvider notice={NOTICE}>
        <ReadOnlyBanner notice={null} />
      </ReadOnlyProvider>
    );
    expect(view.container.innerHTML).toBe("");
  });

  test("should name the strip with the program's words", () => {
    renderUi(
      <AppKitProvider labels={{ readOnly: { label: "Read-only" } }}>
        <ReadOnlyBanner notice={NOTICE} />
      </AppKitProvider>
    );
    expect(screen.getByRole("status", { name: "Read-only" }).tagName).toBe(
      "DIV"
    );
  });

  test("should pass axe in both themes", async () => {
    renderUi(
      <main>
        <ReadOnlyBanner
          notice={NOTICE}
          actions={<button type="button">Şimdi denetle</button>}
        />
      </main>
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("WriteButton", () => {
  test("should be ui's Button while writing is allowed", () => {
    const onClick = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    renderUi(
      <WriteButton ref={ref} onClick={onClick}>
        Kaydet
      </WriteButton>
    );
    const button = screen.getByRole("button", { name: "Kaydet" });
    expect(ref.current).toBe(button);
    expect(button.closest("[data-read-only]")).toBeNull();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("should keep the caller's disabled while writing is allowed", () => {
    renderUi(<WriteButton disabled>Kaydet</WriteButton>);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Kaydet" }).disabled
    ).toBe(true);
  });

  test("should be greyed with the notice's tooltip while read-only", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    renderUi(
      <ReadOnlyProvider notice={NOTICE}>
        <WriteButton ref={ref} onClick={onClick} disabled={false}>
          Kaydet
        </WriteButton>
      </ReadOnlyProvider>
    );
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: "Kaydet",
    });
    expect(button.disabled).toBe(true);
    expect(ref.current).toBe(button);
    const wrapper = button.closest(".hd-write-button") as HTMLElement;
    expect(wrapper.getAttribute("data-read-only")).toBe("");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    // The disabled button takes no focus: ui's Tooltip makes its own wrapper focusable.
    fireEvent.focus(wrapper.closest('[tabindex="0"]') as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("tooltip").textContent).toBe(NOTICE.tooltip);
  });

  test.each([
    ["writing is allowed", null],
    ["read-only", NOTICE],
  ])("should pass axe in both themes while %s", async (_, notice) => {
    renderUi(
      <main>
        <ReadOnlyProvider notice={notice}>
          <WriteButton>Kaydet</WriteButton>
        </ReadOnlyProvider>
      </main>
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
