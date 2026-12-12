import { Button, Tooltip } from "@handijitcom/ui";
import type { ComponentProps, ReactElement, Ref } from "react";

import { useReadOnly } from "./read-only-provider";

type WriteButtonProps = ComponentProps<typeof Button> & {
  /** The button element (React 19 passes `ref` as a prop). */
  ref?: Ref<HTMLButtonElement>;
};

/**
 * A button that writes. While the program is read-only (the trial or the subscription is over)
 * it is greyed and its tooltip says why, so nobody runs into main's refusal; otherwise it is
 * `@handijitcom/ui`'s `Button` as given.
 */
const WriteButton = ({
  disabled,
  ref,
  ...props
}: WriteButtonProps): ReactElement => {
  const readOnly = useReadOnly();
  if (readOnly === null)
    return <Button ref={ref} disabled={disabled} {...props} />;
  return (
    <Tooltip content={readOnly.tooltip}>
      {/* A disabled button takes no pointer: the wrapper receives the hover for the tooltip. */}
      <span className="hd-write-button" data-read-only="">
        <Button ref={ref} {...props} disabled />
      </span>
    </Tooltip>
  );
};

export type { WriteButtonProps };
export { WriteButton };
