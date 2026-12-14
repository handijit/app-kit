import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type TrialNoticeProps = {
  /** Whole days of the trial left. */
  daysLeft: number;
  /** Opens the subscription (the program's plans). */
  onSubscribe: () => void;
  testId?: string;
};

/**
 * The trial's line at the sidebar's foot (2.0, the approved canvas): "Deneme sürümü: 6 gün kaldı"
 * and "Abone ol", on a quiet box under Settings and Help. Given to `AppShell`'s `footer`.
 */
const TrialNotice = ({
  daysLeft,
  onSubscribe,
  testId,
}: TrialNoticeProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.trial;
  return (
    <div className="hd-trial" data-testid={testId}>
      <span>
        {words.lead} <strong>{words.days(daysLeft)}</strong> {words.left}
      </span>
      <button
        type="button"
        className="hd-trial__subscribe"
        onClick={onSubscribe}
      >
        {words.subscribe}
      </button>
    </div>
  );
};

export type { TrialNoticeProps };
export { TrialNotice };
