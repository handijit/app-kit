import { Button, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type ContextualTipProps = {
  /** A short title; default `templates.tip.title` ("İpucu"). */
  title?: string;
  /** A second way on beside "Anladım" ("Kısa tur"). */
  action?: { label: string; onClick: () => void };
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
  action,
  children,
  onDismiss,
  testId,
}: ContextualTipProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.tip;
  // 2.0, the approved canvas: a dark card (the dark theme's island), "Anladım" and a second way on.
  return (
    <aside className="hd-tip" data-theme="dark" data-testid={testId}>
      <p className="hd-tip__title">{title ?? words.title}</p>
      <div className="hd-tip__body">{children}</div>
      <div className="hd-tip__actions">
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.SMALL}
          onClick={onDismiss}
        >
          {words.dismiss}
        </Button>
        {action !== undefined && (
          <Button
            type="button"
            variant={UIVariant.GHOST}
            size={UISize.SMALL}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        )}
      </div>
    </aside>
  );
};

export type { ContextualTipProps };
export { ContextualTip };
