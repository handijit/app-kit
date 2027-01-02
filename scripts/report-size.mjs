import { existsSync, readFileSync } from "node:fs";
import { brotliCompressSync, gzipSync } from "node:zlib";

// The ES module of each entry is what a bundler reads; each has a gzip budget about 10 % over its
// size. The files ship unminified with their comments and the Turkish texts (the consumer's
// bundler minifies, and tree-shakes the react entry down to what a program draws), so the budgets
// catch an accidentally bundled peer or a copy of another entry. The stylesheets ship as written.
const BUDGETS = {
  // 2.2: the test faults' helper (tree-shaken out of a page that does not import it).
  // 4.2: the cari kart's labels (23.10 kB measured).
  // 6.0: the photo zone's labels (23.55 kB measured).
  // 7.1: WhatsApp's number, links and the opened links' test helper (24.00 kB measured).
  // 7.2: messages, payment balance, timeline ranges (25.69 kB measured).
  // 8.23: a debt and its late part in one sentence (28.33 kB measured).
  // 8.32: a discount, the fields a record fills, their labels (31.23 kB measured).
  "build/index.mjs": 32_110,
  "build/main.mjs": 5_000,
  // 1.8: the page templates, first run and help (52.75 kB measured; was 47 kB).
  // 2.0: ShellBar, the canvas templates (58.56 kB measured).
  // 4.4: the logo field and its preparation, the guided tours (64.58 kB measured).
  // 6.0: the shell's Back, the Enter rule, the photo drop zone (66.60 kB measured).
  // 7.2: the timeline, payment lines, debtors, signature and tour targets (71.32 kB measured).
  // 8.12: 82.02 kB on the runner, whose gzip packs a little looser than a Mac's.
  // 8.13: useLanding, Mod+Enter that keeps the cell being typed in an EditableGrid (82.67 kB measured).
  // 8.14: a window's own Back (83.5 kB measured on GitHub).
  // 8.19: Ctrl+N presses the open screen's "Yeni …" button (85.90 kB measured).
  // 8.23: the late part of a debt marked apart (87.75 kB measured).
  // 8.23.2: a "Yeni …" at each list's own card (88.51 kB measured).
  // 8.25.1: a button at work until its answer (89.41 kB measured).
  // 8.25.2: statement, list menu and grid rows at work until their answer (89.71 kB measured).
  // 8.26: a form waits for what it reads (90.19 kB measured).
  // 8.33: every column of a table, the first one in place (102.78 kB measured).
  // 8.34: the open tabs and what is left in them (110.46 kB measured).
  // 8.40: the last day of a range goes with the first (111.87 kB measured).
  // 8.40.1: a cell's long text takes a second line (112.67 kB measured).
  "build/react.mjs": 113_800,
  // 7.2: the import wizard's own steps (33.28 kB measured).
  // 8.6: the rows the program already has, and what happens to each (38.54 kB measured).
  // 8.20: a list's cells from the definition (42.06 kB measured).
  // 8.27: the import waits for its file and its counts (43.06 kB measured).
  // 8.33: the questions of an import (44.20 kB measured).
  // 8.36: what 8.35 left at half a per cent (44.50 kB measured).
  // 8.39: one per cent of room again (44.81 kB measured).
  "build/records.mjs": 45_260,
  // 3.0: a program's frame and hooks, out of /react.
  // 7.1: WhatsAppDialog and its sentences (6.92 kB measured).
  // 7.2: the engine provider, printouts, messages, settings and the first start (17.34 kB measured).
  // 7.7: the program's own shortcuts in the frame (25.02 kB measured).
  // 8.14: the further windows of a program (31.87 kB measured).
  // 8.19: Ctrl+N in the frame (38.15 kB measured).
  // 8.21: a list's "Sil", the company's VAT rate, the forms kept closed (41.46 kB measured).
  // 8.22: the rows that stay where their cell was written (42.60 kB measured).
  // 8.24: the documents handed out are counted (43.25 kB measured).
  // 8.27.1: a field answered is no longer refused; one per cent of room (44.52 kB measured).
  // 8.32: the bank accounts and the theme in Ayarlar (48.15 kB measured).
  // 8.34: the figures under every screen (50.17 kB measured).
  // 8.36: the same (50.47 kB measured).
  // 8.39: one per cent of room again (50.87 kB measured).
  "build/program-react.mjs": 51_380,
  // 1.8: the templates' layout rules (7.82 kB measured; was 6.2 kB).
  // 2.0: the canvas layout rules (9.02 kB measured).
  // 4.1: the order rules' cards and rhythm (10.09 kB measured); 4.3.3: the cari kart and Bugün's row (10.63 kB).
  // 7.2: the payment lines, the signature and the month timeline (11.41 kB measured).
  // 8.13: the payments two by two, over 8.12.2's month on a low window (12.95 kB measured).
  // 8.21: the new record's one screen, the stages beside the actions (13.63 kB measured).
  // 8.23.2: a debt's late part on its own line, a list's button at its card's heading (13.88 kB measured).
  // 8.27: one per cent of room again (13.98 kB measured).
  // 8.33: the table that scrolls sideways (14.92 kB measured).
  // 8.34: the strip of tabs and the bar (16.12 kB measured).
  // 8.36: a statement's text at 1280 and the list's "Süzgeci temizle" (16.61 kB measured).
  // A record's facts, the bar without amounts (16.59 kB measured).
  // The first start's cards of one height, a template's head (16.93 kB measured).
  // The open tabs as a folder's, a record's facts in four columns (17.12 kB measured).
  // 8.40.1: the same, and a form of layers of its own (17.38 kB measured).
  "build/styles.css": 17_560,
  // 8.6: the import's table and the rows editor's own scroll (1.40 kB measured).
  "build/records.css": 1_800,
};
const OUTPUTS = [
  ...Object.keys(BUDGETS),
  "build/index.cjs",
  "build/main.cjs",
  "build/react.cjs",
  "build/records.cjs",
  "build/program-react.cjs",
  "build/index.d.ts",
  "build/main.d.ts",
  "build/react.d.ts",
  "build/records.d.ts",
  "build/program-react.d.ts",
];

const missing = OUTPUTS.filter((file) => !existsSync(file));
if (missing.length > 0) {
  console.error(
    `report-size: missing ${missing.join(", ")}; run "npm run build" first`
  );
  process.exit(1);
}

const formatBytes = (bytes) => `${(bytes / 1000).toFixed(2)} kB`;

const rows = OUTPUTS.map((file) => {
  const content = readFileSync(file);
  return {
    file,
    raw: content.length,
    gzip: gzipSync(content, { level: 9 }).length,
    brotli: brotliCompressSync(content).length,
  };
});

console.log("| File | Raw | Gzip | Brotli | Gzip budget |");
console.log("| --- | --- | --- | --- | --- |");
for (const { file, raw, gzip, brotli } of rows) {
  const budget = BUDGETS[file];
  console.log(
    `| \`${file}\` | ${formatBytes(raw)} | ${formatBytes(gzip)} | ${formatBytes(brotli)} | ${budget === undefined ? "" : formatBytes(budget)} |`
  );
}

const over = rows.filter(
  ({ file, gzip }) => BUDGETS[file] !== undefined && gzip > BUDGETS[file]
);
for (const { file, gzip } of over) {
  console.error(
    `report-size: ${file} is ${gzip} B gzip, over its ${BUDGETS[file]} B budget`
  );
}
if (over.length > 0) process.exit(1);
console.log("\nEvery entry is within its gzip budget.");
