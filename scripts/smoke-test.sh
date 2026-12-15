#!/bin/sh
# The gate measures the source; this measures the tarball a consumer installs. It packs the built
# package, installs the tarball into an empty project with its peers, loads every entry by its
# published name as an ES module and as CommonJS, and runs a formatter, a schedule and the record
# screen's words through them. Run it after `npm run build`. Network access is needed for the peers.
# 3.0: the pure, main, react and records entries load WITHOUT Electron, the subscription and the
# program logo (a domain's screens, a web panel); /program-react loads once those are added.
set -e

ROOT="$(pwd)"
TARBALL="$ROOT/$(npm pack --silent | tail -n 1)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"; rm -f "$TARBALL"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --ignore-scripts --no-audit --no-fund --loglevel=error \
  "$TARBALL" @handijitcom/data@^2.0.0 @handijitcom/date@^1.0.0 \
  @handijitcom/decimal@^1.0.0 @handijitcom/engine-kit@^1.0.0 \
  @handijitcom/tr@^1.1.0 @handijitcom/tr-codes@^1.0.0 @handijitcom/ui@^4.2.0 \
  @handijitcom/utils@^1.0.0 react@^19.0.0 react-dom@^19.0.0 \
  react-bootstrap-icons@^1.11.0 zod@^4.0.0
test ! -d node_modules/@handijitcom/electron
test ! -d node_modules/@handijitcom/subscription
test ! -d node_modules/@handijitcom/program-identity

test -f node_modules/@handijitcom/app-kit/build/styles.css
test -f node_modules/@handijitcom/app-kit/build/records.css
test -f node_modules/@handijitcom/app-kit/build/program.css
# /program and /preload load only inside Electron; their builds are checked by verify-build.

cat > esm.mjs <<'JS'
import { createFormat, parseKurus, applyMove } from "@handijitcom/app-kit";
import { nextOccurrence } from "@handijitcom/app-kit/main";
import { AppShell, KanbanBoard, TrialNotice, useCommandPalette } from "@handijitcom/app-kit/react";
import { RECORD_KEYS, RecordScreen } from "@handijitcom/app-kit/records";

if (createFormat().formatMoney(123456) !== "1.234,56 TL") {
  throw new Error("ESM: the pure entry is broken");
}
if (parseKurus("0.250") !== 25) throw new Error("ESM: parseKurus is broken");
if (applyMove([{ view: "a" }], { kind: "navigate", route: { view: "b" } }).length !== 2) {
  throw new Error("ESM: the navigation stack is broken");
}
const next = nextOccurrence({ kind: "daily", at: "02:00" }, Date.parse("2026-11-12T00:00:00Z"), "Europe/Istanbul");
if (new Date(next).toISOString() !== "2026-11-12T23:00:00.000Z") {
  throw new Error("ESM: the main entry is broken");
}
if ([AppShell, KanbanBoard, TrialNotice, useCommandPalette, RecordScreen].some((f) => typeof f !== "function")) {
  throw new Error("ESM: the react or records entry is broken");
}
if (!RECORD_KEYS.some((key) => key.shortcut === "Mod+F")) {
  throw new Error("ESM: the records entry's keys are broken");
}
console.log("@handijitcom/app-kit, /main, /react, /records: ESM OK");
JS

cat > cjs.cjs <<'JS'
const { DEFAULT_LABELS, formatPct } = require("@handijitcom/app-kit");
const { createScheduler } = require("@handijitcom/app-kit/main");
const { AppKitProvider, Wizard } = require("@handijitcom/app-kit/react");
const { RECORD_TEXTS, valuesToSave } = require("@handijitcom/app-kit/records");

if (formatPct(1250) !== "%12,5") throw new Error("CJS: the pure entry is broken");
if (DEFAULT_LABELS.shell.addons !== "Eklentiler") {
  throw new Error("CJS: the labels are broken");
}
if (typeof createScheduler({ store: { load: () => ({}), save: () => undefined } }).start !== "function") {
  throw new Error("CJS: the main entry is broken");
}
if (typeof AppKitProvider !== "function" || typeof Wizard !== "function") {
  throw new Error("CJS: the react entry is broken");
}
const saved = valuesToSave(
  { fields: { phone: { kind: "phone", label: "Telefon" } } },
  { phone: "0532 123 45 67" }
);
if (saved.phone !== "+905321234567" || typeof RECORD_TEXTS !== "object") {
  throw new Error("CJS: the records entry is broken");
}
console.log("@handijitcom/app-kit, /main, /react, /records: CJS OK");
JS

node esm.mjs
node cjs.cjs

# A program's React, with its packages.
npm install --ignore-scripts --no-audit --no-fund --loglevel=error \
  @handijitcom/electron@^1.6.2 @handijitcom/subscription@^1.2.1 \
  @handijitcom/program-identity@^2.0.1 @handijitcom/api-client@^1.1.0
cat > program-react.mjs <<'JS'
import { BackupSettings, ProgramFrame, useLoad } from "@handijitcom/app-kit/program-react";

if ([BackupSettings, ProgramFrame, useLoad].some((f) => typeof f !== "function")) {
  throw new Error("ESM: the program-react entry is broken");
}
console.log("@handijitcom/app-kit/program-react: ESM OK");
JS
cat > program-react.cjs <<'JS'
const { ProgramFrame, useFeatures } = require("@handijitcom/app-kit/program-react");

if (typeof ProgramFrame !== "function" || typeof useFeatures !== "function") {
  throw new Error("CJS: the program-react entry is broken");
}
console.log("@handijitcom/app-kit/program-react: CJS OK");
JS
node program-react.mjs
node program-react.cjs
