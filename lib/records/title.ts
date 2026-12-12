import type { RecordDefinition } from "./definition";

/** A record's name as notices and the detail's heading write it ("Çay 500 g"): its title field. */
const titleOf = (
  definition: Pick<RecordDefinition, "title">,
  row: Readonly<Record<string, unknown>>
): string => {
  const title = row[definition.title];
  return typeof title === "string" || typeof title === "number"
    ? String(title)
    : "";
};

export { titleOf };
