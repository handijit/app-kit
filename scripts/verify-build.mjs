// Checks the built entries against section 21: each imports only what its consumers provide (the
// pure entry the data contract's packages, main the pure entry by its published name, the react
// entry React, ui, the icons and the pure entry, records the react entry and engine-kit's pure
// entry too, program-react the react entry and the program's packages), ES modules and CommonJS export the same names, the stylesheets use only
// @handijitcom/ui's design tokens and no colour of their own, and every path package.json promises
// exists.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const DATA_CONTRACT = [
  /^@handijitcom\/data$/,
  /^@handijitcom\/date$/,
  /^@handijitcom\/decimal$/,
  /^@handijitcom\/tr$/,
  /^@handijitcom\/tr-codes$/,
];
const PAGE = [
  /^react$/,
  /^react\/jsx-runtime$/,
  /^react-bootstrap-icons$/,
  // ShellBar's portal into the top bar (2.0); ui needs react-dom already.
  /^react-dom$/,
  /^@handijitcom\/ui$/,
  /^@handijitcom\/ui\/calendar$/,
  /^@handijitcom\/app-kit$/,
];
const ALLOWED_IMPORTS = {
  index: DATA_CONTRACT,
  main: [/^@handijitcom\/date$/, /^@handijitcom\/app-kit$/],
  preload: [
    /^@handijitcom\/app-kit$/,
    /^@handijitcom\/electron\/preload$/,
    /^@handijitcom\/license$/,
  ],
  program: [
    /^electron$/,
    /^zod$/,
    /^node:(path|fs|os|fs\/promises)$/,
    // The test faults' key, shared with the test side's `setProgramTestFault` (2.2).
    /^@handijitcom\/app-kit$/,
    /^@handijitcom\/app-kit\/main$/,
    /^@handijitcom\/data(\/(electron|node|sheet))?$/,
    /^@handijitcom\/electron(\/main)?$/,
    /^@handijitcom\/engine-kit$/,
    /^@handijitcom\/license(\/main)?$/,
    // 8.18.1: a receipt roll's length, measured in the window it prints from.
    /^@handijitcom\/print\/electron$/,
  ],
  // 3.0: no Electron, license or program logo (a domain's screens, a web panel).
  react: [...PAGE, ...DATA_CONTRACT],
  // ProgramFrame: the updater's gate, the license's gate and strip, the program's logo.
  // 7.2: and the engine's frame over the record screens and engine-kit's channels.
  "program-react": [
    ...PAGE,
    /^@handijitcom\/app-kit\/records$/,
    /^@handijitcom\/engine-kit$/,
    /^@handijitcom\/app-kit\/react$/,
    /^@handijitcom\/electron\/(renderer|update-ui)$/,
    /^@handijitcom\/program-identity(\/react)?$/,
    /^@handijitcom\/license(\/react)?$/,
    // The IBAN of the company's bank accounts, the bar's kuruş; the pure entry asks for both already.
    /^@handijitcom\/tr$/,
    /^@handijitcom\/decimal$/,
  ],
  records: [
    ...PAGE,
    ...DATA_CONTRACT,
    /^@handijitcom\/app-kit\/react$/,
    /^@handijitcom\/engine-kit$/,
  ],
};

const failures = [];
const fail = (message) => failures.push(message);

const IMPORT_PATTERN = /^import\s[\s\S]*?from\s+["']([^"']+)["'];?$/gm;
const REQUIRE_PATTERN = /require\(["']([^"']+)["']\)/g;

for (const [entry, allowed] of Object.entries(ALLOWED_IMPORTS)) {
  const esm = readFileSync(`build/${entry}.mjs`, "utf8");
  const cjs = readFileSync(`build/${entry}.cjs`, "utf8");
  const specifiers = [
    ...[...esm.matchAll(IMPORT_PATTERN)].map((match) => match[1]),
    ...[...cjs.matchAll(REQUIRE_PATTERN)].map((match) => match[1]),
  ];
  for (const specifier of new Set(specifiers)) {
    if (!allowed.some((pattern) => pattern.test(specifier))) {
      fail(
        `build/${entry}: imports "${specifier}", which its consumers may not have`
      );
    }
  }
}

