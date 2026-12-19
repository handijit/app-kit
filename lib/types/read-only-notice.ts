/**
 * Why the program is read-only right now, as the shell shows it: the banner's line and the
 * tooltip of a greyed write. The program derives it from its license state
 * (`@handijitcom/license`'s `readOnlyNoticeOf`); the shell only draws it.
 */
type ReadOnlyNotice = {
  /** One line: what happened and that the records are safe. */
  message: string;
  /** The tooltip of a greyed write button. */
  tooltip: string;
};

export type { ReadOnlyNotice };
