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
  /** Why the content could not be loaded; shown with a retry. */
  error?: string | null;
  onRetry?: () => void;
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
  isEmpty = false,
  empty,
  skeletonRows = 6,
  children,
}: PatternStateProps): ReactElement => {
  const { labels, reloadAll } = useAppKit();
  const words = labels.states;
  const retry = onRetry ?? reloadAll;
  if (error !== null) {
    const detail = error !== "" && error !== words.failed ? error : null;
    return (
      <div className="hd-pattern-state" role="alert">
        <ExclamationTriangle aria-hidden="true" />
        <p>
          {words.failed}
          {detail !== null && <> {detail}</>}
        </p>
        {retry !== undefined && (
          <Button
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={retry}
          >
            {words.retry}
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
