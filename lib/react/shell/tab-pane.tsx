import type { RouteLike } from "@handijitcom/app-kit";
import { Activity, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FocusEvent, ReactElement, ReactNode } from "react";

import { TabScope } from "../navigation/tabbed-navigation";
import type { OpenTab } from "../navigation/open-tabs";
import { ShellBarContext } from "./shell-bar";
import type { ShellBarSlots } from "./shell-bar";

const createPlace = (name: "start" | "end"): HTMLElement => {
  const place = document.createElement("div");
  place.className = `hd-shell-bar__${name}`;
  return place;
};

/** A place of the page's own in the top bar, there only while its tab is on view. */
const useOwnPlace = (
  name: "start" | "end",
  bar: HTMLElement | null
): HTMLElement => {
  const [place] = useState(() => createPlace(name));
  useLayoutEffect(() => {
    bar?.append(place);
    return () => place.remove();
  }, [bar, place]);
  return place;
};

const isFocusLost = (): boolean =>
  document.activeElement === null ||
  document.activeElement === document.body ||
  document.activeElement.closest(".hd-tab-strip") !== null;

/** A tab's screen: its own scroll, its own part of the top bar, and the focus where it was left. */
const Pane = ({
  bar,
  children,
}: {
  bar: ShellBarSlots;
  children: ReactNode;
}): ReactElement => {
  const start = useOwnPlace("start", bar.start);
  const end = useOwnPlace("end", bar.end);
  const { setMode } = bar;
  const slots = useMemo<ShellBarSlots>(
    () => ({ start, end, setMode }),
    [start, end, setMode]
  );
  const pane = useRef<HTMLDivElement>(null);
  const focused = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (isFocusLost()) focused.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      ref={pane}
      className="hd-app-shell__content"
      onFocus={({ target }: FocusEvent<HTMLElement>) => {
        // A dialog's fields and the top bar's buttons come through here too.
        if (pane.current?.contains(target) === true) focused.current = target;
      }}
    >
      <ShellBarContext.Provider value={slots}>
        {children}
      </ShellBarContext.Provider>
    </div>
  );
};

/**
 * An open tab: behind another it is kept as it is (what is typed, the scroll) and its effects end,
 * so it asks for nothing; on view again it reads anew.
 */
const TabPane = ({
  tab,
  isShown,
  bar,
  children,
}: {
  tab: OpenTab<RouteLike>;
  isShown: boolean;
  bar: ShellBarSlots;
  children: ReactNode;
}): ReactElement => (
  <Activity mode={isShown ? "visible" : "hidden"}>
    <TabScope tab={tab}>
      <Pane bar={bar}>{children}</Pane>
    </TabScope>
  </Activity>
);

export { TabPane };
