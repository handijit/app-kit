import type { ReadOnlyNotice } from "@handijitcom/app-kit";
import type { ReactElement, ReactNode } from "react";
import { Lock } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";
import { useReadOnly } from "./read-only-provider";

type ReadOnlyBannerProps = {
  /** Why the program is read-only (default the `ReadOnlyProvider`'s notice). */
  notice?: ReadOnlyNotice | null;
  /**
   * The ways on, drawn at the strip's end: the license package's buttons (subscribe, sign in,
   * check again). The shell draws the strip; what the buttons do is the license's business.
   */
  actions?: ReactNode;
};

/**
 * The calm strip over the content while the program is read-only: what happened, that the
 * records are safe, and the ways on the program gives it. It never covers the work; main
 * refuses the writes. Nothing is drawn while writing is allowed.
 */
const ReadOnlyBanner = ({
  notice: given,
  actions,
}: ReadOnlyBannerProps): ReactElement | null => {
  const fromProvider = useReadOnly();
  const { labels } = useAppKit();
  const notice = given === undefined ? fromProvider : given;
  if (notice === null) return null;
  return (
    <div
      className="hd-read-only-banner"
      role="status"
      aria-label={labels.readOnly.label}
      data-testid="read-only-banner"
    >
      <Lock aria-hidden="true" className="hd-read-only-banner__icon" />
      <p className="hd-read-only-banner__text">{notice.message}</p>
      {actions !== undefined && (
        <div className="hd-read-only-banner__actions">{actions}</div>
      )}
    </div>
  );
};

export type { ReadOnlyBannerProps };
export { ReadOnlyBanner };
