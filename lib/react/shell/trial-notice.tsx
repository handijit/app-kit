import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type TrialNoticeProps = {
  /** Whole days of the trial left. */
  daysLeft: number;
  /** Opens the subscription (the program's plans). */
  onSubscribe: () => void;
  /**
   * A purchase opened in the browser and awaited (3.0): "Ödeme bekleniyor." (the full sentence
   * as its tooltip) and "Vazgeç", which stops waiting, instead of "Abone ol".
   */
  pending?: { onCancel: () => void };
  testId?: string;
};

/**
 * The trial's line at the sidebar's foot (2.0, the approved canvas): "Deneme sürümü: 6 gün kaldı"
 * and "Abone ol" (or, while a purchase is awaited, "Ödeme bekleniyor." and "Vazgeç"), on a quiet
 * box under Settings and Help. Given to `AppShell`'s `footer`.
 */
const TrialNotice = ({
  daysLeft,
  onSubscribe,
  pending,
  testId,
}: TrialNoticeProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.trial;
  return (
    <div className="hd-trial" data-testid={testId}>
      <span>
        {words.lead} <strong>{words.days(daysLeft)}</strong> {words.left}
      </span>
      {pending === undefined ? (
        <button
          type="button"
          className="hd-trial__subscribe"
          onClick={onSubscribe}
        >
          {words.subscribe}
        </button>
      ) : (
        <span className="hd-trial__pending">
          <span title={words.pendingHint}>{words.pending}</span>
          <button
            type="button"
            className="hd-trial__subscribe"
            onClick={pending.onCancel}
          >
            {words.cancel}
          </button>
        </span>
      )}
    </div>
  );
};

export type { TrialNoticeProps };
export { TrialNotice };
