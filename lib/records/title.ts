import type { RecordDefinition } from "./definition";
import type { RefDisplay } from "./list/use-ref-labels";

/**
 * A record's name as notices and the detail's heading write it ("Çay 500 g"): its title field, a
 * reference by the name of what it points at (8.32). Empty when there is none to say: an id is never
 * a name.
 */
const titleOf = (
  definition: Pick<RecordDefinition, "title"> &
    Partial<Pick<RecordDefinition, "fields">>,
  row: Readonly<Record<string, unknown>>,
  refDisplay?: RefDisplay
): string => {
  const key = definition.title;
  const kind = definition.fields?.[key]?.kind;
  const title =
    kind === "ref" || kind === "ref-list"
      ? (row[`${key}__display`] ?? refDisplay?.(key, row))
      : row[key];
  return (typeof title === "string" && title !== row["id"]) ||
    typeof title === "number"
    ? String(title)
    : "";
};

export { titleOf };
