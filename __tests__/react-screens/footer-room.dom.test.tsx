import { act, render } from "@testing-library/react";
import { useState } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { useFooterClearance } from "../../lib/react";
import { keepAboveFooter } from "../../lib/react/shell/footer-room";

// jsdom lays nothing out: an element says its own box as `data-box="top,height"`.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const [top = 0, height = 0] = (this.dataset.box ?? "")
        .split(",")
        .map(Number);
      return { top, height, bottom: top + height } as DOMRect;
    }
  );
});

const scrolled = vi.fn();
beforeEach(() => {
  scrolled.mockReset();
  HTMLElement.prototype.scrollIntoView = function (this: HTMLElement): void {
    scrolled(this.id);
  };
});
afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.removeAttribute("style");
});

const Strip = ({
  position = "sticky",
  box = "700,60",
}: {
  position?: CSSProperties["position"];
  box?: string;
}): ReactElement => (
  <footer
    ref={useFooterClearance<HTMLElement>()}
    data-box={box}
    style={{ position }}
  />
);

const Scroller = ({ children }: { children?: ReactNode }): ReactElement => (
  <div id="scroller" data-box="50,710" style={{ overflowY: "auto" }}>
    <section>{children}</section>
  </div>
);

const byId = (id: string): HTMLElement =>
  document.getElementById(id) as HTMLElement;
const roomOf = (element: HTMLElement): string =>
  element.style.getPropertyValue("--app-footer-room");

describe("a strip that sticks to the foot", () => {
  test("should give the box that scrolls the strip's room, and take it back", () => {
    const view = render(
      <Scroller>
        <Strip />
      </Scroller>
    );
    expect(roomOf(byId("scroller"))).toBe("76px");
    expect(byId("scroller").hasAttribute("data-app-footer-room")).toBe(true);
    expect(document.querySelector("footer[data-app-footer]")).not.toBeNull();
    expect(roomOf(document.documentElement)).toBe("");
    view.rerender(<Scroller />);
    expect(roomOf(byId("scroller"))).toBe("");
    expect(byId("scroller").hasAttribute("data-app-footer-room")).toBe(false);
  });

  test("should count the box's own bottom padding, under which the strip never goes", () => {
    render(
      <div id="scroller" style={{ overflowY: "scroll", paddingBottom: "16px" }}>
        <Strip />
      </div>
    );
    expect(roomOf(byId("scroller"))).toBe("92px");
  });

  test("should give the page the room when nothing else scrolls", () => {
    const view = render(<Strip />);
    expect(roomOf(document.documentElement)).toBe("76px");
    view.unmount();
    expect(roomOf(document.documentElement)).toBe("");
  });

  test("should let the tallest of two strips decide, and the other when it goes", () => {
    const two = (hasTall: boolean): ReactElement => (
      <Scroller>
        <Strip key="low" />
        {hasTall && <Strip key="tall" box="640,120" />}
      </Scroller>
    );
    const view = render(two(true));
    expect(roomOf(byId("scroller"))).toBe("136px");
    view.rerender(two(false));
    expect(roomOf(byId("scroller"))).toBe("76px");
  });

  test("should leave a bar alone that does not stick", () => {
    render(
      <Scroller>
        <Strip position="static" />
      </Scroller>
    );
    expect(roomOf(byId("scroller"))).toBe("");
  });

  test("should measure again when the strip changes size, and find the box that scrolls now", () => {
    let resized = (): void => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe(): void {}
        disconnect(): void {
          disconnect();
        }
      }
    );
    const view = render(
      <Scroller>
        <Strip />
      </Scroller>
    );
    const footer = document.querySelector("footer") as HTMLElement;
    footer.dataset.box = "660,100";
    resized();
    expect(roomOf(byId("scroller"))).toBe("116px");
    // A narrow window: the page scrolls, no longer the box.
    byId("scroller").style.overflowY = "visible";
    resized();
    expect(roomOf(byId("scroller"))).toBe("");
    expect(roomOf(document.documentElement)).toBe("116px");
    view.unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  test("should work without a ResizeObserver and for a strip not in the page yet", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const footer = document.createElement("div");
    footer.dataset.box = "700,60";
    footer.style.position = "sticky";
    document.body.append(footer);
    keepAboveFooter(footer)();
    footer.remove();
    const release = keepAboveFooter(footer);
    release();
    expect(roomOf(document.documentElement)).toBe("");
  });
});

describe("a field that comes up under the strip", () => {
  type TillProps = { added: ReactNode; position?: CSSProperties["position"] };
  let show = (): void => undefined;
  const Till = ({ added, position }: TillProps): ReactElement => {
    const [isShown, setShown] = useState(false);
    show = () => setShown(true);
    return (
      <Scroller>
        <input id="counted" data-box="640,40" />
        <button id="press" />
        {isShown && added}
        <Strip {...(position === undefined ? {} : { position })} />
      </Scroller>
    );
  };
  const reason = <input id="reason" data-box="690,40" />;
  const appear = async (props: TillProps, focus = "counted"): Promise<void> => {
    render(<Till {...props} />);
    if (focus !== "") byId(focus).focus();
    await act(async () => {
      show();
      await Promise.resolve();
    });
  };

  test("should be scrolled above it while a person types in another field", async () => {
    await appear({
      added: (
        <label>
          Fark nedeni
          {reason}
        </label>
      ),
    });
    expect(scrolled.mock.calls).toEqual([["reason"]]);
  });

  test("should be found when it is the added element itself", async () => {
    await appear({ added: reason });
    expect(scrolled.mock.calls).toEqual([["reason"]]);
  });

  test.each<[string, TillProps, string]>([
    [
      "it stands above the strip",
      { added: <input data-box="600,40" /> },
      "counted",
    ],
    ["no field was added", { added: "Fark: 5,00" }, "counted"],
    ["nobody is in a field", { added: reason }, ""],
    ["a button has the focus", { added: reason }, "press"],
    [
      "the bar does not stick",
      { added: reason, position: "static" },
      "counted",
    ],
    [
      "the field in use would leave the view",
      { added: <textarea data-box="1290,100" /> },
      "counted",
    ],
    [
      "the new field took the focus itself",
      { added: <input autoFocus data-box="690,40" /> },
      "counted",
    ],
    [
      "it is in a list with a scroll of its own",
      { added: <div style={{ overflowY: "auto" }}>{reason}</div> },
      "counted",
    ],
  ])("should move nothing when %s", async (_, props, focus) => {
    await appear(props, focus);
    expect(scrolled).not.toHaveBeenCalled();
  });
});
