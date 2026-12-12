/** The family of a window frame: where the window controls sit and which modifier key is ⌘. */
type WindowPlatform = "mac" | "windows" | "other";

/** The platform of a window, from the user agent Chromium reports in it. */
const platformOf = (userAgent: string): WindowPlatform => {
  if (userAgent.includes("Macintosh")) return "mac";
  if (userAgent.includes("Windows")) return "windows";
  return "other";
};

/** How a shortcut's modifier is written: "⌘" on a Mac, "Ctrl+" elsewhere. */
const modifierLabel = (platform: WindowPlatform): string =>
  platform === "mac" ? "⌘" : "Ctrl+";

export type { WindowPlatform };
export { modifierLabel, platformOf };
