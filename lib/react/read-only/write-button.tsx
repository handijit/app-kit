import { Button, Tooltip } from "@handijitcom/ui";
import type { ComponentProps, ReactElement, Ref } from "react";

import { useReadOnly } from "./read-only-provider";

type WriteButtonProps = ComponentProps<typeof Button> & {
  /** The button element (React 19 passes `ref` as a prop). */
  ref?: Ref<HTMLButtonElement>;
  /**
   * 7.3: `false` for a button that only reads, prints or exports, in a place that draws its
   * actions alike: it stays open while the program is read-only. Default true.
   */
  isWrite?: boolean;
};

/**
 * A button that writes. While the program is read-only (its license is not in force)
 * it is greyed and its tooltip says why, so nobody runs into main's refusal; otherwise it is
 * `@handijitcom/ui`'s `Button` as given.
 */
const WriteButton = ({
  disabled,
  ref,
  isWrite = true,
  ...props
}: WriteButtonProps): ReactElement => {
  const readOnly = useReadOnly();
  if (readOnly === null || !isWrite)
    return <Button type="button" ref={ref} disabled={disabled} {...props} />;
  return (
    <Tooltip content={readOnly.tooltip}>
      {/* A disabled button takes no pointer: the wrapper receives the hover for the tooltip. */}
      <span className="hd-write-button" data-read-only="">
        <Button
          type="button"
          ref={ref}
          {...props}
          disabled
          disabledReason={undefined}
        />
      </span>
    </Tooltip>
  );
};

export type { WriteButtonProps };
export { WriteButton };
