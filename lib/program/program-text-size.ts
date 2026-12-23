import { TEXT_SIZES } from "@handijitcom/app-kit";
import type { TextSize } from "@handijitcom/app-kit";
import type { Handlers } from "@handijitcom/electron/main";
import { z } from "zod";

import type { PROGRAM_CONTRACT } from "./program-contract";

/** The size chosen on this computer. */
const textSizeSchema = z.object({
  textSize: z.enum(TEXT_SIZES).default("normal"),
});
type TextSizeValue = z.infer<typeof textSizeSchema>;

/** How much larger than drawn each size is; at the largest a window of 1280 still keeps its menu. */
const TEXT_SIZE_FACTORS: Readonly<Record<TextSize, number>> = Object.freeze({
  small: 0.9,
  normal: 1,
  large: 1.15,
  "extra-large": 1.24,
});

/** The part of a `BrowserWindow` that is made larger. */
type SizedWindow = {
  readonly isDestroyed: () => boolean;
  readonly webContents: {
    readonly on: (event: "did-navigate", listener: () => void) => unknown;
    readonly getURL: () => string;
    readonly setZoomFactor: (factor: number) => void;
  };
};

type ProgramTextSizeOptions = {
  /** Opens once the app is ready. */
  readonly store: () => {
    readonly get: () => TextSizeValue;
    readonly set: (patch: TextSizeValue) => Promise<TextSizeValue>;
  };
  /** Whether an address is the program's own page: a printout's window keeps its size. */
  readonly isPage: (url: string) => boolean;
};

type ProgramTextSize = {
  readonly handlers: Pick<
    Handlers<typeof PROGRAM_CONTRACT>,
    "program:text-size" | "program:set-text-size"
  >;
  /** Keeps a size and draws every open window in it. */
  readonly set: (size: TextSize) => Promise<TextSize>;
  /** A new window: sized as soon as its page is there, before it is shown. */
  readonly watch: (window: SizedWindow) => void;
  readonly forget: (window: SizedWindow) => void;
};

/**
 * "Yazı boyutu" (8.16): the program's pages drawn larger or smaller as a whole, letters, buttons and
 * pictures together. A printed document has a window of its own, which is never resized.
 */
const createProgramTextSize = ({
  store,
  isPage,
}: ProgramTextSizeOptions): ProgramTextSize => {
  const windows = new Set<SizedWindow>();
  const apply = (window: SizedWindow): void => {
    if (window.isDestroyed() || !isPage(window.webContents.getURL())) return;
    window.webContents.setZoomFactor(TEXT_SIZE_FACTORS[store().get().textSize]);
  };
  const set = async (size: TextSize): Promise<TextSize> => {
    const { textSize } = await store().set({ textSize: size });
    for (const window of windows) apply(window);
    return textSize;
  };
  const handlers: ProgramTextSize["handlers"] = {
    "program:text-size": () => store().get().textSize,
    "program:set-text-size": ({ size }) => set(size),
  };
  return {
    handlers,
    set,
    watch: (window) => {
      windows.add(window);
      window.webContents.on("did-navigate", () => apply(window));
    },
    forget: (window) => {
      windows.delete(window);
    },
  };
};

export type { ProgramTextSize, ProgramTextSizeOptions, SizedWindow };
export { createProgramTextSize, TEXT_SIZE_FACTORS, textSizeSchema };
