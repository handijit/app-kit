/** The answer to "Kaydedilmemiş değişiklikler var" when a window is closed. */
type UnloadAnswer = "leave" | "stay";

/** The part of a window the quit needs (Electron's `BrowserWindow`). */
type QuitWindow = {
  isDestroyed: () => boolean;
  close: () => void;
  once: (event: "closed", listener: () => void) => unknown;
};

type QuitSequenceOptions = {
  /** The windows open now (`BrowserWindow.getAllWindows`). */
  windows: () => readonly QuitWindow[];
  /** Closes what runs behind the windows: the connector queue, the data process. */
  stop: () => Promise<unknown>;
  /** Ends the program (`app.quit`). */
  quit: () => void;
  /** How long a stuck `stop` may hold the quit. Default 5000 ms. */
  stopTimeoutMs?: number;
};

type QuitSequence = {
  /** `app.on("before-quit")`: holds the quit until the windows are closed. */
  onBeforeQuit: (event: { preventDefault: () => void }) => void;
  /** A window kept its unsaved work: the quit is off, the program goes on as it was. */
  onStay: () => void;
};

/**
 * The order of a quit: the windows close first (each may keep its unsaved work, which calls the
 * quit off), and only once they all closed does the data process close its database and the
 * program end. Closing the database first would leave a window that stayed without its data; a
 * clean close leaves no "open" mark, so the next start need not check the whole file.
 */
const createQuitSequence = ({
  windows,
  stop,
  quit,
  stopTimeoutMs = 5000,
}: QuitSequenceOptions): QuitSequence => {
  let state: "idle" | "closing" | "stopping" | "done" = "idle";
  let attempt = 0;

  const stopThenQuit = (): void => {
    state = "stopping";
    void Promise.race([
      stop().catch(() => undefined),
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(undefined);
        }, stopTimeoutMs);
      }),
    ]).finally(() => {
      state = "done";
      quit();
    });
  };

  return {
    onBeforeQuit: (event) => {
      if (state === "done") return;
      event.preventDefault();
      if (state !== "idle") return;
      state = "closing";
      attempt += 1;
      const current = attempt;
      const open = windows().filter((window) => !window.isDestroyed());
      let left = open.length;
      if (left === 0) {
        stopThenQuit();
        return;
      }
      for (const window of open)
        window.once("closed", () => {
          left -= 1;
          if (left === 0 && state === "closing" && current === attempt)
            stopThenQuit();
        });
      for (const window of open) window.close();
    },
    onStay: () => {
      if (state === "closing") state = "idle";
    },
  };
};

export type { QuitSequence, QuitSequenceOptions, QuitWindow, UnloadAnswer };
export { createQuitSequence };
