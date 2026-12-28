import type { RouteLike } from "@handijitcom/app-kit";
import { useCallback, useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

import { useNavigation } from "./navigation";
import { useOpenTab } from "./open-tab-context";

/**
 * `useState` for what a list was left at (its search, its filter): a tab whose screen is no longer
 * kept opens with it again. `name`: one of its own on the screen; null keeps nothing. Outside tabs it is `useState`.
 */
const useTabState = <Value>(
  name: string | null,
  initial: Value | (() => Value)
): [Value, Dispatch<SetStateAction<Value>>] => {
  const kept = useOpenTab()?.kept;
  const [value, setValue] = useState<Value>(
    name !== null && kept?.has(name) === true
      ? () => kept.get(name) as Value
      : initial
  );
  useEffect(() => {
    if (name !== null) kept?.set(name, value);
  }, [kept, name, value]);
  return [value, setValue];
};

/**
 * The section of a screen (its status tab, its card), kept in its route (`section`): Back returns to
 * it, and a route that names one opens on it. Choosing another is no step of Back.
 */
const useSection = <Section extends string>(
  initial: Section
): [Section, (section: Section) => void] => {
  const { replace, route } = useNavigation<
    RouteLike & { readonly section?: string }
  >();
  const choose = useCallback(
    (section: Section) => replace({ ...route, section }),
    [replace, route]
  );
  return [(route.section ?? initial) as Section, choose];
};

const useNamed = (title: string | null | undefined, isOwn: boolean): void => {
  const name = useOpenTab()?.name;
  useEffect(() => {
    if (title != null && title !== "") name?.(title, isOwn);
  }, [isOwn, name, title]);
};

/** Names the open tab after what it shows ("34 ABC 123 · Ahmet"); null while that is being read. */
const useTabTitle = (title: string | null | undefined): void =>
  useNamed(title, true);

/** A page's own title names its tab until the screen says better (`useTabTitle`). */
const usePageTabTitle = (title: unknown): void =>
  useNamed(typeof title === "string" ? title : null, false);

export { usePageTabTitle, useSection, useTabState, useTabTitle };
