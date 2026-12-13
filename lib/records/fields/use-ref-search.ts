import { useRef, useState } from "react";

import type { RefOption, RefOptions } from "../client";

/** A reference picker's search: the choices found, every one named so far, and the call. */
type RefSearch = {
  found: RefOption[];
  /** Every choice main has named, so a chosen one keeps its name when the list changes. */
  known: ReadonlyMap<string, RefOption>;
  isLoading: boolean;
  onSearch: (query: string) => void;
};

/**
 * The choices of a reference, searched in main as the user types: a late answer (or failure) of
 * an older search is dropped, a failure empties the list.
 */
const useRefSearch = (
  record: string,
  search: RefOptions | undefined
): RefSearch => {
  const [found, setFound] = useState<RefOption[]>([]);
  const [known, setKnown] = useState<ReadonlyMap<string, RefOption>>(new Map());
  const [isLoading, setLoading] = useState(false);
  const asked = useRef(0);
  const onSearch = (query: string): void => {
    if (search === undefined) return;
    asked.current += 1;
    const call = asked.current;
    setLoading(true);
    search(record, query)
      .then((rows) => {
        if (call !== asked.current) return;
        setFound([...rows]);
        setKnown(
          (before) =>
            new Map([
              ...before,
              ...rows.map((row) => [row.value, row] as const),
            ])
        );
      })
      .catch(() => {
        if (call === asked.current) setFound([]);
      })
      .finally(() => {
        if (call === asked.current) setLoading(false);
      });
  };
  return { found, known, isLoading, onSearch };
};

export type { RefSearch };
export { useRefSearch };
