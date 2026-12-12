// The one way a package's words are overridden: the package exports its Turkish defaults as a
// constant (`CARI_TEXTS`), a program passes the words it wants changed, and `mergeTexts` lays
// them over the defaults at any depth. `createTextsContext` (`@handijitcom/app-kit/react`) hands
// the result to a package's screens.

/**
 * A program's overrides of a text tree: any group at any depth may be left out, a group given
 * replaces only the texts it names. A text is a string, a function that writes one
 * (`rows: (count) => …`) or a list; those are replaced whole.
 */
type TextOverrides<T> = {
  readonly [Key in keyof T]?: T[Key] extends (...args: never[]) => unknown
    ? T[Key]
    : T[Key] extends readonly unknown[]
      ? T[Key]
      : T[Key] extends object
        ? TextOverrides<T[Key]>
        : T[Key];
};

const isGroup = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * The defaults with `overrides` laid over them, group by group at any depth. A key the
 * defaults do not have is ignored (a misspelt key, or one from a newer package, changes
 * nothing), and so is an `undefined` value. Neither argument is changed; without overrides the
 * defaults themselves are returned.
 */
const mergeTexts = <T extends object>(
  defaults: T,
  overrides?: TextOverrides<T>
): T => {
  if (overrides === undefined) return defaults;
  const merged: Record<string, unknown> = { ...(defaults as object) };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined || !Object.hasOwn(defaults, key)) continue;
    const base = merged[key];
    merged[key] =
      isGroup(base) && isGroup(value) ? mergeTexts(base, value) : value;
  }
  return merged as T;
};

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * A text's `{name}` placeholders filled from `values`: `fillText("{count} kayıt", { count: 3 })`
 * is "3 kayıt". A placeholder without a value is left as written, so a missing value shows
 * instead of vanishing.
 */
const fillText = (
  template: string,
  values: Readonly<Record<string, string | number>>
): string =>
  template.replace(PLACEHOLDER, (placeholder, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder
  );

export type { TextOverrides };
export { fillText, mergeTexts };
