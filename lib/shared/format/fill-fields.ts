/** The texts of a form's fields, by key. */
type FieldTexts = Readonly<Record<string, string>>;

/** A form after a record was picked in it. */
type FilledFields<Values extends FieldTexts> = {
  values: Values;
  /** What the pick wrote, to be given back to the next `fillFields` or to `clearFields`. */
  filled: Partial<Values>;
  /** The fields the user had typed otherwise, left as they were: the form says so beside them. */
  kept: (keyof Values)[];
};

/** Whether the user typed what the field says: neither blank nor what a pick wrote. */
const isTyped = <Values extends FieldTexts>(
  values: Values,
  filled: Partial<Values>,
  key: keyof Values
): boolean => values[key]?.trim() !== "" && values[key] !== filled[key];

/** The form without what a pick wrote (8.32): a field changed since is the user's and stays. */
const clearFields = <Values extends FieldTexts>(
  values: Values,
  filled: Partial<Values>
): Values =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      Object.hasOwn(filled, key) && !isTyped(values, filled, key) ? "" : value,
    ])
  ) as Values;

/**
 * A picked record's details written into a form (8.32): the blank fields and those an earlier pick
 * wrote take them, what the user typed is never written over. `field` is the one picked in: its
 * text was the search, so the record's own takes its place.
 */
const fillFields = <Values extends FieldTexts>(
  values: Values,
  record: Partial<Values>,
  {
    filled = {},
    field,
  }: { filled?: Partial<Values>; field?: keyof Values } = {}
): FilledFields<Values> => {
  const next: Record<string, string> = { ...clearFields(values, filled) };
  const written: Record<string, string> = {};
  const kept: (keyof Values)[] = [];
  for (const [key, text] of Object.entries(record) as [string, string][]) {
    if (text === "") continue;
    if (key !== field && isTyped(values, filled, key)) {
      if (values[key] !== text) kept.push(key);
      continue;
    }
    next[key] = text;
    written[key] = text;
  }
  return {
    values: next as Values,
    filled: written as Partial<Values>,
    kept,
  };
};

export type { FieldTexts, FilledFields };
export { clearFields, fillFields };
