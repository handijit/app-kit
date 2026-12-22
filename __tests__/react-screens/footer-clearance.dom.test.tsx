import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useContext, useEffect } from "react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  AppShell,
  createNavigation,
  DocumentEditor,
  Page,
  useFooterClearance,
  Wizard,
} from "../../lib/react";
import type { AppShellProps, ShellNavGroup } from "../../lib/react";
import {
  clearanceOf,
  FooterClearanceContext,
} from "../../lib/react/shell/footer-clearance";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

type Route = { view: string };
const { NavigationProvider } = createNavigation<Route>();
const GROUPS: ShellNavGroup<Route>[] = [
  {
    id: "work",
    items: [{ id: "doc", label: "Belge", route: { view: "doc" } }],
  },
];

// jsdom lays nothing out: each footer's box is set here, against jsdom's 768px-high window.
type Box = { top: number; width: number; height: number };
const boxes = new Map<string, Box>();
const BAR: Box = { top: 708, width: 1000, height: 60 };

const boxOf = (element: Element): DOMRect => {
  const key = element.getAttribute("data-box") ?? element.className;
  const box = boxes.get(key) ?? { top: 0, width: 0, height: 0 };
  return {
    ...box,
    x: 0,
    y: box.top,
    left: 0,
    right: box.width,
    bottom: box.top + box.height,
    toJSON: () => box,
  };
};

const setBox = (key: string, box: Box): void => {
  boxes.set(key, box);
};

const spyBoxes = (): void => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return boxOf(this);
    }
  );
};

const shell = (
  children: ReactNode,
  toasts?: AppShellProps<Route>["toasts"]
): ReactElement => (
  <NavigationProvider initial={{ view: "doc" }}>
    <AppShell<Route>
      brand={{ name: "Stok" }}
      groups={GROUPS}
      {...(toasts === undefined ? {} : { toasts })}
    >
      {children}
    </AppShell>
  </NavigationProvider>
);

const editor = (
  footer: ReactNode = <button type="button">Onayla</button>
): ReactElement => (
  <Page title="Satış faturası" footer={footer}>
    satırlar
  </Page>
);

const hub = (): HTMLElement =>
  screen.getByRole("region", { name: "Bildirimler" });
const bottomOf = (): string =>
  hub().style.getPropertyValue("--ui-toast-inset-bottom");

const nextFrame = (): Promise<void> =>
  act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));

afterEach(() => {
  boxes.clear();
});

