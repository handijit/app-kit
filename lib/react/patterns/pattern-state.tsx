import {
  Button,
  EmptyState,
  Skeleton,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";
import { ExclamationTriangle } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

/** A pattern's empty state: its title, a sentence and the way on ("Yeni kayıt (⌘N)"). */
type EmptyContent = { title: string; description?: string; action?: ReactNode };

/** The four states every pattern has; the pattern draws its content in the last. */
type PatternStateProps = {
  isLoading?: boolean;
  /**
   * Why the content could not be loaded, as one sentence with what to do ("Liste yüklenemedi:
   * bağlantı yok. Yeniden deneyin."); shown alone with a retry. Empty: the kit's sentence.
   */
  error?: string | null;
  onRetry?: () => void;
  /** Closes the tab the failed screen stands in (a record that is gone); drawn beside the retry. */
  onClose?: (() => void) | undefined;
  /** Whether there is nothing to show (and the empty state stands in for the content). */
  isEmpty?: boolean;
  empty?: EmptyContent;
  /** The loading skeleton's rows. Default 6. */
  skeletonRows?: number;
  children: ReactNode;
};

/**
 * Loading (a skeleton, `aria-busy`), failed (the reason and a retry, `role="alert"`), empty
 * (ui's `EmptyState`) or the content. A failure wins over loading: a reload that failed says so.
 */
const PatternState = ({
  isLoading = false,
  error = null,
  onRetry,
  onClose,
  isEmpty = false,
  empty,
  skeletonRows = 6,
  children,
}: PatternStateProps): ReactElement => {
  const { labels, reloadAll } = useAppKit();
  const words = labels.states;
  const retry = onRetry ?? reloadAll;
  if (error !== null) {
    // One sentence (1.8, TASARIM §3): the screen's own when it gives one, else the kit's. The two
    // were joined before, and a screen that wrote a whole sentence showed two.
    return (
      <div className="hd-pattern-state" role="alert">
        <ExclamationTriangle aria-hidden="true" />
        <p>{error === "" ? words.failed : error}</p>
        {retry !== undefined && (
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={retry}
          >
            {words.retry}
          </Button>
        )}
        {onClose !== undefined && (
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={onClose}
          >
            {labels.shell.closeThisTab}
          </Button>
        )}
      </div>
    );
  }
  if (isLoading)
    return (
      <div
        className="hd-pattern-state hd-pattern-state--loading"
        aria-busy="true"
      >
        <span className="hd-visually-hidden">{words.loading}</span>
        {Array.from({ length: skeletonRows }, (_, index) => (
          <Skeleton key={index} height={16} />
        ))}
      </div>
    );
  if (isEmpty)
    return (
      <div className="hd-pattern-state">
        <EmptyState
          title={empty?.title ?? words.empty}
          description={empty?.description}
          action={empty?.action}
        />
      </div>
    );
  return <>{children}</>;
};

export type { EmptyContent, PatternStateProps };
export { PatternState };
