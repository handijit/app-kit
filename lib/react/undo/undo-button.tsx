import {
  failureText,
  formatShortcut,
  matchesShortcut,
} from "@handijitcom/app-kit";
import { IconButton, toast, Tooltip } from "@handijitcom/ui";
import { useCallback, useEffect, useState } from "react";
import type { ReactElement } from "react";
import { ArrowCounterclockwise } from "react-bootstrap-icons";

import { isTypingTarget } from "../early-input/early-input";
import { currentPlatform } from "../keymap/use-shortcuts";
import { hasOpenDialog } from "../platform/has-open-dialog";
import { useAppKit } from "../provider/app-kit-provider";

/** A step the undo stack can take back (`@handijitcom/data`'s `UndoStep`). */
type UndoStepLike = { label: string };

type UndoButtonProps = {
  /** The step `undo` would take back now (`peek()`, read again after every write); null: none. */
  step: UndoStepLike | null;
  /**
   * Takes it back (main's `undo()`). A rejection's sentence is shown: someone changed the record
   * since (`VERSION_CONFLICT`), a final document (`DOCUMENT_FINAL`).
   */
  onUndo: () => Promise<UndoStepLike | null>;
  /** Whether ⌘Z / Ctrl+Z outside a text field undoes too. Default true. */
  hasShortcut?: boolean;
  /** The shortcut. Default "Mod+Z". */
  shortcut?: string;
};

/**
 * "Geri al: Cari kart düzenlendi" in the toolbar (data contract §9.3): the step comes from the
 * file's undo stack, the shortcut works anywhere but in a text field (which has its own undo)
 * and under a dialog, and the result is a notice — "Geri alındı: …", or why it could not be.
 */
const UndoButton = ({
  step,
  onUndo,
  hasShortcut = true,
  shortcut = "Mod+Z",
}: UndoButtonProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.undo;
  const [isUndoing, setUndoing] = useState(false);
  const run = useCallback((): void => {
    if (step === null || isUndoing) return;
    setUndoing(true);
    onUndo()
      .then((done) => {
        toast.success(words.done((done ?? step).label));
      })
      .catch((cause: unknown) => {
        toast.error(failureText(words.failed, cause));
      })
      .finally(() => {
        setUndoing(false);
      });
  }, [step, isUndoing, onUndo, words]);

  useEffect(() => {
    if (!hasShortcut) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        hasOpenDialog() ||
        isTypingTarget(event.target)
      )
        return;
      if (!matchesShortcut(event, shortcut, currentPlatform())) return;
      event.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [hasShortcut, shortcut, run]);

  const label = step === null ? words.nothing : words.action(step.label);
  return (
    <Tooltip
      content={
        hasShortcut
          ? `${label} (${formatShortcut(shortcut, currentPlatform())})`
          : label
      }
    >
      <IconButton
        icon={<ArrowCounterclockwise aria-hidden="true" />}
        label={label}
        disabled={step === null || isUndoing}
        onClick={run}
      />
    </Tooltip>
  );
};

export type { UndoButtonProps, UndoStepLike };
export { UndoButton };
