import { Button, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type MoreRowsProps = {
  /** What is on the screen ("232 kayıttan ilk 100 tanesi"). */
  children: ReactNode;
  /** Reads the next rows; none when every row is on the screen. */
  onMore?: (() => void) | undefined;
};

/**
 * The line under a list that is drawn a part at a time: how much of it is on the screen and the
 * button that brings the rest (8.15). A `TableCard`'s `footer`, or under a table of your own.
 */
const MoreRows = ({ children, onMore }: MoreRowsProps): ReactElement => {
  const { labels } = useAppKit();
  return (
    <div className="hd-more-rows">
      <span>{children}</span>
      {onMore !== undefined && (
        <Button
          type="button"
          variant={UIVariant.GHOST}
          size={UISize.SMALL}
          onClick={onMore}
        >
          {labels.templates.list.showMore}
        </Button>
      )}
    </div>
  );
};

export type { MoreRowsProps };
export { MoreRows };
