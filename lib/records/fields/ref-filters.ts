import type { RefOptions } from "../client";

/** Which records a reference offers: the filters of the referenced record's list. */
type RefFilter = Readonly<Record<string, unknown>>;

/**
 * 8.21: the filters of a record's references, by field key (`{ owner: { active: true } }`), a table
 * field's column as `lines.product`. They narrow what is offered; a value held already keeps its name.
 */
type RefFilters = Readonly<Record<string, RefFilter>>;

/** The choices of one field: its own filters go with every search. */
const filteredOptions = (
  options: RefOptions | undefined,
  filters: RefFilters | undefined,
  key: string
): RefOptions | undefined => {
  const own = filters?.[key];
  return options === undefined || own === undefined
    ? options
    : (record, search) => options(record, search, own);
};

export type { RefFilter, RefFilters };
export { filteredOptions };
