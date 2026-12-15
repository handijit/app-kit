import { copyFileSync, mkdirSync } from "node:fs";

import typescript from "@rollup/plugin-typescript";
import { dts } from "rollup-plugin-dts";

// One build per entry and no chunks shared between them (section 21). The react, main and
// records entries import the pure one (and records the react one) by the package's own name, so a
// page that loads several entries holds one labels object, one navigation context, one texts
// context.
const ENTRIES = [
  { name: "index", input: "./lib/index.ts", isClient: false },
  { name: "main", input: "./lib/main.ts", isClient: false },
  // Electron's main process: a program's start.
  { name: "program", input: "./lib/program.ts", isClient: false },
  // A program's sandboxed preload (bundled by the program into its one CommonJS file).
  { name: "preload", input: "./lib/preload.ts", isClient: false },
  // Components and hooks: client modules for React Server Components bundlers.
  { name: "react", input: "./lib/react.ts", isClient: true },
  // A program's frame and hooks (3.0): the only React that needs Electron, the subscription and
  // the program logo.
  { name: "program-react", input: "./lib/program-react.ts", isClient: true },
  { name: "records", input: "./lib/records.ts", isClient: true },
];

// The two stylesheets ship as written; the consumer imports them after ui's.
const STYLESHEETS = [
  ["./lib/react/styles.css", "./build/styles.css"],
  ["./lib/records/records.css", "./build/records.css"],
  // A program's one stylesheet: @imports of every package's, resolved by the program's bundler.
  ["./lib/program.css", "./build/program.css"],
];

// The peers and the package's own entry names are never bundled.
const external = [
  /^react($|\/)/,
  /^react-dom($|\/)/,
  /^react-bootstrap-icons($|\/)/,
  /^@handijitcom\//,
  /^electron$/,
  /^zod($|\/)/,
  /^node:/,
];

// TypeScript alone downlevels to the tsconfig target; no Babel anywhere.
const ts = () =>
  typescript({ tsconfig: "./tsconfig.json", noEmitOnError: true });

const copyStylesheets = () => ({
  name: "copy-stylesheets",
  writeBundle() {
    mkdirSync("./build", { recursive: true });
    for (const [from, to] of STYLESHEETS) copyFileSync(from, to);
  },
});

export default ENTRIES.flatMap(({ name, input, isClient }, index) => {
  // Rollup drops module-level directives, so the boundary is written on the output files.
  const banner = isClient ? '"use client";' : undefined;
  return [
    {
      input,
      external,
      output: [
        { file: `./build/${name}.mjs`, format: "es", sourcemap: true, banner },
        {
          file: `./build/${name}.cjs`,
          format: "cjs",
          exports: "named",
          sourcemap: true,
          banner,
        },
      ],
      plugins: index === 0 ? [ts(), copyStylesheets()] : [ts()],
    },
    {
      // One bundled declaration per entry, written twice: TypeScript reads the format of a
      // declaration file from its extension, so the ESM entry needs a .d.mts next to the .d.ts.
      input,
      external,
      output: [
        { file: `./build/${name}.d.ts`, format: "es" },
        { file: `./build/${name}.d.mts`, format: "es" },
      ],
      plugins: [dts({ tsconfig: "./tsconfig.json" })],
    },
  ];
});
