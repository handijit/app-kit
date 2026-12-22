import { formatShortcut, matchesShortcut } from "@handijitcom/app-kit";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";
import { Search } from "react-bootstrap-icons";

import { currentPlatform } from "../keymap/use-shortcuts";
import { hasOpenDialog } from "../platform/has-open-dialog";
import { useAppKit } from "../provider/app-kit-provider";

/** A record the search found. */
type SearchHit = {
  /** The record's id, unique within its kind. */
  id: string | number;
  /** What it is ("product", "contact"): picks the icon and the kind label. */
  kind: string;
  /** The first line. */
  title: string;
  /** The second line. */
  subtitle?: string;
};

/** How a hit was chosen. */
type SearchOpenContext = {
  /** The query looked like a scanned code (`isScan`), and Enter opened its first hit. */
  isScanned: boolean;
};

type GlobalSearchProps<Hit extends SearchHit> = {
  /** Finds the hits of a query (trimmed, never empty). */
  search: (query: string) => Promise<readonly Hit[]>;
  /** Opens a hit (navigates to its record). */
  onOpen: (hit: Hit, context: SearchOpenContext) => void;
  /** Whether a query is a scanned code (a barcode): Enter then opens the first hit at once. */
  isScan?: (query: string) => boolean;
  /** The icon of a hit's kind. */
  icons?: Readonly<Record<string, ReactNode>>;
  /** The label of a hit's kind, at the end of its row. */
  kindLabels?: Readonly<Record<string, string>>;
  /** The placeholder (default the provider's `search.placeholder`). */
  placeholder?: string;
  /** How long typing must pause before a search, in ms (default 90). */
  debounceMs?: number;
  /** Written as `data-tour` on the box. */
  tourId?: string;
};

const DEFAULT_DEBOUNCE = 90;
/** Long enough for a click on a hit to land before the list closes on blur. */
const BLUR_DELAY = 120;

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/**
 * One box that finds records as the user types. Ctrl+K (⌘K on a Mac) or `/` (outside a field)
 * focuses it from anywhere; a scanned code opens its record on the reader's Enter, even before the typed
 * query's answer is in. The program supplies the search and what opening a hit does.
 */
