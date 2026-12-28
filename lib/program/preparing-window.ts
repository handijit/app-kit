import { readdirSync } from "node:fs";

import type { BrowserWindow, BrowserWindowConstructorOptions } from "electron";

/** How long after its launch the program may still be without a window. */
const PATIENCE_MS = 1_500;
const LOOK_MS = 250;

/** A test's launch that wants to see the window: a test takes the first window for the program's own. */
const PREPARING_SWITCH = "handijit-preparing-window";

const PREPARING_TEXTS = Object.freeze({
  title: "Kayıtlarınız yeni sürüme hazırlanıyor.",
  note: "Lütfen programı kapatmayın.",
});

/** ui's tokens (`tokens.json`; a test compares them): this page comes before the program's own. */
const PREPARING_COLOURS = Object.freeze({
  light: Object.freeze({
    surface: "#ffffff",
    text: "#091122",
    "text-2": "#515b6e",
    border: "#dee3ed",
    primary: "#2661fa",
  }),
  dark: Object.freeze({
    surface: "#0f1727",
    text: "#f1f3f9",
    "text-2": "#bac1d0",
    border: "#283145",
    primary: "#4d7dff",
  }),
});

const variables = (theme: keyof typeof PREPARING_COLOURS): string =>
  Object.entries(PREPARING_COLOURS[theme])
    .map(([name, value]) => `--${name}:${value}`)
    .join(";");

const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");

/** The page: no script, nothing loaded; the bar says that work goes on, never how much is left. */
const preparingPage = (name: string): string => `<!doctype html>
<html lang="tr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(name)}</title>
<style>
:root{color-scheme:light dark;${variables("light")}}
@media (prefers-color-scheme:dark){:root{${variables("dark")}}}
*{box-sizing:border-box;margin:0}
body{height:100vh;padding:0 32px;display:flex;flex-direction:column;justify-content:center;background:var(--surface);color:var(--text);font:400 15px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:default;user-select:none;overflow:hidden}
h1{font-size:20px;line-height:1.3;font-weight:600;margin-bottom:12px}
p+p{color:var(--text-2)}
.track{height:4px;margin-top:20px;border-radius:999px;background:var(--border);overflow:hidden}
.bar{width:35%;height:100%;border-radius:999px;background:var(--primary);animation:move 1.8s ease-in-out infinite}
@keyframes move{from{transform:translateX(-100%)}to{transform:translateX(286%)}}
@media (prefers-reduced-motion:reduce){.bar{animation:none;width:100%}}
</style></head>
<body><h1>${escapeHtml(name)}</h1>
<div role="status"><p>${PREPARING_TEXTS.title}</p><p>${PREPARING_TEXTS.note}</p></div>
<div class="track" role="progressbar" aria-label="${PREPARING_TEXTS.title}"><div class="bar"></div></div>
</body></html>`;

/** Its size and what it may do: no Node, no script; it is not the user's to close. */
const preparingWindowOptions = (
  name: string,
  isDark: boolean
): BrowserWindowConstructorOptions => ({
  title: name,
  width: 460,
  height: 220,
  useContentSize: true,
  center: true,
  show: false,
  resizable: false,
  maximizable: false,
  fullscreenable: false,
  closable: false,
  backgroundColor: PREPARING_COLOURS[isDark ? "dark" : "light"].surface,
  webPreferences: {
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    javascript: false,
  },
});

type PreparingWindowOptions = {
  /** The program's name. */
  readonly name: string;
  /** Where the data process puts its copy of the file before it changes the schema. */
  readonly backups: string;
  readonly createWindow: (
    options: BrowserWindowConstructorOptions
  ) => BrowserWindow;
  /** Whether the theme in force is the dark one. */
  readonly isDark: () => boolean;
  /** Takes the focus from another program (macOS). */
  readonly takeFocus: () => void;
  readonly onError: (cause: unknown) => void;
};

/** The small window of a long schema change. */
type PreparingWindow = {
  /** Runs the opening of the data; while it lasts the window may come. */
  readonly during: (opening: () => Promise<void>) => Promise<void>;
  /** The program was opened again: brings the window to the front, when it is there. */
  readonly focus: () => void;
  /** The computer goes off: the window no longer refuses to close. */
  readonly release: () => void;
  /** The program's own window is there. */
  readonly close: () => void;
  /**
   * The start failed: out of sight, but not closed. Without a window left Windows and Linux end the
   * program, and the message that says why could go with it.
   */
  readonly hide: () => void;
};

const databaseFiles = (folder: string): readonly string[] => {
  try {
    return readdirSync(folder).filter((name) => name.endsWith(".db"));
  } catch {
    // A new installation has no backups yet.
    return [];
  }
};

/**
 * An update that changes a large file's schema holds the program's window back (17 s at 60,000 work
 * orders): after 1.5 s without one, this window says what goes on (8.28.0). Only the data process knows
 * that the schema is old, and before its first change it copies the file into the backups folder; that
 * new copy is the sign. An ordinary start makes none, however slow it is, and so never shows the window.
 */
const createPreparingWindow = ({
  name,
  backups,
  createWindow,
  isDark,
  takeFocus,
  onError,
}: PreparingWindowOptions): PreparingWindow => {
  let window: BrowserWindow | null = null;
  let isReleased = false;
  const open = (): void => {
    const opened = createWindow(preparingWindowOptions(name, isDark()));
    window = opened;
    // Alt+F4 and a quit reach a window without a close button too.
    opened.on("close", (event) => {
      if (!isReleased) event.preventDefault();
    });
    opened.once("closed", () => {
      window = null;
    });
    opened.once("ready-to-show", () => {
      if (!isReleased) opened.show();
    });
    opened
      .loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(preparingPage(name))}`
      )
      // Closed while it loaded: the program's own window was faster.
      .catch((cause: unknown) => {
        if (window === opened) onError(cause);
      });
  };
  return {
    during: async (opening) => {
      const before = new Set(databaseFiles(backups));
      const timer = setInterval(() => {
        // Counted from the launch of the process, as the user does.
        if (performance.now() < PATIENCE_MS) return;
        if (databaseFiles(backups).every((file) => before.has(file))) return;
        clearInterval(timer);
        try {
          open();
        } catch (cause) {
          // The records are opened with or without it.
          onError(cause);
        }
      }, LOOK_MS);
      try {
        await opening();
      } finally {
        clearInterval(timer);
      }
    },
    focus: () => {
      if (window === null) return;
      if (window.isMinimized()) window.restore();
      window.show();
      takeFocus();
      window.focus();
    },
    release: () => {
      isReleased = true;
    },
    close: () => {
      window?.destroy();
    },
    hide: () => {
      isReleased = true;
      window?.hide();
    },
  };
};

export type { PreparingWindow, PreparingWindowOptions };
export {
  createPreparingWindow,
  PREPARING_COLOURS,
  PREPARING_SWITCH,
  PREPARING_TEXTS,
};
