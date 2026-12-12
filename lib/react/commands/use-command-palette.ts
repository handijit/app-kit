import { useCallback, useState } from "react";

type CommandPaletteOptions = {
  /** Nothing may open over a lock screen: while true the palette stays shut. */
  isBlocked?: boolean;
};

/** The props `@handijitcom/ui`'s `CommandPalette` takes from this hook. */
/** The palette's key: Ctrl+Shift+P (⇧⌘P on a Mac); Ctrl+K is the global search's. */
const COMMAND_PALETTE_HOTKEY = "mod+shift+p";

type CommandPaletteProps = {
  /** Open, unless blocked. */
  isOpen: boolean;
  /** ui's `hotkey`: Ctrl+Shift+P (⇧⌘P) opens and closes it. */
  hotkey: string;
  /** The palette's own hotkey opens it (unless blocked). */
  onOpen: () => void;
  /** Closes it; the next opening starts with an empty search. */
  onClose: () => void;
};

type CommandPaletteState = {
  /** Whether the palette is open. */
  isOpen: boolean;
  /** Opens it (the toolbar's command button), unless blocked. */
  open: () => void;
  /** Closes it. */
  close: () => void;
  /** The palette's `key`: a new one after every close. */
  paletteKey: number;
  /** Spread on the palette: `<CommandPalette key={paletteKey} {...paletteProps} />`. */
  paletteProps: CommandPaletteProps;
};

/**
 * The state of a program's command palette. Every closing gives the palette a new `key`, so
 * the words typed last time are not in front of the next command (typing would add to them),
 * and a blocked palette (a locked session) neither opens nor stays open.
 */
const useCommandPalette = ({
  isBlocked = false,
}: CommandPaletteOptions = {}): CommandPaletteState => {
  const [isOpen, setOpen] = useState(false);
  const [paletteKey, setPaletteKey] = useState(0);
  // A block (a lock) closes an open palette for good: when it lifts, nothing reopens with the
  // words typed before it (state adjusted while rendering).
  const [wasBlocked, setWasBlocked] = useState(isBlocked);
  if (wasBlocked !== isBlocked) {
    setWasBlocked(isBlocked);
    if (isBlocked && isOpen) {
      setOpen(false);
      setPaletteKey((value) => value + 1);
    }
  }
  const open = useCallback(() => setOpen(!isBlocked), [isBlocked]);
  const close = useCallback(() => {
    setOpen(false);
    setPaletteKey((value) => value + 1);
  }, []);
  const shown = isOpen && !isBlocked;
  return {
    isOpen: shown,
    open,
    close,
    paletteKey,
    paletteProps: {
      isOpen: shown,
      hotkey: COMMAND_PALETTE_HOTKEY,
      onOpen: open,
      onClose: close,
    },
  };
};

export type { CommandPaletteOptions, CommandPaletteProps, CommandPaletteState };
export { useCommandPalette };
