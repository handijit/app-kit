const parts = (version: string): number[] | null => {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  return match === null ? null : match.slice(1).map(Number);
};

/**
 * Whether "Yenilikler" opens: once, on the first start after an update (TASARIM §11). A first
 * install (`lastSeen` null) shows nothing; an unreadable version shows nothing.
 */
const shouldShowWhatsNew = (
  lastSeen: string | null,
  current: string
): boolean => {
  if (lastSeen === null) return false;
  const before = parts(lastSeen);
  const now = parts(current);
  if (before === null || now === null) return false;
  for (let index = 0; index < 3; index += 1) {
    const a = before[index] as number;
    const b = now[index] as number;
    if (a !== b) return b > a;
  }
  return false;
};

export { shouldShowWhatsNew };
