import type { ReactElement, ReactNode } from "react";
import { ChevronLeft } from "react-bootstrap-icons";

import { useOptionalNavigation } from "../navigation/navigation";
import { useAppKit } from "../provider/app-kit-provider";
import { useFooterClearance } from "../shell/footer-clearance";

type PageProps = {
  /** The screen's title. */
  title: ReactNode;
  /** One line under the title: what the screen shows or the record's key facts. */
  subtitle?: ReactNode;
  /** Buttons on the right of the title row; the primary action last. */
  actions?: ReactNode;
  /** The row under the title: search, filters, segmented views. */
  toolbar?: ReactNode;
  /** A back arrow before the title (detail screens), while there is a way back. */
  hasBack?: boolean;
  /** `fill`: the body stretches (lists); `scroll`: the body grows and the content scrolls (forms). */
  layout?: "fill" | "scroll";
  /** The body. */
  children: ReactNode;
  /**
   * The action bar at the screen's foot (totals, Save, Confirm): it stays at the bottom while the
   * body scrolls, and inside `AppShell` the notices stand above it instead of covering it.
   */
  footer?: ReactNode;
  /** `data-testid` of the section. */
  testId?: string;
};

/** The frame of every screen: title row, optional toolbar, body, optional action bar. */
const Page = ({
  title,
  subtitle,
  actions,
  toolbar,
  hasBack = false,
  layout = "fill",
  children,
  footer,
  testId,
}: PageProps): ReactElement => {
  const navigation = useOptionalNavigation();
  const footerRef = useFooterClearance<HTMLElement>();
  const { labels } = useAppKit();
  return (
    <section className={`hd-page hd-page--${layout}`} data-testid={testId}>
      <header className="hd-page__head">
        <div className="hd-page__heading">
          {hasBack && navigation?.canGoBack === true && (
            <button
              type="button"
              className="hd-page__back"
              onClick={navigation.back}
              aria-label={labels.page.back}
              title={labels.page.backHint}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
          )}
          <div className="hd-page__titles">
            <h2 className="hd-page__title">{title}</h2>
            {subtitle !== undefined && (
              <p className="hd-page__subtitle">{subtitle}</p>
            )}
          </div>
        </div>
        {actions !== undefined && (
          <div className="hd-page__actions">{actions}</div>
        )}
      </header>
      {toolbar !== undefined && (
        <div className="hd-page__toolbar">{toolbar}</div>
      )}
      <div className="hd-page__body">{children}</div>
      {footer !== undefined && (
        <footer ref={footerRef} className="hd-page__footer">
          {footer}
        </footer>
      )}
    </section>
  );
};

export type { PageProps };
export { Page };
