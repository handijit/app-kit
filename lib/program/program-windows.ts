import {
  createSecureWindow,
  createWindowState,
} from "@handijitcom/electron/main";
import type { AppContext, SettingsStore } from "@handijitcom/electron/main";
import type { BrowserWindow } from "electron";
import { z } from "zod";

/** A window of the program beside its own (a kitchen's screen on a second monitor). */
type ProgramWindowOptions = {
  /** One window per id: opening it again brings it to the front. Its place is kept by this name. */
  readonly id: string;
  /** Its route, one step ("/mutfak"), a key of `ProgramFrame`'s `windows`. */
  readonly path: string;
  /** The window's title ("Mutfak ekranı"). */
  readonly title: string;
};

/** Where each window was, by its id. */
const windowPlacesSchema = z.object({
  windows: z.record(z.string(), z.unknown()).default({}),
});
type WindowPlaces = z.infer<typeof windowPlacesSchema>;

type ProgramWindowsOptions = {
  readonly preload: string;
  readonly policy: AppContext<never>["policy"];
  readonly places: () => Pick<SettingsStore<WindowPlaces>, "get" | "set">;
  /** Whether the records are open and the computer has its license: the own window asks for both. */
  readonly isReady: () => boolean;
  readonly onError: (cause: unknown) => void;
};

/** The program's windows beside its own. */
type ProgramWindows = {
  /** Opens the window or brings it to the front; null while the program itself is not ready. */
  readonly open: (
    options: ProgramWindowOptions
  ) => Promise<BrowserWindow | null>;
  readonly list: () => readonly BrowserWindow[];
  /** The window a page's call came from, by its page's id; undefined for the program's own. */
  readonly find: (page: number) => BrowserWindow | undefined;
  readonly closeAll: () => void;
};

/** One step below the root: the page's own files are asked for beside it. */
const WINDOW_PATH = /^\/[a-z0-9][a-z0-9-]*$/;

const bringForward = (window: BrowserWindow): void => {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
};

/**
 * The program's further windows (8.14): the same page and preload under the same rules
 * (`createSecureWindow`), each opened where it was left, or on the main display when that monitor is
 * gone. They live as long as the program's own window.
 */
const createProgramWindows = ({
  preload,
  policy,
  places,
  isReady,
  onError,
}: ProgramWindowsOptions): ProgramWindows => {
  const windows = new Map<string, BrowserWindow>();
  /** Two quick clicks open one window. */
  const opening = new Map<string, Promise<BrowserWindow | null>>();

  const create = async ({
    id,
    path,
    title,
  }: ProgramWindowOptions): Promise<BrowserWindow | null> => {
    const state = await createWindowState({
      store: {
        get: () => places().get().windows[id],
        set: (place) =>
          places().set({ windows: { ...places().get().windows, [id]: place } }),
      },
      onError,
    });
    // The program may have been closing meanwhile.
    if (!isReady()) return null;
    const window = createSecureWindow({
      preload,
      policy,
      path,
      title,
      ...state.bounds(),
      onLoadError: onError,
    });
    // The page's own title is the program's name.
    window.on("page-title-updated", (event) => event.preventDefault());
    state.track(window);
    windows.set(id, window);
    window.once("closed", () => windows.delete(id));
    return window;
  };

  return {
    open: async (options) => {
      const { id, path } = options;
      if (id === "" || !WINDOW_PATH.test(path))
        throw new TypeError(
          `openWindow: ${JSON.stringify({ id, path })} needs an id and a path of one step, like "/mutfak"`
        );
      if (!isReady()) return null;
      const open = windows.get(id);
      if (open !== undefined) {
        bringForward(open);
        return open;
      }
      const pending =
        opening.get(id) ?? create(options).finally(() => opening.delete(id));
      opening.set(id, pending);
      return pending;
    },
    list: () => [...windows.values()],
    find: (page) =>
      [...windows.values()].find(({ webContents }) => webContents.id === page),
    closeAll: () => {
      for (const window of [...windows.values()]) window.close();
    },
  };
};

export type { ProgramWindowOptions, ProgramWindows, WindowPlaces };
export { createProgramWindows, windowPlacesSchema };
