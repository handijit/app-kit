import type { AnyRecordDefinition } from "./definition";

/**
 * Whether a row is a final document: a `document` record whose `final` field has a value, as
 * `@handijitcom/data`'s store reads it. Main refuses every change of it (`DOCUMENT_FINAL`): a
 * save, a delete, a restore.
 */
const isFinal = (
  definition: Pick<AnyRecordDefinition, "class" | "final">,
  row: Readonly<Record<string, unknown>>
): boolean =>
  definition.class === "document" &&
  definition.final !== undefined &&
  row[definition.final] !== null &&
  row[definition.final] !== undefined;

export { isFinal };