const GlobalSearch = <Hit extends SearchHit>({
  search,
  onOpen,
  isScan = () => false,
  icons = {},
  kindLabels = {},
  placeholder,
  debounceMs = DEFAULT_DEBOUNCE,
  tourId,
}: GlobalSearchProps<Hit>): ReactElement => {
  const { labels } = useAppKit();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<readonly Hit[]>([]);
  /** The query the hits answer: a scanner's Enter comes before the typed query's answer. */
  const [hitsFor, setHitsFor] = useState("");
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [isOpen, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  /** Enter's question in flight; another text, Escape, leaving the box or a new Enter drops it. */
  const asked = useRef(0);
  const latestSearch = useRef(search);
  useEffect(() => {
    latestSearch.current = search;
  });

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      // A screen that handled the key first keeps it; a dialog owns the keyboard.
      if (event.defaultPrevented || hasOpenDialog()) return;
      if (
        (event.key === "/" && !isTyping(event.target)) ||
        matchesShortcut(event, "Mod+K", currentPlatform())
      ) {
        input.current?.focus();
        input.current?.select();
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(blurTimer.current);
      asked.current += 1;
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === "") return undefined;
    let isCurrent = true;
    const timer = setTimeout(() => {
      latestSearch.current(trimmed).then(
        (result) => {
          if (!isCurrent) return;
          setHits(result);
          setHitsFor(trimmed);
          setFailedFor(null);
          setActive(0);
        },
        () => {
          // A failed search says so instead of leaving the last query's hits on screen.
          if (!isCurrent) return;
          setHits([]);
          setHitsFor(trimmed);
          setFailedFor(trimmed);
        }
      );
    }, debounceMs);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [query, debounceMs]);

  const open = (hit: Hit, isScanned: boolean): void => {
    setQuery("");
    setOpen(false);
    input.current?.blur();
    onOpen(hit, { isScanned });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "ArrowDown") {
      setActive((index) => Math.max(0, Math.min(hits.length - 1, index + 1)));
      event.preventDefault();
    } else if (event.key === "ArrowUp") {
      setActive((index) => Math.max(0, index - 1));
      event.preventDefault();
    } else if (event.key === "Enter") {
      event.preventDefault();
      const trimmed = query.trim();
      if (trimmed === "") return;
      const isScanned = isScan(trimmed);
      if (hitsFor === trimmed && failedFor === null) {
        const hit = hits[active];
        if (hit !== undefined) open(hit, isScanned);
        return;
      }
      // The reader's Enter right after the code: the answer is asked now and its first hit opens.
      asked.current += 1;
      const question = asked.current;
      latestSearch.current(trimmed).then(
        (result) => {
          if (question !== asked.current) return;
          const [first] = result;
          if (first !== undefined) open(first, isScanned);
          else {
            setHits(result);
            setHitsFor(trimmed);
            setFailedFor(null);
          }
        },
        () => {
          if (question !== asked.current) return;
          setHits([]);
          setHitsFor(trimmed);
          setFailedFor(trimmed);
        }
      );
    } else if (event.key === "Escape") {
      asked.current += 1;
      setQuery("");
      input.current?.blur();
    }
  };

  const trimmedQuery = query.trim();
  const showList = isOpen && trimmedQuery !== "";
  const visibleHits = trimmedQuery === "" ? [] : hits;
  const optionId = (index: number): string => `${listId}-${String(index)}`;
  let emptyLine: string | null = null;
  if (visibleHits.length === 0) {
    emptyLine =
      failedFor === trimmedQuery ? labels.search.failed : labels.search.empty;
  }
  return (
    <div className="hd-search" data-tour={tourId}>
      <Search className="hd-search__icon" aria-hidden="true" />
      <input
        ref={input}
        className="hd-search__input"
        value={query}
        placeholder={placeholder ?? labels.search.placeholder}
        aria-label={labels.search.label}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={
          showList && hits[active] !== undefined ? optionId(active) : undefined
        }
        onChange={(event) => {
          asked.current += 1;
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          clearTimeout(blurTimer.current);
          setOpen(true);
        }}
        onBlur={() => {
          asked.current += 1;
          blurTimer.current = setTimeout(() => setOpen(false), BLUR_DELAY);
        }}
        onKeyDown={onKeyDown}
        spellCheck={false}
      />
      <kbd className="hd-search__hint" aria-hidden="true">
        {formatShortcut("Mod+K", currentPlatform())}
      </kbd>
      {showList && (
        <ul
          id={listId}
          className="hd-search__list"
          role="listbox"
          aria-label={labels.search.results}
        >
          {emptyLine !== null ? (
            <li
              className="hd-search__empty"
              role="option"
              aria-selected={false}
              aria-disabled="true"
            >
              {emptyLine}
            </li>
          ) : (
            visibleHits.map((hit, index) => (
              <li
                key={`${hit.kind}-${String(hit.id)}`}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                className="hd-search__hit"
                onMouseDown={(event) => {
                  event.preventDefault();
                  open(hit, false);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span className="hd-search__kind-icon" aria-hidden="true">
                  {icons[hit.kind]}
                </span>
                <span className="hd-search__title">{hit.title}</span>
                {hit.subtitle !== undefined && (
                  <span className="hd-search__subtitle">{hit.subtitle}</span>
                )}
                {kindLabels[hit.kind] !== undefined && (
                  <span className="hd-search__kind">
                    {kindLabels[hit.kind]}
                  </span>
                )}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};

export type { GlobalSearchProps, SearchHit, SearchOpenContext };
export { GlobalSearch };
