import { IconButton } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";
import { Lightbulb, XLg } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

type ContextualTipProps = {
  /** A short title ("Kalemleri sürükleyin"). */
  title: string;
  /** One or two sentences. */
  children: ReactNode;
  /** Closes it for good: the program keeps the tip's id as seen. */
  onDismiss: () => void;
  testId?: string;
};

/**
 * A screen's tip (TASARIM §11): at most one per screen, shown the first time, closable, never in
 * the way of the work. The program shows it while the tip's id is not stored as seen.
 */
const ContextualTip = ({
  title,
  children,
  onDismiss,
  testId,
}: ContextualTipProps): ReactElement => {
  const { labels } = useAppKit();
  return (
    <aside className="hd-tip" data-testid={testId}>
      <Lightbulb className="hd-tip__icon" aria-hidden="true" />
      <div className="hd-tip__text">
        <p className="hd-tip__title">{title}</p>
        <div className="hd-tip__body">{children}</div>
      </div>
      <IconButton
        icon={<XLg aria-hidden="true" />}
        label={labels.templates.tip.dismiss}
        variant="ghost"
        size="sm"
        onClick={onDismiss}
      />
    </aside>
  );
};

export type { ContextualTipProps };
export { ContextualTip };
