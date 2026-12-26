import { Button, Tooltip } from "@handijitcom/ui";
import type { ComponentProps, MouseEvent, ReactElement, Ref } from "react";

import { NEW_RECORD_ATTRIBUTE } from "../keymap/new-record";
import { useWorking } from "../working/use-working";
import { useReadOnly } from "./read-only-provider";

type WriteButtonProps = Omit<ComponentProps<typeof Button>, "onClick"> & {
  /**
   * 8.25.1: when it answers a promise the button is at work until then: it takes no second press,
   * and a rejection is said in a notice.
   */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<void>;
  /** The button element (React 19 passes `ref` as a prop). */
  ref?: Ref<HTMLButtonElement>;
  /**
   * 7.3: `false` for a button that only reads, prints or exports, in a place that draws its
   * actions alike: it stays open while the program is read-only. Default true.
   */
  isWrite?: boolean;
  /** 8.19: the screen's "Yeni …" button: Ctrl+N presses it (`ProgramFrame newRecordKey`). */
  isNew?: boolean;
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
  isNew = false,
  isLoading,
  onClick,
  ...given
}: WriteButtonProps): ReactElement => {
  const { isWorking, start } = useWorking();
  const props = {
    ...given,
    ...(isNew ? { [NEW_RECORD_ATTRIBUTE]: "" } : {}),
    isLoading: isWorking("press") || isLoading,
    ...(onClick === undefined
      ? {}
      : {
          onClick: (event: MouseEvent<HTMLButtonElement>) =>
            void start("press", () => onClick(event)),
        }),
  };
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
