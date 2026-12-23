import { useEffect } from "react";
import type { ReactElement } from "react";
import { ChevronLeft } from "react-bootstrap-icons";

import { useNavigation } from "../navigation/navigation";
import { hasOpenDialog } from "../platform/has-open-dialog";
import { useAppKit } from "../provider/app-kit-provider";
import { isBackKey } from "./back-key";

/**
 * Back of a window without a shell (8.14): the top bar that holds it is not there, so a screen that
 * went on to another would have no way back. Nothing on the window's own screen.
 */
const WindowBack = (): ReactElement | null => {
  const { back, canGoBack } = useNavigation();
  const { labels } = useAppKit();
  useEffect(() => {
    if (!canGoBack) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || hasOpenDialog() || !isBackKey(event))
        return;
      event.preventDefault();
      back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [back, canGoBack]);
  if (!canGoBack) return null;
  return (
    <button
      type="button"
      className="hd-shell-back"
      data-qa-back="history"
      onClick={back}
      aria-label={labels.page.back}
      title={labels.page.backHint}
    >
      <ChevronLeft aria-hidden="true" />
    </button>
  );
};

export { WindowBack };
