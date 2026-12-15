import { library } from "@handijitcom/config/eslint";

// One layer per entry (section 21). The pure entry loads in main and in a page, so it stays off
// Node, Electron, React and the DOM; the main entry runs in Electron's main process without
// importing Electron; the react and records entries run in the renderer. An entry reaches
// another only by its published name, so a page that imports three entries holds one copy of
// each (one labels object, one navigation context).
const otherEntries = (own) => ({
  group: [
    ...[
      "shared",
      "react",
      "main",
      "program",
      "preload",
      "records",
      "types",
      "program-react",
    ]
      .filter((entry) => entry !== own)
      .flatMap((entry) => [`../${entry}/*`, `../../${entry}/*`]),
    "../index",
    "../../index",
    `@handijitcom/app-kit/${own}`,
  ],
  message:
    "Import another entry by its published name: @handijitcom/app-kit or @handijitcom/app-kit/<entry>.",
});

export default [
  ...library({
    rootDir: import.meta.dirname,
    react: [
      "lib/react/**/*.{ts,tsx}",
      "lib/records/**/*.{ts,tsx}",
      "lib/program-react/**/*.{ts,tsx}",
    ],
    layers: {
      index: {
        environment: "shared",
        files: ["lib/index.ts", "lib/shared/**/*.ts", "lib/types/**/*.ts"],
        zod: "forbid",
        restrict: [
          {
            group: ["@handijitcom/app-kit", "@handijitcom/app-kit/*"],
            message:
              "The pure entry stands alone; it depends on no other entry.",
          },
          {
            regex: "^react(-dom)?(/.*)?$",
            message: "The pure entry carries no React.",
          },
          {
            group: ["@handijitcom/ui", "@handijitcom/ui/*"],
            message: "The pure entry carries no components.",
          },
        ],
      },
      main: {
        environment: "main",
        zod: "forbid",
        restrict: [
          otherEntries("main"),
          {
            group: ["electron", "@handijitcom/ui", "@handijitcom/ui/*"],
            message:
              "The main entry imports neither Electron (the program passes its tray in) nor components.",
          },
          {
            regex: "^react(-dom)?(/.*)?$",
            message: "The main entry carries no React.",
          },
        ],
      },
      react: {
        environment: "renderer",
        restrict: [
          otherEntries("react"),
          {
            group: ["@handijitcom/app-kit/records"],
            message: "The react entry does not depend on the records entry.",
          },
          {
            group: [
              "@handijitcom/electron",
              "@handijitcom/electron/*",
              "@handijitcom/subscription",
              "@handijitcom/subscription/*",
              "@handijitcom/program-identity",
              "@handijitcom/program-identity/*",
              "@handijitcom/app-kit/program-react",
            ],
            message:
              "The react entry draws without a program (a domain's screens, a web panel): a program's frame and hooks live in @handijitcom/app-kit/program-react.",
          },
        ],
      },
      // A program's frame and hooks (3.0): the only React over Electron, the subscription and
      // the program logo.
      "program-react": {
        environment: "renderer",
        restrict: [otherEntries("program-react")],
      },
      records: { environment: "renderer", restrict: [otherEntries("records")] },
      // A program's sandboxed preload: the bridge's channel map only.
      preload: {
        environment: "preload",
        files: ["lib/preload.ts"],
        restrict: [otherEntries("preload")],
      },
      // Electron's main process: a program's start over the house packages.
      program: {
        environment: "main",
        restrict: [
          otherEntries("program"),
          {
            regex: "^react(-dom)?(/.*)?$",
            message: "The program entry carries no React.",
          },
        ],
      },
    },
  }),
  {
    files: ["scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
  {
    // Test harnesses capture what a hook returned from inside components; the React Compiler
    // rules guard library code, not that.
    files: ["__tests__/**"],
    rules: {
      "react-hooks/globals": "off",
      "react-hooks/immutability": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
    },
  },
];
