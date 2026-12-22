/**
 * Whether this is a development build: the bundler writes `process.env.NODE_ENV` in (Vite,
 * Rollup's replace); a page without it counts as production.
 */
const isDevelopment = (): boolean => {
  try {
    // eslint-disable-next-line no-restricted-globals -- the bundler replaces it; never Node's at run time
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
};

export { isDevelopment };
