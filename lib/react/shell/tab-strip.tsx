import { useEffect, useLayoutEffect, useRef } from "react";
import type { ReactElement, WheelEvent } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type TabStripProps = {
  tabs: readonly { readonly id: number; readonly label: string }[];
  /** The tab on view. */
  shown: number;
  onShow: (id: number) => void;
  onClose: (id: number) => void;
};

/** With the strip under the pointer an ordinary wheel, too, runs along the tabs. */
const runAlong = ({ currentTarget, deltaX, deltaY }: WheelEvent): void => {
  if (deltaX === 0) currentTarget.scrollLeft += deltaY;
};

/**
 * The open screens (`NavigationProvider` `tabs`), in the order they were opened. They are places to go to,
 * as the menu's are, so they are buttons of a navigation and not `role="tab"`, which promises the
 * arrows. The only one has nothing to close to.
 */
const TabStrip = ({
  tabs,
  shown,
  onShow,
  onClose,
}: TabStripProps): ReactElement => {
  const { labels } = useAppKit();
  const current = useRef<HTMLButtonElement>(null);
  const place = useRef<HTMLLIElement>(null);
  const count = useRef(tabs.length);
  useLayoutEffect(() => {
    const bring = (): void =>
      place.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    bring();
    window.addEventListener("resize", bring);
    return () => window.removeEventListener("resize", bring);
  }, [shown, tabs.length]);
  useEffect(() => {
    const isFewer = tabs.length < count.current;
    count.current = tabs.length;
    // The closed one took the focus with it.
    if (isFewer && document.activeElement === document.body)
      current.current?.focus({ preventScroll: true });
  }, [tabs.length]);
  return (
    <nav className="hd-tab-strip" aria-label={labels.shell.openTabs}>
      <ul className="hd-tab-strip__list" onWheel={runAlong}>
        {tabs.map(({ id, label }) => (
          <li
            key={id}
            ref={id === shown ? place : undefined}
            className="hd-tab-strip__tab"
            data-shown={id === shown ? "" : undefined}
          >
            <button
              ref={id === shown ? current : undefined}
              type="button"
              className="hd-tab-strip__name"
              aria-current={id === shown ? "page" : undefined}
              title={label}
              onClick={() => onShow(id)}
            >
              {label}
            </button>
            {tabs.length > 1 && (
              <button
                type="button"
                className="hd-tab-strip__close"
                aria-label={labels.shell.closeTab(label)}
                title={labels.shell.closeTab(label)}
                onClick={() => onClose(id)}
              >
                <span aria-hidden="true">×</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
};

export type { TabStripProps };
export { TabStrip };