describe("useFooterClearance", () => {
  test("should stand the notices above the Page footer instead of covering its Confirm button", async () => {
    spyBoxes();
    setBox("hd-page__footer", BAR);
    renderUi(shell(editor()));
    expect(screen.getByRole("button", { name: "Onayla" }).tagName).toBe(
      "BUTTON"
    );
    // 768 − 708: the stack's bottom edge is the bar's top; ui's own 16px padding is the gap.
    await waitFor(() => expect(bottomOf()).toBe("60px"));
    expect(hub().style.getPropertyValue("--ui-toast-inset-start")).toBe(
      "var(--app-sidebar-width, 0px)"
    );
  });

  test("should stand the notices above a wizard's İleri", async () => {
    spyBoxes();
    setBox("hd-wizard__footer", BAR);
    renderUi(
      shell(
        <Wizard
          title="Yeni kayıt"
          steps={[{ id: "one", label: "Dosya", render: () => <p>Dosya</p> }]}
          onFinish={vi.fn()}
        />
      )
    );
    await waitFor(() => expect(bottomOf()).toBe("60px"));
  });

  test("should add the program's own bottom inset to the footer's room", async () => {
    spyBoxes();
    setBox("hd-page__footer", BAR);
    renderUi(shell(editor(), { inset: { bottom: "12px" } }));
    await waitFor(() => expect(bottomOf()).toBe("calc(12px + 60px)"));
  });

  test("should stand the notices above a document's actions", async () => {
    spyBoxes();
    setBox("hd-document__actions", { top: 700, width: 1000, height: 40 });
    renderUi(
      shell(
        <DocumentEditor
          title="Fatura"
          columns={[]}
          lines={[]}
          lineKey={() => ""}
          onLinesChange={() => undefined}
          totals={[]}
          actions={[{ id: "issue", label: "Faturayı kes", run: vi.fn() }]}
        />
      )
    );
    await waitFor(() => expect(bottomOf()).toBe("68px"));
  });

  test("should keep the program's own bottom inset without a footer", async () => {
    spyBoxes();
    renderUi(
      shell(<Page title="Liste">x</Page>, { inset: { bottom: "12px" } })
    );
    await nextFrame();
    expect(bottomOf()).toBe("12px");
  });

  test.each(["top-end", "top-start", "top-center"] as const)(
    "should leave the footer alone with the notices at %s",
    async (placement) => {
      spyBoxes();
      setBox("hd-page__footer", BAR);
      renderUi(shell(editor(), { placement }));
      // One frame for the measure; the top stack still takes no bottom room.
      await nextFrame();
      expect(bottomOf()).toBe("");
    }
  );

  test.each(["bottom-start", "bottom-center"] as const)(
    "should stand the notices at %s above the footer too",
    async (placement) => {
      spyBoxes();
      setBox("hd-page__footer", BAR);
      renderUi(shell(editor(), { placement }));
      await waitFor(() => expect(bottomOf()).toBe("60px"));
    }
  );

  test("should take no room for a screen without a footer, a hidden footer or one below the window", async () => {
    spyBoxes();
    const view = renderUi(
      shell(
        <Page title="Liste" testId="list">
          x
        </Page>
      )
    );
    expect(document.querySelector(".hd-page__footer")).toBeNull();
    expect(bottomOf()).toBe("");

    // Drawn with `display: none`: no box.
    view.rerender(shell(editor()));
    await nextFrame();
    expect(bottomOf()).toBe("");

    // Scrolled out below the window.
    setBox("hd-page__footer", { ...BAR, top: 900 });
    fireEvent(window, new Event("resize"));
    await nextFrame();
    expect(bottomOf()).toBe("");
  });

  test("should follow the footer: a resize, a scroll, and its leaving", async () => {
    spyBoxes();
    setBox("hd-page__footer", BAR);
    const view = renderUi(
      shell(
        <div data-testid="scroller" style={{ overflow: "auto" }}>
          {editor()}
        </div>
      )
    );
    await waitFor(() => expect(bottomOf()).toBe("60px"));

    // A taller bar after the window narrowed and its buttons wrapped.
    setBox("hd-page__footer", { ...BAR, top: 668.5, height: 100 });
    fireEvent(window, new Event("resize"));
    await waitFor(() => expect(bottomOf()).toBe("100px"));

    // A sticky bar moves while its list scrolls: scroll does not bubble, so it is captured.
    setBox("hd-page__footer", { ...BAR, top: 728 });
    fireEvent.scroll(screen.getByTestId("scroller"));
    await waitFor(() => expect(bottomOf()).toBe("40px"));

    view.rerender(shell(<Page title="Liste">x</Page>));
    await waitFor(() => expect(bottomOf()).toBe(""));
  });

  test("should measure once per frame however many changes it saw", async () => {
    spyBoxes();
    setBox("hd-page__footer", BAR);
    renderUi(shell(editor()));
    await waitFor(() => expect(bottomOf()).toBe("60px"));
    const frame = vi.spyOn(window, "requestAnimationFrame");
    fireEvent(window, new Event("resize"));
    fireEvent(window, new Event("resize"));
    fireEvent.scroll(document);
    expect(frame).toHaveBeenCalledTimes(1);
    await nextFrame();
  });

  test("should let the highest of two bars win, one marked by the screen itself", async () => {
    spyBoxes();
    setBox("register", { top: 688, width: 800, height: 80 });
    setBox("hd-page__footer", BAR);
    const Register = (): ReactElement => {
      const ref = useFooterClearance<HTMLDivElement>();
      return (
        <div ref={ref} data-box="register">
          <button type="button">Satışı tamamla</button>
        </div>
      );
    };
    renderUi(
      shell(
        <>
          <Register />
          {editor()}
        </>
      )
    );
    await waitFor(() => expect(bottomOf()).toBe("80px"));
  });

  test("should draw the footer and mark nothing outside a shell", () => {
    render(editor(<button type="button">Kaydet</button>));
    const footer = document.querySelector("footer.hd-page__footer");
    expect(footer?.textContent).toBe("Kaydet");
    expect(screen.queryByRole("region")).toBeNull();
  });

  test("should watch the footer and its screen with a ResizeObserver until they go", async () => {
    spyBoxes();
    setBox("hd-page__footer", BAR);
    const observed = new Set<Element>();
    const callbacks: ((entries: unknown[]) => void)[] = [];
    const disconnect = vi.fn();
    class FakeResizeObserver {
      constructor(callback: (entries: unknown[]) => void) {
        callbacks.push(callback);
      }
      observe(target: Element): void {
        observed.add(target);
      }
      unobserve(target: Element): void {
        observed.delete(target);
      }
      disconnect(): void {
        disconnect();
        observed.clear();
      }
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);

    const view = renderUi(shell(editor()));
    await waitFor(() => expect(bottomOf()).toBe("60px"));
    const footer = document.querySelector(".hd-page__footer") as Element;
    expect(observed.has(footer)).toBe(true);
    expect(observed.has(footer.parentElement as Element)).toBe(true);

    setBox("hd-page__footer", { ...BAR, top: 648, height: 120 });
    // ui's shell observes its top bar with the same class: it reads an entry.
    act(() => {
      for (const callback of callbacks)
        callback([{ contentRect: { height: 52 } }]);
    });
    await waitFor(() => expect(bottomOf()).toBe("120px"));

    // Leaving the screen stops watching its footer; leaving the shell stops the observer.
    view.rerender(shell(<Page title="Liste">x</Page>));
    await waitFor(() => expect(bottomOf()).toBe(""));
    expect(observed.has(footer)).toBe(false);
    view.unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(observed.size).toBe(0);
  });

  test.each([
    ["with a ResizeObserver", true],
    ["without a ResizeObserver", false],
  ])(
    "should watch a footer registered before the shell's effect %s",
    async (_, hasObserver) => {
      spyBoxes();
      const observed = new Set<Element>();
      if (hasObserver)
        vi.stubGlobal(
          "ResizeObserver",
          class {
            observe(target: Element): void {
              observed.add(target);
            }
            unobserve(): void {}
            disconnect(): void {}
          }
        );
      else vi.stubGlobal("ResizeObserver", undefined);
      // A detached bar (no parent) registered from a child's effect, which runs before the shell's.
      const detached = document.createElement("div");
      detached.setAttribute("data-box", "detached");
      setBox("detached", BAR);
      const Early = (): null => {
        const register = useContext(FooterClearanceContext);
        useEffect(() => register?.(detached), [register]);
        return null;
      };
      const view = renderUi(shell(<Early />));
      await waitFor(() => expect(bottomOf()).toBe("60px"));
      expect(observed.has(detached)).toBe(hasObserver);
      view.rerender(shell(null));
      await waitFor(() => expect(bottomOf()).toBe(""));
    }
  );

  test("should stop its frame when the shell goes before measuring", () => {
    spyBoxes();
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const view = renderUi(shell(editor()));
    view.unmount();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel.mock.calls[0]?.[0]).not.toBe(0);
  });

  test("should pass axe in both themes with the notices above a footer", async () => {
    spyBoxes();
    setBox("hd-page__footer", BAR);
    renderUi(shell(editor()));
    await waitFor(() => expect(bottomOf()).toBe("60px"));
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("clearanceOf", () => {
  test("should answer the highest footer top in view, in whole pixels", () => {
    spyBoxes();
    const at = (top: number, size = 10): HTMLElement => {
      const element = document.createElement("div");
      const key = `at-${String(top)}-${String(size)}`;
      element.setAttribute("data-box", key);
      setBox(key, { top, width: size, height: size });
      return element;
    };
    expect(clearanceOf([], 900)).toBe(0);
    expect(clearanceOf([at(840.2)], 900)).toBe(60);
    expect(clearanceOf([at(840), at(800)], 900)).toBe(100);
    expect(clearanceOf([at(900), at(1200)], 900)).toBe(0);
    // A bar taller than the window takes the whole window, not more.
    expect(clearanceOf([at(-50, 1000)], 900)).toBe(900);
    expect(clearanceOf([at(500, 0)], 900)).toBe(0);
    // Under a short document: the notices do not reach it.
    expect(clearanceOf([at(300)], 900)).toBe(0);
  });

  test("should count a box with a width or a height only", () => {
    spyBoxes();
    const line = document.createElement("div");
    line.setAttribute("data-box", "line");
    setBox("line", { top: 800, width: 0, height: 2 });
    const rule = document.createElement("div");
    rule.setAttribute("data-box", "rule");
    setBox("rule", { top: 850, width: 400, height: 0 });
    expect(clearanceOf([line], 900)).toBe(100);
    expect(clearanceOf([rule], 900)).toBe(50);
  });
});
