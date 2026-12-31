import { createContext, useContext, useEffect } from "react";
import type { ReactElement, ReactNode } from "react";
import { createPortal } from "react-dom";

import { usePageTabTitle } from "../navigation/use-tab-state";

/** What fills the start of the top bar: the program's search (default), a page title or a crumb. */
type BarMode = "search" | "title" | "crumb";

/** The two places of the shell's top bar a page can fill, and how its start is used. */
type ShellBarSlots = {
  start: HTMLElement | null;
  end: HTMLElement | null;
  setMode: (mode: BarMode) => void;
};

const ShellBarContext = createContext<ShellBarSlots | null>(null);

/** Whether the page sits in an `AppShell` whose top bar it can fill. */
const useInShell = (): boolean => useContext(ShellBarContext) !== null;

type ShellBarProps = {
  /** A name in the bar (Archivo 22/700). A page of the kit has its name in its body. */
  title?: string;
  /** "İş emirleri / IE-1042": the record's list (a link, no arrow) and its own reference. */
  crumb?: { back: { label: string; onClick: () => void }; current: string };
  /** The bar's right end: the page's primary action, a wizard's Vazgeç. */
  actions?: ReactNode;
};

/**
 * Fills the shell's top bar from a page (2.0, the approved canvas): a title or a crumb at its
 * start, actions at its end. Outside an `AppShell` it draws nothing (`useInShell` tells the page to
 * draw them itself).
 */
const ShellBar = ({
  title,
  crumb,
  actions,
}: ShellBarProps): ReactElement | null => {
  const slots = useContext(ShellBarContext);
  usePageTabTitle(crumb?.current ?? title);
  const mode: BarMode =
    crumb !== undefined ? "crumb" : title !== undefined ? "title" : "search";
  const setMode = slots?.setMode;
  useEffect(() => {
    if (setMode === undefined) return undefined;
    setMode(mode);
    return () => setMode("search");
  }, [setMode, mode]);
  if (slots === null) return null;
  const start =
    crumb !== undefined ? (
      <nav className="hd-shell-bar__crumb" aria-label={crumb.back.label}>
        {/*
          6.0: the crumb is a link to its list, with no arrow; Back is the shell's own button
          (the history). An arrow here promised "back" and did "open the list".
        */}
        <button
          type="button"
          className="hd-shell-bar__crumb-link"
          onClick={crumb.back.onClick}
        >
          {crumb.back.label}
        </button>
        <span className="hd-shell-bar__sep" aria-hidden="true">
          /
        </span>
        <span
          className="hd-shell-bar__current"
          aria-current="page"
          title={crumb.current}
        >
          {crumb.current}
        </span>
      </nav>
    ) : title !== undefined ? (
      <h1 className="hd-shell-bar__title">{title}</h1>
    ) : null;
  return (
    <>
      {start !== null &&
        slots.start !== null &&
        createPortal(start, slots.start)}
      {actions !== undefined &&
        slots.end !== null &&
        createPortal(actions, slots.end)}
    </>
  );
};

export type { BarMode, ShellBarProps, ShellBarSlots };
export { ShellBar, ShellBarContext, useInShell };
