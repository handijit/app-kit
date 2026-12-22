import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

/**
 * A package that depends on app-kit brings its own stylesheet (the engine's or the program's
 * import): app-kit holding it would turn the dependency around.
 */
test("program.css should hold only app-kit's stylesheets and those of its own dependencies", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8")) as {
    name: string;
    dependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };
  const known = new Set([
    manifest.name,
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
  ]);
  const imported = [
    ...readFileSync("lib/program.css", "utf8").matchAll(
      /@import "(@[^/]+\/[^/]+)\//g
    ),
  ].map((match) => match[1] as string);
  expect(imported.length).toBeGreaterThan(0);
  expect(imported.filter((name) => !known.has(name))).toEqual([]);
  expect(imported).not.toContain("@handijitcom/report");
});
