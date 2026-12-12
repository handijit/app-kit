import { useEffect } from "react";
import type { ReactElement } from "react";

import { holdWhileLoading } from "./early-input-store";

/**
 * What a screen shows while its code loads (a `React.lazy` screen's `Suspense` fallback):
 * nothing, for the few milliseconds it takes. The shortcuts and characters typed meanwhile (⌘2
 * then ⌘N as fast as a person can, and the name typed after it) are held and handed to the
 * screen once it is there, so none is lost to the loading.
 */
const ScreenLoading = (): ReactElement | null => {
  useEffect(() => holdWhileLoading(), []);
  return null;
};

export { ScreenLoading };
