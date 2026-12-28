import { fileURLToPath } from "node:url";

import { library } from "@handijitcom/config/vitest";
import { mergeConfig } from "vitest/config";

const lib = fileURLToPath(new URL("./lib/", import.meta.url));

// Testing Library's cleanup and act environment; browser projects only.
const DOM_SETUP = "./vitest.setup.dom.ts";

// Node and jsdom projects, 100 % coverage. The logic-free entry barrels and the type-only files
// are measured by the surface tests.
const preset = library({
  barrels: [
    "lib/index.ts",
    "lib/react.ts",
    "lib/main.ts",
    "lib/program.ts",
    "lib/records.ts",
    "lib/types/**",
    "lib/records/definition.ts",
  ],
});

// A busy computer gives a test little of its time: a speed is measured in processor time
// (`__tests__/support/cpu.ts`), the wait only ends a test that hangs.
const testTimeout = 30_000;

// The preset's jsdom project also loads the DOM setup file.
const projects = preset.test?.projects?.map((project) =>
  typeof project === "object" && "test" in project
    ? mergeConfig(project, {
        test: {
          testTimeout,
          ...(project.test?.name === "jsdom"
            ? { setupFiles: [DOM_SETUP] }
            : {}),
        },
      })
    : project
);

export default mergeConfig(
  { ...preset, test: { ...preset.test, projects } },
  {
    resolve: {
      // The published names of this package's entries point at their barrels, as in
      // tsconfig.json: the entries import each other by those names, as consumers do.
      alias: [
        { find: /^@handijitcom\/app-kit$/, replacement: `${lib}index.ts` },
        {
          find: /^@handijitcom\/app-kit\/(react|main|program|preload|records|program-react)$/,
          replacement: `${lib}$1.ts`,
        },
      ],
    },
  }
);
