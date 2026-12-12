import { findShortcutConflicts, shortcutKeys } from "@handijitcom/app-kit";
import type { KeyBinding, WindowPlatform } from "@handijitcom/app-kit";
import { foldTurkish } from "@handijitcom/tr";
import { Input, Kbd } from "@handijitcom/ui";
import { useMemo, useState } from "react";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";
import { currentPlatform } from "./use-shortcuts";

type KeyboardMapProps = {
  /** The program's whole map: its own bindings and the patterns' (`WIZARD_KEYS`, `SALES_KEYS` …). */
  bindings: readonly KeyBinding[];
  /** The platform the keys are written for. Default this window's. */
  platform?: WindowPlatform;
  /** Whether a search box filters the list. Default true. */
  isSearchable?: boolean;
};

/**
 * Every shortcut of the program, grouped, with its keys as this platform writes them, and the
 * conflicts marked where they are: two bindings on one key in one scope, a key the system keeps
 * (Ctrl+Y is "Yinele" on Windows). The Help screen shows it; a program also checks its map with
 * `findShortcutConflicts` in a test.
 */
const KeyboardMap = ({
  bindings,
  platform = currentPlatform(),
  isSearchable = true,
}: KeyboardMapProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.keymap;
  const [query, setQuery] = useState("");
  const notes = useMemo(() => {
    const byId = new Map<string, string[]>();
    const labelOf = new Map(
      bindings.map((binding) => [binding.id, binding.label])
    );
    for (const conflict of findShortcutConflicts(bindings, platform))
      for (const id of conflict.ids) {
        const others = conflict.ids.filter((other) => other !== id);
        byId.set(id, [
          ...(others.length === 0
            ? []
            : [
                words.conflict(
                  others.map((other) => labelOf.get(other) as string).join(", ")
                ),
              ]),
          ...(conflict.reserved === null
            ? []
            : [words.reserved(conflict.reserved)]),
        ]);
      }
    return byId;
  }, [bindings, platform, words]);
  const folded = foldTurkish(query);
  const shown = bindings.filter(
    (binding) =>
      folded === "" ||
      foldTurkish(
        `${binding.label} ${binding.group ?? ""} ${binding.shortcut}`
      ).includes(folded)
  );
  const groups = new Map<string, KeyBinding[]>();
  for (const binding of shown) {
    const group = binding.group ?? words.global;
    groups.set(group, [...(groups.get(group) ?? []), binding]);
  }
  return (
    <div className="hd-keymap">
      {isSearchable && (
        <Input
          type="search"
          aria-label={words.search}
          placeholder={words.search}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
      )}
      {shown.length === 0 && <p className="hd-keymap__empty">{words.empty}</p>}
      {[...groups].map(([group, entries]) => (
        <section key={group} className="hd-keymap__group" aria-label={group}>
          <h3 className="hd-keymap__heading">{group}</h3>
          <dl className="hd-keymap__list">
            {entries.map((binding) => {
              const note = notes.get(binding.id);
              return (
                <div
                  key={binding.id}
                  className="hd-keymap__row"
                  data-conflict={note === undefined ? undefined : ""}
                >
                  <dt>
                    {binding.label}
                    {note !== undefined && (
                      <span className="hd-keymap__note">
                        {note.join(" · ")}
                      </span>
                    )}
                  </dt>
                  <dd>
                    <Kbd keys={shortcutKeys(binding.shortcut, platform)} />
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
};

export type { KeyboardMapProps };
export { KeyboardMap };
