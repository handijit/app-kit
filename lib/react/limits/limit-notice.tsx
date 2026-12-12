import { Alert, Button, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type LimitNoticeProps = {
  /** Main's sentence (`messageOf` of the refusal): which limit, and what is left. */
  message: string;
  /** The way on: the license package's purchase. */
  onSubscribe: () => void;
  /** The title; default "Deneme sınırına ulaştınız". */
  title?: string;
};

/**
 * Why main refused a write at a trial limit (`LIMIT_REACHED`, `NOT_ENTITLED`), and the way on:
 * subscribing. An engine's screen shows it where the write was refused; the program passes the
 * subscribe action, so the screen needs no subscription package.
 */
const LimitNotice = ({
  message,
  onSubscribe,
  title,
}: LimitNoticeProps): ReactElement => {
  const { labels } = useAppKit();
  return (
    <Alert
      tone="warning"
      title={title ?? labels.limits.title}
      action={
        <Button
          variant={UIVariant.ACCENT}
          size={UISize.SMALL}
          onClick={onSubscribe}
        >
          {labels.limits.subscribe}
        </Button>
      }
    >
      {message}
    </Alert>
  );
};

export type { LimitNoticeProps };
export { LimitNotice };
