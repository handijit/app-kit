import { focusFirstUnreadable, useUi } from "@handijitcom/ui";
import { useCallback } from "react";

/**
 * Asked before a form saves: the sentence when a number field in `root` holds a text that is no
 * number ("12,5,5"), which then takes the focus; null when every number reads. Its value is null,
 * so the save would keep an empty field in place of what was typed.
 */
const useUnreadableCheck = (): ((root: ParentNode | null) => string | null) => {
  const text = useUi().labels?.dataTable?.unreadable ?? "";
  return useCallback(
    (root) => (focusFirstUnreadable(root) ? text : null),
    [text]
  );
};

export { useUnreadableCheck };