// Same names from both formats. The entries import each other by the package's own name, which
// resolves to this package's build (self-reference through "exports").
// The program and preload entries load only inside Electron (they import `electron`); their names
// are compared from the build's export statements instead of a Node import.
const ELECTRON_ONLY = new Set(["program", "preload"]);
const exportedNames = (text, pattern) =>
  [...text.matchAll(pattern)]
    .flatMap((match) => match[1].split(","))
    .map((name) =>
      name
        .trim()
        .split(/\s+as\s+/)
        .at(-1)
    )
    .filter(Boolean)
    .sort();
for (const entry of ELECTRON_ONLY) {
  const esmNames = exportedNames(
    readFileSync(`build/${entry}.mjs`, "utf8"),
    /^export \{([^}]*)\};?$/gm
  );
  const cjsNames = [
    ...readFileSync(`build/${entry}.cjs`, "utf8").matchAll(
      /^exports\.(\w+) =/gm
    ),
  ]
    .map((match) => match[1])
    .sort();
  if (
    esmNames.length === 0 ||
    JSON.stringify(esmNames) !== JSON.stringify(cjsNames)
  ) {
    fail(
      `build/${entry}: ES module exports [${esmNames}] but CommonJS exports [${cjsNames}]`
    );
  }
}
const require = createRequire(import.meta.url);
for (const entry of Object.keys(ALLOWED_IMPORTS).filter(
  (name) => !ELECTRON_ONLY.has(name)
)) {
  const esmNames = Object.keys(
    await import(pathToFileURL(`build/${entry}.mjs`).href)
  ).sort();
  const cjsNames = Object.keys(require(`../build/${entry}.cjs`)).sort();
  if (JSON.stringify(esmNames) !== JSON.stringify(cjsNames)) {
    fail(
      `build/${entry}: ES module exports [${esmNames}] but CommonJS exports [${cjsNames}]`
    );
  }
}

// The corporate identity (ORTAK §15): every colour, space and type size is a token of
// @handijitcom/ui/design. A --hd-* token the design does not have is a typo or a token ui 3
// removed (success, warning, band, slate); a raw colour is a palette of the kit's own.
const tokens = new Set(
  readFileSync(require.resolve("@handijitcom/ui/tokens.css"), "utf8").match(
    /--hd-[a-z0-9-]+(?=\s*:)/g
  )
);
for (const sheet of ["build/styles.css", "build/records.css"]) {
  const css = readFileSync(sheet, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const token of new Set(css.match(/--hd-[a-z0-9-]+/g) ?? []))
    if (!tokens.has(token))
      fail(`${sheet}: ${token} is not a token of @handijitcom/ui/design`);
  const colours = css.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab)\(/gi);
  if (colours !== null)
    fail(`${sheet}: a colour of its own (${[...new Set(colours)].join(", ")})`);
}

const manifest = JSON.parse(readFileSync("package.json", "utf8"));
const promised = new Set([manifest.main, manifest.module, manifest.types]);
const collect = (target) => {
  if (typeof target === "string") promised.add(target);
  else if (target !== null && typeof target === "object") {
    Object.values(target).forEach(collect);
  }
};
collect(manifest.exports);
collect(manifest.typesVersions);
for (const path of promised) {
  if (!existsSync(path))
    fail(`package.json promises ${path}, which the build lacks`);
}

if (failures.length > 0) {
  for (const message of failures) console.error(`verify-build: ${message}`);
  process.exit(1);
}
console.log(
  `verify-build: ${Object.keys(ALLOWED_IMPORTS).length} entries, 2 stylesheets on ${tokens.size} design tokens, ${promised.size} promised paths OK`
);
