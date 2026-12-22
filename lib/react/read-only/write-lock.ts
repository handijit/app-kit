import { isPrintAction } from "@handijitcom/ui";

import { useReadOnly } from "./read-only-provider";

/** An action a template draws, as far as the read-only mode asks. */
type LockableAction = {
  label: string;
  /** Whether it writes; a template says what it takes without it. */
  isWrite?: boolean;
};

/**
 * Whether a page's main action ("Yeni …") writes: it does unless it says otherwise or prints
 * ("Saha formlarını yazdır"). Reading, printing and exports stay open (ORTAK §11).
 */
const isWriteAction = ({ label, isWrite }: LockableAction): boolean =>
  isWrite ?? !isPrintAction({ id: "", label });

/** What of a menu item or a next step the read-only mode changes. */
type LockableItem = {
  isWrite?: boolean;
  isDanger?: boolean;
  isDisabled?: boolean;
  disabledReason?: string;
};

/**
 * Greys an action of a record while the program is read-only, with the reason: one marked
 * `isWrite`, and a destructive one unless it is marked `isWrite: false`. Any other is left as it
 * is, for the template cannot know that "Teklifi aç" only opens.
 */
const useWriteLock = (): (<Item extends LockableItem>(item: Item) => Item) => {
  const readOnly = useReadOnly();
  return (item) =>
    readOnly !== null && (item.isWrite ?? item.isDanger === true)
      ? { ...item, isDisabled: true, disabledReason: readOnly.tooltip }
      : item;
};

export type { LockableAction };
export { isWriteAction, useWriteLock };
