# @handijitcom/app-kit

[![npm version](https://img.shields.io/npm/v/@handijitcom/app-kit.svg)](https://www.npmjs.com/package/@handijitcom/app-kit)
[![npm downloads](https://img.shields.io/npm/dm/@handijitcom/app-kit.svg)](https://www.npmjs.com/package/@handijitcom/app-kit)
[![license](https://img.shields.io/npm/l/@handijitcom/app-kit.svg)](./LICENSE)

> Formerly `@handijit/app-kit` (0.5.0, never published). 1.0.0 is that package rebuilt on the
> `@handijitcom` packages and `@handijitcom/ui` 3; see [Migrating from 0.5](#migrating-from-handijitapp-kit-05).

The shell of Han Dijit's desktop programs (Electron + React): the frame every screen sits in,
the navigation between screens, the screen patterns every engine builds its screens from, the
record screen drawn from an engine-kit record definition, the ready screens every program has,
and main's scheduler and tray. The controls, the shell's frame and the design tokens are
`@handijitcom/ui`'s; this package composes them into a program and keeps the program-shell logic
on top.

- **Page templates (1.8)**: `AppShell` (its work items scroll inside the sidebar, Ayarlar and Yardım pinned), `HomePage`, `ListPage`,
  `RecordPage`, `Wizard`, `SettingsPage`, `ReportsList`, and first run and help
  (`StartChecklist`, `HelpPanel`, `ContextualTip`, `WhatsNew`); see the catalogue below.
- **`AppShell`** on ui's `AppShell`: the program's sections from its groups (engine-kit's
  `composeSector` gives them), driven by the program's routes instead of URLs; Ctrl+K (⌘K) for
  the global search, Ctrl+Shift+P (⇧⌘P) for the command palette, ⌘1–9 for the first nine
  sections, Alt+← and ⌘[ for Back, the program's own keys (`SHELL_KEYS` lists the shell's);
  the command button, a banner strip, and the notices kept clear of the
  sidebar and of the screen's action bar. In a window without a system title bar the brand row and the title drag it.
- **Navigation without a router**: a typed stack of routes with Back, and `useLeaveGuard`, which
  stops every way out of a screen with unsaved changes.
- **`Page`**, **`VirtualTable`** (virtualised, keyboard-first, paged), **`GlobalSearch`** (the
  barcode reader's code opens its record), **`SettingsLayout`**.
- **Screen patterns**, each with its four states and its keyboard map: `ListDetail`
  (`liste-ayrinti`), `EditableGrid` (`izgara`), `Dashboard` (`pano`), `Wizard` (`sihirbaz`),
  `CalendarBoard` (`takvim`), `KanbanBoard` (`kanban`), `SalesRegister` (`satis`),
  `DocumentEditor` (`belge-duzenleyici`), `ReturnEntry` (`donus-girisi`), `Comparison`
  (`karsilastirma`).
- **The record screen** (`/records`): one `RecordScreen` per engine-kit `defineRecord` — list,
  search, filters, sorting, multi-select, the form with Turkish checks, delete with undo, the
  Trash, bulk change, print, export, the import wizard, drafts of half-filled forms; a final
  document locked, the child records as tabs, the definition's permissions obeyed.
- **Ready screens**: company picker and Settings › Companies, the Trash, undo, keyboard map,
  diagnostics, Help, first run, the unsaved-work guard, the screen error
  boundary.
- **Main's scheduler and tray** (`/main`), without importing Electron.
- **Turkish formatting and parsing** of the data contract's scaled integers, days and instants.
- **Four entries and two stylesheets**; no colour, font or palette of its own: every colour,
  space and type size is a `@handijitcom/ui/design` token, checked on every build.
- **1,545 tests, 100 % coverage** of statements, branches, functions and lines; every component
  scanned by axe in its states and both themes.

## Table of contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Page templates: which job, which template](#page-templates-which-job-which-template-18)
- [When to use it](#when-to-use-it)
- [API reference](#api-reference)
- [Guides](#guides)
- [Semantics](#semantics)
- [Bundle size](#bundle-size)
- [TypeScript](#typescript)
- [FAQ and troubleshooting](#faq-and-troubleshooting)
- [Migrating to 3.0](#migrating-to-30)
- [Migrating from @handijit/app-kit 0.5](#migrating-from-handijitapp-kit-05)
- [Contributing](#contributing)
- [Releasing](#releasing)
- [License](#license)

## Requirements

Node.js 24 or later (the `engines` floor); the components run in an Electron renderer or an
evergreen browser.

| Entry                             | Runs in                        | Peers                                                                                                                         |
| --------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `@handijitcom/app-kit`            | main, the data process, a page | `@handijitcom/data` ^2, `@handijitcom/date` ^1, `@handijitcom/decimal` ^1, `@handijitcom/tr` ^1.1, `@handijitcom/tr-codes` ^1 |
| `@handijitcom/app-kit/main`       | Electron's main process        | `@handijitcom/date` ^1 (the tray is a port: `createTray` of `@handijitcom/electron/main`)                                     |
| `@handijitcom/app-kit/react`      | the renderer                   | the pure entry's, and `react` ^19, `@handijitcom/ui` ^4.18 (with its peers), `react-bootstrap-icons` ≥ 1.11                   |
| `@handijitcom/app-kit/records`    | the renderer                   | the react entry's, and `@handijitcom/engine-kit` ^2.1 (its record types and the pure `recordImportFields`)                    |
| `@handijitcom/app-kit/styles.css` | the renderer                   | `@handijitcom/ui/tokens.css` and `@handijitcom/ui/styles.css` before it                                                       |

`engine-kit`, `ui`, `react` and `react-bootstrap-icons` are optional peers: main and the data
process need none of them.

## Installation

```sh
npm install @handijitcom/app-kit @handijitcom/data @handijitcom/date @handijitcom/decimal @handijitcom/tr @handijitcom/tr-codes
# the renderer
npm install @handijitcom/ui @handijitcom/utils react react-dom react-bootstrap-icons
# the record screen
npm install @handijitcom/engine-kit
```

Load the stylesheets once, after ui's:

```ts
import "@handijitcom/ui/tokens.css";
import "@handijitcom/ui/styles.css";
import "@handijitcom/app-kit/styles.css";
import "@handijitcom/app-kit/records.css"; // with the record screen
```

The table, the shell and the toast stack set a few inline `style` attributes (row positions, grid
tracks, the stack's inset): the program's CSP needs `style-src-attr 'unsafe-inline'`, which
`@handijitcom/ui` already asks for. Nothing is injected as a `<style>` element.

## Quick start

```tsx
import type { Kurus } from "@handijitcom/decimal";
import { createFormat } from "@handijitcom/app-kit";
import type { ReadOnlyNotice } from "@handijitcom/app-kit";
import {
  AppShell,
  createDataHooks,
  createNavigation,
  Page,
  ReadOnlyBanner,
  ReadOnlyProvider,
  VirtualTable,
  type ShellNavGroup,
} from "@handijitcom/app-kit/react";

type Route = { view: "products" } | { view: "product"; id: string | null };
type Product = { id: string; name: string; price: Kurus };
type Channels = {
  "products:list": { input: { query: string }; output: Product[] };
};

const { NavigationProvider, useNavigation } = createNavigation<Route>();
const { useQuery } = createDataHooks<Channels>({
  invoke: (channel, input) => window.desktop.invoke(channel, input),
});
const { formatMoney } = createFormat();

const GROUPS: ShellNavGroup<Route>[] = [
  {
    id: "work",
    items: [{ id: "products", label: "Ürünler", route: { view: "products" } }],
  },
];

const Products = () => {
  const { navigate } = useNavigation();
  const products = useQuery("products:list", { query: "" });
  return (
    <Page title="Ürünler">
      <VirtualTable<Product>
        label="Ürünler"
        rows={products.data ?? []}
        rowKey={(row) => row.id}
        isLoading={products.isLoading}
        error={products.error}
        onOpen={(row) => navigate({ view: "product", id: row.id })}
        columns={[
          {
            key: "name",
            label: "Ad",
            width: "minmax(160px, 1fr)",
            render: (row) => row.name,
          },
          {
            key: "price",
            label: "Fiyat",
            width: "120px",
            align: "end",
            render: (row) => formatMoney(row.price),
          },
        ]}
      />
    </Page>
  );
};

// `notice` comes from the license (@handijitcom/license's readOnlyNoticeOf); null while writing is allowed.
export const Program = ({ notice }: { notice: ReadOnlyNotice | null }) => (
  <NavigationProvider initial={{ view: "products" }}>
    <ReadOnlyProvider notice={notice}>
      <AppShell<Route>
        brand={{ name: "Han Dijit Oto Servis" }}
        groups={GROUPS}
        banner={<ReadOnlyBanner />}
      >
        <Products />
      </AppShell>
    </ReadOnlyProvider>
  </NavigationProvider>
);
```

## Page templates: which job, which template (2.0)

Every screen of a Han Dijit program is one of these templates, built from `@handijitcom/ui`'s
parts (the design standard, TASARIM) and drawn as the approved design canvas. A program fills them
with its words and data; it draws no frame, header, tab strip or empty state of its own. Inside
`AppShell` a page fills the top bar through `ShellBar`: the search stands first,
right after Back, at one place and one width on every page; a record has its crumb after it (cut when
it is long); on every other page, a wizard too, the name is the body's `h1`; the one primary, or a
wizard's Vazgeç, is at the bar's end. Screenshots: `docs/catalogue/` (1280×800,
`data-density="app"`, light; the gallery also checks dark and 1920×1080).

| The job                                                                                                                              | Template                                                                     | Screenshot                                     |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------- |
| The program's frame: the work items (scrolling inside the sidebar when many), Settings and Help pinned at the foot, the program logo | `AppShell` (`items`, `settings`, `onOpenHelp`, `brand.logo` = `ProgramLogo`) | every screenshot                               |
| "What do I do now?" — the first screen                                                                                               | `HomePage` + `StartChecklist`                                                | ![Bugün](docs/catalogue/home.png)              |
| All records of a kind, filtered by state, searched                                                                                   | `ListPage` (+ ui `DataTable`, `StatusBadge`, formatters)                     | ![Liste](docs/catalogue/list.png)              |
| An empty list says what to do                                                                                                        | `ListPage` `isEmpty`, `empty`                                                | ![Boş liste](docs/catalogue/list-empty.png)    |
| Everything about one record, its next step                                                                                           | `RecordPage` (ui `RecordHeader`, `NextStepBar`, `ReadOnlyValue`)             | ![Kayıt](docs/catalogue/record.png)            |
| A new or changed record of 1–4 fields                                                                                                | ui `FormDialog` (480px, `FormGrid`)                                          | ![Küçük form](docs/catalogue/form-compact.png) |
| 5–7 fields                                                                                                                           | ui `FormDialog` (640px, two columns)                                         | ![Form](docs/catalogue/form.png)               |
| A new record of more than 7 fields: one screen, the seldom asked fields closed                                                       | `NewRecordPage`                                                              | —                                              |
| A job whose next step depends on the last one, an import                                                                             | `Wizard`                                                                     | ![Sihirbaz](docs/catalogue/wizard.png)         |
| Settings, saved per section                                                                                                          | `SettingsPage`                                                               | ![Ayarlar](docs/catalogue/settings.png)        |
| The reports                                                                                                                          | `ReportsList`                                                                | ![Raporlar](docs/catalogue/reports.png)        |
| Help: searchable, offline, this screen first (Yardım, F1)                                                                            | `HelpPanel`                                                                  | ![Yardım](docs/catalogue/help.png)             |
| After an update, once                                                                                                                | `WhatsNew` + `shouldShowWhatsNew`                                            | ![Yenilikler](docs/catalogue/whats-new.png)    |
| A screen's one tip                                                                                                                   | `ContextualTip`                                                              | —                                              |
| A delete or another irreversible step                                                                                                | ui `ConfirmDialog`                                                           | —                                              |

Rules every template keeps (and tests: each template's test clicks every button and fails on a
button that does nothing or on a raw value on screen):

- One primary per view: the page's action in its title row, a record's `NextStepBar`, a dialog's
  footer. An empty state's action is secondary.
- Counted status tabs, the search in the same place, an empty state that offers the next step.
- A passive button says why (`disabledReason`); a status is a `StatusBadge` of one of five roles.
- Money, dates, phones and plates through ui's formatters.
- **Order (4.1, TASARIM §6).** One content width: every page fills the content pane alike.
  Everything in a card: nothing stands bare on the page ground except the page's heading block
  and the tab list; a record's tab content sits in a card (`RecordTab.frame`, default `"card"`;
  `"cards"` when the tab brings its own), a list's table and empty state in the list's card, a
  report group in a card, a calendar with its bar in a card. Anything else a program draws goes in
  `ContentCard`; a table with its toolbar ("Kalem ekle") and its totals is one `TableCard`. Inside
  a card both draw flat (no frame in a frame). Blocks never touch: one rhythm, `--app-rhythm`
  (ui's `--hd-space-4`), between the head card, the tabs and the content, a toolbar and its
  table, a table and its totals, card and card; one card padding, `--app-card-padding`. Print in
  sight: a print action ("Yazdır", "… yazdır", "PDF") stands visible beside the next step
  (`RecordPage`) or beside ⋯ (`ListPage`), never only in the menu;
  `RecordPage.secondaryActions` names one or two frequent actions (two visible at most, print
  first). `@handijitcom/qa` measures all four on every screen.
- A settings section never holds a wizard (2.4.1): every section is a card on one page with its
  own save, so a wizard there is a second primary. A long flow (an import, a migration) gets its
  own page; the section holds one button that starts it. A development build warns when a
  `Wizard` (or records' `ImportWizard`) is drawn inside a `SettingsPage` section.

```tsx
<AppShell<Route>
  brand={{
    name: "Oto Servis",
    logo: <ProgramLogo glyph="car" size={28} label="Oto Servis logosu" />,
  }}
  items={[
    {
      id: "today",
      label: "Bugün",
      route: { view: "home" },
      icon: <HouseDoor />,
    },
    {
      id: "orders",
      label: "İş emirleri",
      route: { view: "orders" },
      icon: <ClipboardCheck />,
    },
    {
      id: "plan",
      label: "Randevular",
      route: { view: "plan" },
    },
  ]}
  settings={{ id: "settings", route: { view: "settings" } }}
  onOpenHelp={() => setHelpOpen(true)}
>
  <ListPage
    title="İş emirleri"
    primaryAction={{ label: "Araç kabul", onClick: openIntake }}
    tabs={{ items: counts, activeId: tab, onChange: setTab }}
    search={{
      value: query,
      onChange: setQuery,
      placeholder: "Plaka, müşteri ya da telefon",
    }}
    empty={{
      title: "Henüz iş emri yok.",
      description: "İlk iş emrini araç kabulle açın.",
      action: { label: "Araç kabul", onClick: openIntake },
    }}
    isEmpty={rows.length === 0}
  >
    <DataTable columns={columns} rows={rows} onRowActivate={openRecord} />
  </ListPage>
</AppShell>
```

## When to use it

Use it for the renderer (and main's scheduler) of a Han Dijit desktop program: one window, a
sidebar of sections, screens without URLs, data from main through IPC. It is not a router for a
web site, not an HTTP data-fetching library and not a component library — the controls are
`@handijitcom/ui`'s. It holds no license logic: the activation, the check and the read-only
decision are `@handijitcom/license`'s; the shell only draws the strip and greys the writes. Customer-facing documents (invoices, receipts, labels) are
the document packages' (`doc-template`, `print`), not this one's.

## API reference

### Pure (`@handijitcom/app-kit`)

| Name                                                                                                                | What it does                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `createFormat(options?)`                                                                                            | The formatters of one locale and one company. Options: `locale` (`tr-TR`), `currency` (`TRY`), `liraSign` (`false`), `timeZone` (`Europe/Istanbul`), `empty` (`–`), `percent`, `relative`, `byteUnits`.                                                                                                                              |
| `formatScaled(value, scale, { minDecimals?, maxDecimals? })`                                                        | Any safe integer at a scale: `formatScaled(125000, 4)` → "12,5".                                                                                                                                                                                                                                                                     |
| `outputFileName({ of?, document, detail? }, extension?)` (8.32)                                                     | The name of every file a program gives: `34-abc-123-is-emri-ie000038.pdf`.                                                                                                                                                                                                                                                           |
| `periodOf`, `periodChoiceOf`, `periodText`, `periodFileDetail`, `EVERY_DAY`, `PERIOD_CHOICES` (8.32)                | A list's, report's and statement's period: the days of a choice, their words, their part of a file's name.                                                                                                                                                                                                                           |
| `formatQuantity(qty4, unitDecimals, unit?)`                                                                         | A `Qty4` with the unit's 0–4 decimals: "12,5 kg".                                                                                                                                                                                                                                                                                    |
| `formatMoney(kurus, currency?)`, `formatKurus(kurus, currency?)`                                                    | A `Kurus` at its currency's minor digits: "1.234,56 TL" (the digits are `@handijitcom/tr`'s `formatLira`), "50,00 USD", "3.750 JPY"; `formatKurus` without the currency.                                                                                                                                                             |
| `formatPrice(price4, currency?)`, `formatRate(rate6)`, `formatPct(pct2)`, `formatPpm(ppm)`                          | "12,30"; "34,123456"; "%20", "%12,5"; "%1,7925".                                                                                                                                                                                                                                                                                     |
| `formatDay(value, { timeZone? })`, `formatDateTime(value, { timeZone? })`                                           | A calendar day as it stands, an instant on its day; an instant as "10.11.2026 14:05" — in the company's time zone, never the computer's.                                                                                                                                                                                             |
| `formatRelativeDay(iso, today)`, `formatBytes(bytes)`                                                               | "bugün", "dün", "3 gün önce", "yarın"; "4,2 MB".                                                                                                                                                                                                                                                                                     |
| `formatDebt(debt)`, `debtParts(debt)` (8.23)                                                                        | "8.625,00 TL borç, gecikmiş 2.875,00 TL (2 gün)"; "8.625,00 TL borç · 2 gün gecikti" when all of it is late.                                                                                                                                                                                                                         |
| `parseDecimal(text, scale)`, `parseQuantity`, `parseKurus(text, currency?)`, `parsePrice`, `parseRate`, `parsePct`  | Typed text in the data contract's grammar: "12,5" at 4 → 125000, "1.250" → 12500000, "0.250" → 0,25; an amount or a price reads "1,500" as 1.500; null when it is not a number. A lira amount with its sign or "TL" ("₺3.490,50") is read by `@handijitcom/tr`'s `parseLira`.                                                        |
| `todayIso(time?, timeZone?)`, `daysUntil(iso, today?)`, `DEFAULT_TIME_ZONE`                                         | Today (or an instant's day) in the company's time zone; whole days between two calendar days (`@handijitcom/date`).                                                                                                                                                                                                                  |
| `mergeTexts(defaults, overrides?)`, `fillText(text, values)`                                                        | A package's texts with a program's words laid over them at any depth; `{name}` placeholders filled.                                                                                                                                                                                                                                  |
| `applyMove`, `sameRoute`, `standsAt`, `createRouteIdentity`                                                         | The navigation stack as pure functions (at most 50 routes); the key that makes a record screen start fresh.                                                                                                                                                                                                                          |
| `visibleNavGroups`, `navItemsOf`, `currentNavItem`, `navShortcutOf`, `navCommands`, `withoutWriteCommands`          | The sidebar's model (engine-kit's `NavGroupLike` fits `NavGroupBase`): hidden sections out, the current one, ⌘1–9, a palette command per section, the palette of a read-only program.                                                                                                                                                |
| `ReadOnlyNotice`                                                                                                    | `{ message, tooltip }`: what the shell says while the program is read-only. The license package derives it.                                                                                                                                                                                                                          |
| `createDataBus({ areaOf?, depends? })`                                                                              | Who reads what: `invalidate(...areas)`, `reloadAll()`, `subscribe(channel, listener)`.                                                                                                                                                                                                                                               |
| `fitColumns`, `trackMinWidth`, `widenTrack`, `platformOf`, `modifierLabel`                                          | `fitColumns` is deprecated; a track's narrowest width (`px` or `rem`), a track at least as wide as its content; `mac` / `windows` / `other`; "⌘" or "Ctrl+".                                                                                                                                                                         |
| `UserError`, `isUserFacing`, `userMessageOf`, `failedResult`, `withUserErrors`                                      | Main's failures in Turkish: a refusal raised on purpose, whether a failure's message is the user's (a `ServiceError` of a package, a data process code, the program's `refusalCodes`), the sentence, a channel's `{ ok: false }`; every IPC handler wrapped so a failure reaches the window as `@handijitcom/electron`'s `IpcError`. |
| `messageOf`, `failureText`, `reasonFirst`                                                                           | The page's reading of a failed `invoke`: main's Turkish sentence, or the fallback.                                                                                                                                                                                                                                                   |
| `createQuitSequence({ windows, stop, quit, stopTimeoutMs? })`                                                       | Main's quit in order: windows, then the data process, then the program.                                                                                                                                                                                                                                                              |
| `parseShortcut`, `matchesShortcut`, `formatShortcut`, `shortcutKeys`, `findShortcutConflicts`, `RESERVED_SHORTCUTS` | Shortcuts as text ("Mod+Shift+Enter"; `Mod` is ⌘ on a Mac, Ctrl elsewhere): read, matched (a letter by its position too; a letter's Shift counts), written per platform, and a keyboard map's conflicts.                                                                                                                             |
| `calendarDays`, `shiftRange`, `rangeStart`, `rangeTitle`, `overlappingEvents`, `SHORT_DAY_NAMES`                    | The days a calendar draws, the range before or after, its heading, the events of one resource that overlap.                                                                                                                                                                                                                          |
| `createDiagnostics(input)`, `redact(text)`                                                                          | The diagnostics bundle's text, with e-mail addresses, phone numbers, IBANs, identity numbers, keys, tokens and home folders blacked out.                                                                                                                                                                                             |
| `DEFAULT_LABELS`, `mergeLabels(overrides?)`                                                                         | Every word the kit shows (Turkish), and a program's overrides.                                                                                                                                                                                                                                                                       |
| `whatsAppNumber(phone)`, `whatsAppLinks(number, text)`, `WHATSAPP_TEXT_MAX` (7.1)                                   | A Turkish mobile phone as WhatsApp's number ("0532 123 45 67" → "905321234567"; a landline or a foreign number → null) and the two links of a chat with a ready text: the application's `whatsapp://send` and `https://wa.me/`; a ready text is at most 4,000 characters.                                                            |
| `fillMessage(text, values)`, `messageMoment(instant)`, `COMMON_MESSAGE_MARKS`, `MessageTextDefinition` (7.2)        | A ready text with its marks filled ("Sayın {müşteri}"); a mark without a value is left out, never printed; the marks every text has.                                                                                                                                                                                                 |
| `paymentBalance(total, lines, changeMethods?)` (7.2)                                                                | What several payments cover: paid, remaining, the change given back (out of cash only) and what is over.                                                                                                                                                                                                                             |
| `overlappingPlaces(events)`, `eventPlaceKey(place)` (7.2)                                                           | The clashes by event AND resource: an event on two vehicles is marked only where it clashes. `calendarDays`, `shiftRange` and `rangeTitle` take `twoWeeks` and the timeline's `month`.                                                                                                                                               |

### React (`@handijitcom/app-kit/react`)

| Name                                                                                                                                                                                                                                               | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppKitProvider`, `useAppKit`                                                                                                                                                                                                                      | `labels` (any word), `locale`, `reloadAll`. Optional.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `createNavigation<Route>(options?)`, `NavigationProvider`, `useNavigation`, `useOptionalNavigation`, `useLeaveGuard`, `useLanding` (8.13)                                                                                                          | The program's typed stack; `useLeaveGuard(isDirty)` → `{ isAsking, proceed, stay, release }`. After an awaited save or removal a page is opened with `useLanding()`'s `land(route, "replace"?)`, never with `navigate`: whoever went elsewhere meanwhile stays there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `AppShell`                                                                                                                                                                                                                                         | `brand` (`name`, `logo`, 2.0: `company`), `items` (4.0: no limit; many scroll inside the sidebar), `settings`, `onOpenHelp` (F1), `groups` (deprecated) (items: `id`, `label`, `route`, `icon`, `badge`, `matches`, `isHidden`, `tourId`), `title`, `search`, `onOpenCommands`, `commandsHotkey`, `actions`, `banner`, `footer`, `user`, `shortcuts` (a program gives its own to `ProgramFrame`: `ProgramShortcut`, `programShortcutConflicts`), `toasts`, `isSidebarCollapsed`, `onSidebarCollapsedChange`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `HomePage`, `ListPage`, `RecordPage`, `SettingsPage`, `ReportsList`, `RulesPanel` (8.0), `HOME_LIST_LIMIT` (1.8)                                                                                                                                   | The page templates: see "Page templates".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `CompanyLogoField`, `prepareLogo`, `contentBox`, `fittedSize`, `svgWithViewBox`, `LOGO_MAX_SIDE` (4.4)                                                                                                                                             | Ayarlar › Firma's logo (printed only, ORTAK D30): Logo yükle, preview, Değiştir, Kaldır; PNG, JPG or SVG made ready (margins trimmed, transparency kept, an SVG's view box set). `CompanyLogoSettings` (program-react) wires it to the company's channels.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GuidedTour`, `GuidedTourRunner`, `TourOffer`, `tourSteps` (4.4)                                                                                                                                                                                   | Guided tours (TASARIM §11): steps of ui's `Tour` (with a `TourMotion` loop) that open their own screens (4.5: `open` clicks to a record's page, e.g. a list's first row); `ProgramFrame`'s `tours` are listed in Yardım and the first start offers the general one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `ContentCard`, `TableCard`, `CardScope`, `useInCard` (4.1)                                                                                                                                                                                         | A page's card and a table with its toolbar and totals as one card (R2, R3); flat inside a card. `CardScope` marks a container that draws a card itself. `TableCard isFill` (7.3) takes the height the page leaves, for a `VirtualTable`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `Facts`, `Fact`                                                                                                                                                                                                                                    | What a record says of itself, only to be read: each name over its value, as many beside each other as fit, four at the most. `onOpen` makes the value a link, `isWide` gives it a line, `isOptional`, on one or on the whole group, leaves out what is empty (else "–"). A long e-mail address or IBAN breaks at its own marks. Beside a form's fields use ui's `ReadOnlyValue`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `useAccountStatus`, `AccountState`, `StatementTable`, `CollectDialog`, `CustomerSideCard` (4.2), `formatBalance` (4.3)                                                                                                                             | The cari kart (UX.md item 8): the account state for a record's status ("X TL borçlu", "X TL alacaklı", "Borç yok"; 8.23: a debt late in part, `overdueAmount`, is one amber sentence there, and its late part a red line of its own in `AccountState` and `CustomerSideCard`; never a signed balance, "Kalan borç" column; 8.20: `StatementTable isSupplier` for a supplier's), the statement card with its period (`range` left out: every movement), its visible Yazdır and Excel and linked documents (8.34: `rows` oldest first, shown newest first; 8.32: rows with `type`, `about` and `description` have a column each, `aboutLabel` names the record's; what was paid is below zero), "Tahsil et" (amount; Nakit, Kart, Havale; more than the debt is asked about, the yes sent as `accept`; `note` says what the debt is for), the customer beside a record of theirs. Amounts in kuruş.                                                                                                                                                             |
| `PaymentLines`, `DebtorsTable` (7.2)                                                                                                                                                                                                               | A document paid in several ways (a row each, the bank of a transfer, "Ödeme ekle" with what remains, the change); Borçlular with the days late, rows to tick for one job. `CollectDialog` takes `banks` and the engine's own ways to pay (`methods`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `PeriodPicker` (8.32)                                                                                                                                                                                                                              | Bugün, Bu ay, Geçen ay, Bu yıl, Geçen yıl, Tümü or, with "Tarih seç", two days in boxes of their own: the one period control, on one line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `SuggestField` (8.32), `fillFields`, `clearFields` (`.`)                                                                                                                                                                                           | One field both typed in and picked from (a plate, a name, a phone, a make): `search(text)` gives the registered ones as it is typed, the latest for "" when it is pressed empty; `onPick` gives the chosen row; `newLabel` names the row of a text nothing is found for; `onClear`, given while a record is picked, draws the button that takes it back. None picked, the text stays. `fillFields` writes the pick into the form: blank fields and what an earlier pick wrote, never what the user typed (`kept` names those).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `DiscountField`, `discountCell` (8.32), `parseDiscount`, `discountText`, `discountName` (`.`)                                                                                                                                                      | A discount on the whole, as it is said: "250" an amount, "%10" a share, kept apart as `Discount`. What it comes to and its upper bound are the engine's; a sentence `onSave` answers keeps the cell open.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `ChargeDialog` (8.32)                                                                                                                                                                                                                              | "Borç yaz": a customer's debt written by hand (amount, day up to today, description); with `value`, "Borcu düzelt". Drawn while it is open.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `DuplicateNotice`, `SignatureField`, `WholeNumberInput`, `Reference`, `useOpen` (7.2)                                                                                                                                                              | "Bu bilgilerle bir kayıt var"; a signature as a PNG data URL; a whole number with its unit; another record named on a screen, opening its page (`onOpen={open("party", id)}`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `tourTargets` (7.2)                                                                                                                                                                                                                                | The elements a guided tour points at, found by what the user sees (a menu item, an action, a tab, a list's first row).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `StartChecklist`, `HelpPanel`, `searchHelp`, `ContextualTip`, `WhatsNew`, `shouldShowWhatsNew` (1.8)                                                                                                                                               | First run and help (TASARIM §11).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `ShellBar`, `useInShell` (2.0)                                                                                                                                                                                                                     | `ShellBar` (`title`, `crumb: { back, current }`, `actions`) fills the shell's top bar from a page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `PhotoDropZone`, `PHOTO_TAGS`, `PhotoItem` (6.0)                                                                                                                                                                                                   | One drop zone for photos: several at once, thumbnails, an optional tag chip each; `onChange` gets the list with `data:` URLs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `Page`, `useFooterClearance`                                                                                                                                                                                                                       | A screen with its sticky action bar (`footer`); a bar a screen draws itself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `VirtualTable`                                                                                                                                                                                                                                     | `columns`, `rows`, `rowKey`, `total` / `hasMore`, `onEndReached`, `isLoading`, `error`, `onRetry`, `empty`, `sort` / `onSort`, `onOpen`, `onActiveChange`, `activeKey`, `selection` / `onSelectionChange`, `rowTone`, `rowHeight`, `footer`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GlobalSearch`                                                                                                                                                                                                                                     | `search(query)`, `onOpen(hit, { isScanned })`, `isScan`, `icons`, `kindLabels`, `placeholder`, `debounceMs`. Ctrl+K (⌘K) and `/` outside a field focus it unless a screen took the key; ⌘F stays the screen's (the record list's search).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `SHELL_KEYS`                                                                                                                                                                                                                                       | The shell's keys for the program's keyboard map and conflict check: global search Ctrl+K (⌘K) and `/`, commands Ctrl+Shift+P (⇧⌘P), sections ⌘1–9, Back Alt+← and ⌘[.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `useCommandPalette({ isBlocked? })`                                                                                                                                                                                                                | `{ isOpen, open, close, paletteKey, paletteProps }` for ui's `CommandPalette`; `paletteProps.hotkey` is Ctrl+Shift+P (⇧⌘P).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ReadOnlyProvider`, `useReadOnly`, `ReadOnlyBanner`, `WriteButton`, `WriteFormDialog`                                                                                                                                                              | The notice for everything below; the strip (`notice`, `actions`: the ways on); ui's `Button`, greyed with a tooltip while read-only (`isWrite={false}`: open). `WriteFormDialog` (7.3): ui's `FormDialog` with its save greyed the same way. `reads` of both (8.26): `useLoad`'s answers, `reads={[plan, accounts]}`; nothing is saved, by Enter either, until every one has arrived, and the button says why; the dialog draws a failed one's sentence with "Yeniden dene". `NewRecordPage` and `Wizard` take it as well (8.27): a wizard's `reads` hold what writes (the finish, an `isWrite` step), a step's own `reads` hold its İleri and the finish. `hasQuestions` of both (8.31): main's `details.accept` question is asked and `onSave(yes)` runs again on yes; a program's own form uses `useAcceptQuestion`. 8.36: the provider also closes the editable cells of every `DataTable` below it (ui's `isAlwaysEditable` leaves one open), and `EditableGrid` is only read, with the reason under it (`isWrite={false}` for one that writes nothing). |
| `SettingsLayout`, `SettingsGroup`, `SettingsRow`, `SettingsBlock`                                                                                                                                                                                  | The settings screen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `createDataHooks<Channels>(options)`, `offsetPaging`                                                                                                                                                                                               | `useQuery`, `useAction`, `usePagedQuery`, `call`, `invalidate`, `reloadAll`, `bus`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `hasOpenDialog`, `createTextsContext`, `ScreenErrorBoundary`, `useOnScreen` (8.8)                                                                                                                                                                  | A surface owns the keyboard; a package's texts provider; "Bir şeyler ters gitti" instead of a blank window (`ProgramFrame` draws it around every screen); whether a component is still on screen after a wait: whoever left is not pulled back.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `UnsavedWorkGuard`, `askBeforeLosingWork`, `hasUnsavedWork`, `useHasUnsavedWork`, `useUnsavedWork`, `signInKeepingWork`, `resetLossAcceptance`, `useLossQuestion`, `answerLossQuestion`                                                            | The one question before a session exit drops unsaved changes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `installEarlyInput`, `armEarlyInput`, `releaseEarlyInput`, `holdWhileLoading`, `uninstallEarlyInput`, `ScreenLoading`, `useEarlyInput`, `useReleaseEarlyInput`, `createEarlyInput`, `typesCharacter`, `isShortcut`, `isTypingTarget`, `insertText` | Keys typed while a screen opens land in its first field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `ListDetail`, `EditableGrid`, `Dashboard`, `Wizard`, `CalendarBoard`, `KanbanBoard`, `SalesRegister`, `DocumentEditor`, `ReturnEntry`, `Comparison`, `PatternState`                                                                                | The screen patterns and their four states.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `WIZARD_KEYS`, `DASHBOARD_KEYS`, `CALENDAR_KEYS`, `calendarKeys`, `KANBAN_KEYS`, `SALES_KEYS`, `DOCUMENT_KEYS`, `RETURN_ENTRY_KEYS`, `COMPARISON_KEYS`, `useShortcuts`, `currentPlatform`                                                          | Each pattern's keyboard map; a screen's shortcuts as one `onKeyDown`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `CompanyPicker`, `CompaniesSettings`, `TrashScreen`, `UndoButton`, `KeyboardMap`, `DiagnosticsPanel`, `HelpScreen`, `FirstRun`                                                                                                                     | The ready screens. Help's tour button calls the program's `onStartTour` (ui's `Tour`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

### Program React (`@handijitcom/app-kit/program-react`, 3.0)

A desktop program's frame and the hooks its screens use under it; the only React that needs
`@handijitcom/electron`, `@handijitcom/license` and `@handijitcom/program-identity`, so
`/react` and `/records` install without them (a domain's screens, a web panel).

| Name                                                                                                                                                                                                                                    | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ProgramFrame`                                                                                                                                                                                                                          | The update gate and banner, the license's gate and strip (`LicenseGate`, `LicenseBanner`), the read-only mode of the writes, the shell with the program logo, the menu, Yardım, the theme followed from main. `newRecordKey` (8.19; on by default since 8.23.1, unless `shortcuts` has a Ctrl+N of its own; `false` turns it off): Ctrl+N presses the open screen's "Yeni …" button (`isNew` on a template's action or a `WriteButton` marks one that is named otherwise; `pressNewRecord` is the press itself). `isWriteRoute` (8.21): the screens that are a form from the start; while the program is read-only no key, help link or notice opens one, and a key that opens a form in a window is marked `writes`. |
| `BackupSettings`                                                                                                                                                                                                                        | Ayarlar > Yedekleme, the same in every program.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `LicenseSettingsSection`, `LICENSE_SECTION` (7.0)                                                                                                                                                                                       | Ayarlar > Lisans, the same in every program (`@handijitcom/license`'s `LicenseSettings`), as the section `LICENSE_SECTION` of `SettingsPage`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `useLoad`, `useMoreList` with `ListCount` (8.15: a list that grows, 100 rows at a time or your `pageSize`, and the line under it), `readAll`, `LOAD_FAILED`, `useSeen`, `useTakenBack` (8.11), `useProgramClient`, `useDocumentActions` | The program hooks under `ProgramFrame`; `useTakenBack` tells the open screens that many rows were taken back (`ImportPage` tells it by itself). A row that no longer fits its tab or search by what was written in its cell stays in its place in a `useMoreList` until another question is asked or the list is opened anew (8.22); `data.kept` says how many such rows there are, and `total` never counts them.                                                                                                                                                                                                                                                                                                    |
| `WhatsAppDialog`, `WHATSAPP_DIALOG_TEXTS` (7.1)                                                                                                                                                                                         | "WhatsApp'ı metinle aç", one standard in every program (ORTAK §13: the program sends nothing): the ready texts that fit (a choice for two or more), the person's mobile phone, the message to change; "WhatsApp'ı aç" opens the chat with it (`client.whatsapp.open`), "Metni kopyala" puts it on the clipboard; without a mobile phone only the copy works and the passive button says why. `onOpened` and `onCopied` tell the screen (a reminder marked invited).                                                                                                                                                                                                                                                   |
| `EngineProvider`, `useEngine<Profile>()` (7.2)                                                                                                                                                                                          | What an engine's screens reach: `call`, `term`, `lower`, `has(module)`, `recordOf`, and the printouts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `DayStart` (8.7)                                                                                                                                                                                                                        | Under `EngineProvider`, around the screens: runs the engine's day channel (`channel="shell.day.start"`) before the first of them; the scheduler runs the same one overnight.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `PrintoutProvider`, `usePrintouts()` (7.2), `useKeptPrintouts()` (8.24)                                                                                                                                                                 | `print`, `printAll`, `printMerged`, `show`, `excel`, `saveFile` over main's output channels; failures are said. A document printed or saved as a PDF is kept by the engine's `outputs.keep` (8.18), one only looked at is not; it is told `by: "print" \| "pdf"` and `useKeptPrintouts()` counts it (8.24).                                                                                                                                                                                                                                                                                                                                                                                                           |
| `ProgramSearch`, `ProgramRecordDialog`, `loadTiles`, `createHelpScreenOf`, `sayError` (7.2)                                                                                                                                             | Ctrl+K over `shell.search` and `shell.scan.route`; a record's dialog from its definition; Bugün's reads; the help topic of a screen out of the menu; a failure in the user's words.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `useProgramRecordCells(record, { canWrite?, onChanged?, refFilters? })` (8.20)                                                                                                                                                          | `cells("phone")` for a `DataTable` column over the engine's record: edited in place, or closed with its reason, as the definition says; saved the way the record's form saves. The `useMoreList` that draws the row keeps it in its place (8.22), with nothing to set.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `MessageDialog`, `MessageButton`, `PhoneWithMessage` (7.2)                                                                                                                                                                              | The program's ready texts filled for a record, in `WhatsAppDialog`; the ways to it from a row.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `useCompanyVatRate()` (8.21)                                                                                                                                                                                                            | the company's VAT rate (`Pct2`: 2000 is %20) for a page to show; the data process reads it with `companyVatRate(settings)` (main entry), whose program default is `createSettingStore`'s `defaults: { [VAT_RATE_SETTING]: 2_000 }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `useCompanySettings`, `useMessageTextSettings`, `useSettingsForm` (7.2)                                                                                                                                                                 | Ayarlar's Firma (the company, "KDV oranı", "Banka hesapları" for engine-kit's `BANK_ACCOUNTS_SETTING`) and Mesaj metinleri, and the form behind any settings section, to spread into a `SettingsPage` section.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `ThemeSettings` (8.32)                                                                                                                                                                                                                  | "Tema" (Açık, Koyu, Sistem): `ProgramFrame` puts it in every program's Ayarlar › Görünüm.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `useDocumentChoiceSettings`, `DOCUMENT_CHOICE_CHANNELS` (8.16)                                                                                                                                                                          | Ayarlar's Belge seçenekleri over doc-template's `documentChoiceOps`: what the program's documents print and the note under them; only what one of them has is shown.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `useOpeningHours`, `useNumberSettings` (8.3)                                                                                                                                                                                            | Sections of a page's "Kurallar": the week's opening hours with the closed days over the `calendar.hours.*` and `calendar.closedDays.*` channels (`OPENING_HOURS_CHANNELS`); numbers, percentages and money of settings, each with its limits.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `useFormSave`, `ReasonDialog` (8.3)                                                                                                                                                                                                     | A form's save outside a record's dialog: busy, the refusal on its field or over the buttons, what is missing said on a click; the dialog of an act that asks only why, or may be told it (`isOptional`: a cancellation, what is taken back).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `RecordListSettings`, `SampleSettings`, `ImportSettings`, `ImportPage` (7.2)                                                                                                                                                            | A short record list as a section (8.15: past 200 rows it is searched and grows; 8.20: a column whose `key` is a field is edited in its cells, the name opens the record), Örnek veri, İçe aktarma and its page. `ImportPage onDone(outcome)` (7.3): `"imported"`, `"cancelled"` or `"undone"` (`ImportOutcome`).                                                                                                                                                                                                                                                                                                                                                                                                      |
| `FirstStart` (7.2)                                                                                                                                                                                                                      | `ProgramFrame`'s `firstRun`: the setup choice, the company's name, sample or empty.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### Main (`@handijitcom/app-kit/main`)

| Name                                                                                                    | What it does                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `createScheduler({ store, timeZone?, now?, maxWaitMs?, retryMs?, concurrency?, messageOf?, onError? })` | The program's clock: `register(job)`, `start()` (reads the last runs, makes up the missed ones), `stop()`, `runNow(id)`, `statuses()`, `subscribe(listener)`. A store that throws, or a damaged time in it, never stops the clock.                                 |
| `Job`                                                                                                   | `id`, `label`, `schedule` (`every` minutes, `daily` at "HH:MM", `day-change`), `run({ reason, since, missed, signal })`, `runAtStart`, `catchUp` (default true; false skips to the next time and counts only the times since the start), `timeoutMs`, `isEnabled`. |
| `bindSchedulerTray`, `schedulerTrayItems`, `nextOccurrence`, `occurrencesBetween`                       | The jobs in the system tray; when a schedule fires next; the times it fired between two instants.                                                                                                                                                                  |

### Records (`@handijitcom/app-kit/records`)

| Name                                                                                                            | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RecordScreen`                                                                                                  | A record's whole screen from engine-kit's `RecordDefinition` and main's `invoke` (the screen makes its client with `createRecordClient`), or a `RecordClient` of the program's own: list, search (⌘F), filters, sorting, multi-select, the bulk bar, the form, the Trash, print, export and import when `files` has main's `print`, `saveExport`, `pickImport`.                                                                                                                                                                              |
| `RecordForm`, `RecordField`, `FieldRenderer`                                                                    | The form of one record and one field by its kind, on ui's controls: a `ref-list` as chips with main's search, a `rows` field as a small table (a cell per column, add and remove, each refused cell's sentence under it).                                                                                                                                                                                                                                                                                                                    |
| `ImportWizard`, `BulkBar`, `RecordFilters`, `useRecordList`, `useRefLabels`                                     | The import (engine-kit's `recordImportFields` matched by `@handijitcom/data`'s `suggestMapping`, a dry run, the engine's questions asked in one window with a line for each, one undo); the selection bar; the filter strip; the list's rows; the names a `ref` or `ref-list` field points at (a `ref-list` filter takes several).                                                                                                                                                                                                           |
| `useRecordCells({ definition, terms, client, options?, refLabels?, canWrite?, onChanged? })` (8.20)             | The same over a `RecordClient` of your own. Closed: a field main fills (`computed`), the title, a long text, a list (`page`), a document without a `final` field (`final`); in a row: a final document, a deleted record, a field its form does not ask, a value or a deciding field the row does not carry. A value changed elsewhere meanwhile is said, not written over.                                                                                                                                                                  |
| `createRecordClient(definition, invoke)`                                                                        | engine-kit's `RecordClient` over the record's channels (ORTAK §10: `<channel>:list`, `get`, `save`, `remove`, `restore` and what the definition declares, `party.account:save`), typed by the definition: each method invokes its channel with its input. A thrown failure rejects as a `ServiceError` in its IPC shape (`{ name, code, message, fields, details }`, rebuilt from plain data); an action the record does not declare rejects as `UNKNOWN_METHOD` with nothing sent. `RecordInvoke`: `(channel, input?) => Promise<unknown>`. |
| `rowOf`, `isRefusal`, `RecordRefusal`, `displayValue`, `fieldProblem`, `valuesToSave`, `titleOf`, `recordTerms` | An answer's row or refusal; a value as read; why a value cannot be saved; the values as main stores them; a record's title and names in the sector's terms.                                                                                                                                                                                                                                                                                                                                                                                  |
| `createDraftStore`, `memoryStorage`, `useDraft`, `DraftNotice`                                                  | Drafts of half-filled forms, offered back when the form opens again; 30 days.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `RecordScreen` `can`, `childRecords`, `onOpenChild`, `onCreateChild`                                            | engine-kit's `permissions`: without `read` the screen says so and asks nothing; without `write` no new, save, import or bulk change; without `remove` (default `write`) no delete or bring-back. `children`: a tab per child whose `{ definition, client }` the program gives, listed through the child's `ref` filter on `via`. A `document` whose `final` field has a value is read-only and never deleted.                                                                                                                                |
| `RecordScreen` `revision`                                                                                       | `revision`: a new value reads the list and the open record again, keeping the selection and the detail's tab (never a `key` for that). Every list column is drawn: the first one stays while the others scroll sideways. A read-only field reads as text under its label; an `integer` with `grouping: false` is written as it is ("2019").                                                                                                                                                                                                  |
| `RECORD_TEXTS`, `RecordTextsProvider`, `useRecordTexts`, `RECORD_KEYS`, `AnyRecordDefinition`                   | The screen's words, its keys (⌘N, ⌘S, ⌘⇧S, ⌘F, Delete, ⌘P, ⌘⇧E, ⌘O) and the definition type it takes.                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## Guides

### A program's start, bridge and frame (`/program`, `/preload`, `ProgramFrame`)

Every Han Dijit desktop program starts, bridges and frames itself the same way; the code lives here
once (AGENT_GUIDE §6) and `desktop-app-template` only calls it.

```ts
// main
import { startProgram } from "@handijitcom/app-kit/program";

startProgram({
  product: "oto-servis",
  name: "Han Dijit Oto Servis",
  paths: { renderer, preload, dataProcess },
  channels, // the data process's channels a page may call
  writeChannels, // refused while the license is read-only
  // @handijitcom/license/main: createLicense({ product, appVersion }) for the target `handijit`,
  // createLocalLicense(...) for `test`
  license,
  testHooks: target.testHooks,
  updater: (context) => startProgramUpdater({ slug, apiBaseUrl, engine, context }),
});

// preload
import { exposeProgramBridge } from "@handijitcom/app-kit/preload";
exposeProgramBridge();

// page
import "@handijitcom/app-kit/program.css"; // or the engine's one stylesheet, which holds it
import { ProgramFrame } from "@handijitcom/app-kit/program-react";
<ProgramFrame name glyph bridge initial={{ view: "today" }} items={menu} settings help>
  {(route) => screenOf(route)}
</ProgramFrame>;
```

- `startProgram`: the test data switch of a local build, the development data folder, the claim on the data
  folder (8.27.2: a second launch writes nothing, brings the open window to the front and leaves), the company
  registry (3.0: a new data file set up as the registry's company, `core.company.ensure` of
  engine-kit 1.9, before `setup` and the first window), the data process in Electron's utility
  process, the license's channels (`registerLicenseIpc`) and its guard in front of every page call
  (`program:invoke`: a write channel is refused with the license's `READ_ONLY` while
  `license.isWritable()` is false; reads, reports, backups and exports stay open; a data refusal
  comes back as an answer), the backup with its automatic job and the program's jobs on the
  scheduler, the backup at close, the tray, the updater, then the window; once the window is on
  screen (electron's `afterWindow`), `license.start()`. The quit waits for the scheduler, the
  backup and the data process; opened again meanwhile, the program ends whole and then starts once more (8.27.2). Channels: `program:invoke`, `program:info`, `program:seen`,
  `program:mark-seen`, `backup:*`, `document:*`, `external:whatsapp` (`PROGRAM_CHANNELS`).
- An update that changes a large file's schema (8.28): when the program's window has not come 1.5 s after the
  launch, `startProgram` shows a small one, "Kayıtlarınız yeni sürüme hazırlanıyor. Lütfen programı kapatmayın.", until
  the program's own is on screen. It cannot be closed; a second launch brings it to the front. The sign is the
  copy the data process puts in the backups folder before its first change, so an ordinary start never shows it, nor does
  an encrypted program, whose window comes before its data. A test's launch (`--handijit-app-data`) shows it only with
  `--handijit-preparing-window`, so the first window stays the program's own.
- `createProgramClient(bridge)` (pure entry): the page's calls; `call` answers a value or a refusal
  (`isProgramRefusal`). `transfer.readText({ extensions: ["ics"] })` answers a text file the user picks
  as `{ fileName, text, error }`; its path stays in main.
- `ProgramFrame`: the update gate and banner, the license's gate (`LicenseGate`: on a computer
  without a license the activation screen with the program's logo and name and the key field), the
  license's strip (`LicenseBanner`: the last 14 days, or why the program is read-only), the
  read-only mode of every `WriteButton` (`readOnlyNoticeOf`), the shell with the program logo, the menu
  (no limit: the items scroll inside the sidebar, Ayarlar and Yardım stay pinned), Yardım (F1,
  `HelpPanel`), the theme followed from main.
- `ProgramFrame`'s `tabs` (8.34): every screen in a tab that stays as it was left, one for each view and record (`identity`
  says otherwise: `start` and `tables` are one place). A guided tour's step shows a screen on the section its route names, else on its first. A screen keeps its section with `useSection`, its search and filter
  with `useTabState`, and names its tab with `useTabTitle`; a save goes on with `land(route, "replace")`. The button
  of a notice ("Kaydı aç", "Geri al") opens its screen with `useShellNavigate`, as its tab may be closed by then. A screen that is
  a form from the start is one of `isWriteRoute`: saved, it makes room for what it opens. A dialog that saves closes itself.
- `ProgramFrame`'s `bar` (8.34): the figures under every screen, a module constant. `read(run)` answers each item's figure
  from the query of the list its `open` leads to; null where it is not known.

  ```tsx
  const BAR: ProgramBar<Route> = {
    items: [
      {
        id: "open",
        label: "Açık adisyon tutarı",
        kind: "money",
        open: { view: "orders", section: "open" },
      },
      {
        id: "low",
        label: "Azalan ürün",
        kind: "count",
        open: { view: "stock", section: "low" },
        isWarning: true,
      },
    ],
    read: (run) => run("bar.read", {}),
  };
  ```

- `ProgramFrame`'s `firstRun` (3.1.1): `(done) => <FirstRun … onFinish={… done} onSkip={done} />`,
  drawn once per installation (`FIRST_RUN_SEEN`); never decide it by the company, which
  `startProgram` sets up before the first window.
- What the read-only mode greys, with its reason: "Yeni …" (`ListPage`, `HomePage`, `ListDetail`,
  an empty list's action), a form's "Kaydet" (`SettingsPage`, `RecordFormDialog`,
  `WriteFormDialog`, `ReturnEntry`), a `Wizard`'s finish, "Tahsil et", a sale's payments, a
  document's new line, the company's logo, a record's destructive actions; the keys that do the
  same do nothing. A print action stays open, and so does one marked `isWrite: false`. A
  record's `nextStep`, `actions` and `secondaryActions` and a home row's action may only open
  something: mark the ones that write with `isWrite: true`.
- `program.css` holds app-kit's stylesheets and those of the packages app-kit depends on. A package
  that depends on app-kit (`@handijitcom/report`) has its own, imported after it by whoever brings the
  package: the engine's one stylesheet, or a program's when it has no engine.
- `programLicense(target, { product, version, localState })` (7.3): a local build opened in another
  license state (`LOCAL_LICENSE_STATES`: `active`, `expiring`, `expired`, `revoked`, `released`,
  `activation`) to see the read-only program. A production build ignores it. Read the state from
  the command line only behind a build-time constant, so a production build holds no such switch.
- `BackupSettings`: Ayarlar > Yedekleme, the same in every program. At its end "Tüm verileri sil" (8.16):
  a backup first, then every record, attachment and setting; the license, the backups and the recovery
  code stay. Cut short, it is finished at the next start.
- Görünüm (8.16): `SettingsPage` adds it by itself: the text size of the whole window, kept for this
  computer (`client.textSize`); printed documents keep theirs.
- `LicenseSettingsSection` (7.0): Ayarlar > Lisans, the same in every program, as the section
  `LICENSE_SECTION` of `SettingsPage`: the holder, the key's last four
  symbols, the state, the last day ("Süresiz"), the last check and "Şimdi denetle".
- Documents: every program prints and saves doc-template's HTML through `document:print` and
  `document:save-pdf` (`{ html, title, widthMm?, heightMm?, fileName }`, A4 unless given). A receipt
  roll (under 100 mm wide, no height or the theme's nominal 297) is as long as its content; receipts
  merged into one document each take a page as long as the longest (`@handijitcom/print` 1.6); a page
  spreads `useDocumentActions()` into `DocumentPreview` for its Yazdır and PDF kaydet, and its
  preview (2.4: `document:preview`, main's one-time `hd-doc://` address under the document's own
  policy, so its inline styles apply and no script of it runs).
- WhatsApp with a ready text (7.1, ORTAK §13: the program sends nothing): `external:whatsapp`
  (`client.whatsapp.open({ phone, text })`) takes a Turkish mobile phone and a text of at most
  4,000 characters, builds the link itself and opens the chat in WhatsApp's application when one
  takes `whatsapp://` links (`app.getApplicationNameForProtocol`), otherwise at wa.me in the
  browser; it answers `{ opened: "app" | "web" | null, error }`. The user reads the text and presses
  Send. A screen draws `WhatsAppDialog` with its ready texts. A local build started with
  `--handijit-app-data` opens nothing: it keeps the link, which a test reads with
  `await programOpenedLinks(app)`.
- Program hooks under `ProgramFrame`: `useLoad`,
  `useSeen` (what the user closed, kept by main), `useProgramClient`; the client's `run` throws
  `ProgramRefusalError` (`code`, `fields`, `details`) and `fieldError(error, field)` reads a field's sentence.
- A scale on a serial port: `startProgram({ serialPort: true })` gives the extension `context.serialPort`
  (electron's `SerialPortAccess`: `ask`, `choose`, `chosen`, `forget`), the one port its user chose; no
  other device. Off by default, and then it is null.
- An engine's own main-side channels (outputs, attachments, file dialogs): `startProgram({ extension:
{ contract, handlers: ({ data, window, dialog, folders, guard }) => handlers } })` and
  `exposeProgramBridge({ invoke: { "outputs:print": true } })`; a writing channel is named in
  `writeChannels` and its handler answers `guard.check(channel)`'s refusal.
- Another window of the program (8.14), a kitchen's screen on a second monitor: a handler of the
  extension calls `context.openWindow({ id: "kitchen", path: "/mutfak", title: "Mutfak ekranı" })`, and
  the page's `ProgramFrame` names the path's screen: `windows={{ "/mutfak": { view: "kitchen" } }}`. The
  window draws that screen without the menu and the top bar, with the same preload, URL rules, theme,
  license (read-only with it) and records. One window per id: a second call brings it forward. Its place
  is kept (`windows.json` in the program's data folder) and it opens on the main display when its monitor is
  gone. The first start, the tours, the recovery code and the updater belong to the program's own window:
  `openWindow` answers null while the records are not open or the license is asked for. It closes with
  the program's own window, so it holds neither the backup at close nor an update; unsaved work in it is
  asked about. A write of one window (a channel of `writeChannels`, a restore) makes the others read
  again: every `useLoad` and every record list, nothing that is being typed. Once its screen has gone on to
  another (a record's page) the window has its own Back.
- Error and loading states in a test (2.2): a local build started with `--handijit-app-data` has a
  fault board in front of its data channels. The e2e sets one with `await setProgramTestFault(app,
"order:list", "fail")` (the screen's error state) or `"hang"` (its loading state), photographs
  it, then clears it with `null`. A production build never creates the board.

### Backups, a restore and data that does not open (7.6)

Every program has them from `startProgram` and `ProgramFrame`; there is nothing to wire.

- **Restore.** `BackupSettings` restores a listed backup or a file the user picks. A refusal changes
  nothing and answers its reason (`refusal`); the current data is backed up first.
- **A damaged data file.** `ProgramFrame` draws the sound backups (`client.backups.sound()`), a restore from
  a file, another try, and `client.backups.startOver()` behind a warning. The damaged file stays in the
  company's folder under another name. Any other reason (a newer version's file, a folder that may not be
  written) is said with a way to try again.
- **Files.** A backup packs what the data host names (an engine-kit module's `files`, the host's
  `attachments`) from the company's attachments folder. A file it could not take is in `missing`, and
  Yedekleme names it.
- **Words.** `<ProgramFrame backupTexts={{ startOver: "…" }} />` over `BACKUP_TEXTS`.
- `setup` runs again after a restore, so it keeps its own mark.

### A program whose data is encrypted (7.5)

For a program that keeps health records. The engine's data host is `encrypted: true` (engine-kit 2.4),
main and the page each say it once, and `@handijitcom/electron` is 2.2 or later:

```ts
// main
startProgram({
  ...options,
  encryption: { databaseFile: "practice.db" }, // the data host's file name
  extension: {
    contract,
    handlers: ({ folders, dataKey }) => attachmentHandlers({ folders, dataKey }),
    atQuit: () => clearOpenCopies(),
  },
});

// page
<ProgramFrame encryption={{ texts: { opening: "Dosyalarınız açılıyor…" } }} {...frame} />;
```

- **Order.** The window, the license, the key, then the data: `setup` and the jobs run once the user is
  past the recovery code. `dataKey()` waits until then.
- **The code** is shown and printed at the first start; its last two groups are typed from the paper with
  the code off the screen. It is never in a log, an error, a title or the clipboard. If it is lost and
  the computer's key too, nothing opens the data: there is no way round it.
- **Another computer** (a moved folder, a restored backup): the code of the computer it came from. After
  a restore the data is under this computer's key and code.
- **Renewal** (Ayarlar > Yedekleme): the old code counts until the new one is typed back, and keeps
  opening the backups taken before.
- **Restore** answers `areDisposalsUnknown` when the replaced file could not say who was destroyed after
  the backup; the screen tells the user.
- **Tests.** `--use-mock-keychain` (Playwright's launcher adds it itself) keeps the key in memory only:
  every start on the same folder then asks for the code. Start Electron yourself to try the real one.

### An engine's screens and start (7.2)

The parts every engine needs once, over engine-kit 2.1's operation channels (`SETTINGS_CHANNELS`,
`COMPANY_CHANNELS`, `SEARCH_CHANNELS`, `SAMPLE_CHANNELS`…). An engine gives its profile, words and
records; a channel or a sentence of its own goes in `channels` and `texts`.

```tsx
// page
<ProgramFrame<Route>
  {...frame}
  search={
    <ProgramSearch<Route>
      routeOf={routeOfHit}
      kindLabels={{ vehicle: "Araç" }}
    />
  }
  helpScreenOf={createHelpScreenOf(menu)}
  firstRun={(done) => (
    <FirstStart
      name={name}
      glyph={glyph}
      objects="müşteriler ve işler"
      done={done}
      setup={kind}
    />
  )}
>
  {(route) => (
    <EngineProvider profile={profile} terms={terms} records={RECORDS}>
      {screenOf(route)}
    </EngineProvider>
  )}
</ProgramFrame>;

// Ayarlar
const company = useCompanySettings();
const texts = useMessageTextSettings({ texts: MESSAGE_TEXTS });
<SettingsPage
  sections={[
    { id: "company", ...company },
    { id: "documents", ...useDocumentChoiceSettings() },
    { id: "messages", ...texts },
    { id: "sample", content: <SampleSettings /> },
  ]}
  current={current}
  onSelect={select}
/>;
```

```ts
// main
startProgram({
  ...base,
  license: programLicense(target, { product, version }),
  ...engineProgramOptions({
    channels,
    jobs: JOBS,
    modules,
  }),
  outputs: () => ({ titleOf: (output) => OUTPUT_NAMES[output] }),
});
```

- Outputs: main renders an engine's document, writes its tables to Excel and saves the file an
  operation makes; the page only asks (`usePrintouts()`). A file name is made safe, a cancelled
  dialog is no error, a write that failed is said.
- `ExportSettings` (7.3): "Excel'e aktar", every record in one Excel file, a sheet each; `kinds`
  narrows it. Put it beside `ImportSettings` in one section ("İçe ve dışa aktarma"). It stays open
  while the program is read-only.
- A settings section saves only what changed, over the version it read; a value written elsewhere
  is refused, the typed one stays and the next Kaydet goes over the new version.
- `FirstStart` does not repeat what an earlier try finished and marks the first start only when
  everything was written. A `setup` without `initial` cannot be skipped.

### A plan of resources over days (`CalendarBoard layout="timeline"`, 7.2)

A row per resource (a vehicle, a room), a column per day, over two weeks or a month. The default
`layout="time"` is the calendar of hours. Load `@handijitcom/ui/calendar.css` with either.

```tsx
<CalendarBoard
  layout="timeline"
  label="Kiralama takvimi"
  view={view} // "twoWeeks" | "month"
  onViewChange={setView}
  date={date}
  onDateChange={setDate}
  today={today}
  resources={vehicles} // `group` puts them under a heading
  events={rentals} // `isBackground`: a service or a closed season, never a clash
  onEventChange={move} // `fromResourceId`: which of the event's rows moved
  onSlotSelect={startRental}
  newAction={{ label: "Yeni kiralama", onSelect: startEmptyRental }}
/>
```

An empty day is chosen with the pointer only; the keyboard's way to a new event is `newAction`,
so give both.

A plan of hours that has no use for a view leaves it out (8.1): `views={["week"]}` draws no picker
and binds no key of the others; list its keys with `calendarKeys(["week"])`.

A month whose days open something of the program's own takes `onDayOpen` (8.10): a day pressed goes
there, `onDateChange` is only the month turned, and today is the one day marked.

### A screen that keeps a draft (8.4)

`<LeaveQuestion isDirty={isDirty} />` anywhere in the screen asks before the menu, Back, a shortcut, the
palette, the window's close or a change of `RecordPage`'s tab drops what was typed. `useUnsavedWork(isDirty)` alone asks only at the
window's close. `RecordForm`, `RulesPanel`, `SettingsPage` and `Wizard` ask by themselves. After a save
that also leaves the screen, clear the draft first: a dirty screen asks.

With the screen's own save, `<LeaveQuestion isDirty={isDirty} save={save} />`, the question's main button is
"Kaydet ve çık". `save` does what the screen's "Kaydet" does and answers `true` once it is written, `false`
when it was refused, having said why and focused the field: the screen then stays. A `navigate` or `back`
the save ends with is not in the way: the saved record takes the form's place and the way the person asked
for comes after it. Without `save` on every changed part of the screen the main button is "Ekranda kal";
"Sil ve çık" never is. `RecordForm`, `SettingsPage`, `RulesPanel` and a `Wizard` on its last step give theirs.

### Unsaved work at the close (8.1)

`ProgramFrame` tells main whether a screen holds unsaved changes (`useLeaveGuard`, `RecordForm`,
`SettingsPage`, `RulesPanel` report theirs) and `startProgram` asks before the window's close or the
quit drops them. The question comes before the backup at close and the data process's stop: a user
who stays has the whole program. A local build does not ask, so no test waits for a dialog of the
operating system; `answerUnsavedWork(app, "stay")` tries the question's answers.

### The shell of an engine

engine-kit composes the sidebar (`composeSector`: the engine's groups and the sector's group);
the shell draws it, numbers the first nine sections and keeps the program's keys:

```tsx
const program = composeSector({ engine, sector });

<AppShell<Route>
  brand={{
    name: "Han Dijit Oto Servis",
    logo: <ProgramLogo glyph="car" size={22} />,
  }}
  groups={program.groups}
  search={<GlobalSearch search={find} onOpen={openHit} isScan={looksScanned} />}
  onOpenCommands={palette.open}
  banner={<LicenseBanner />} // @handijitcom/license/react's strip
  shortcuts={[{ key: "F2", run: () => navigate({ view: "intake" }) }]}
  isSidebarCollapsed={settings.sidebarCollapsed}
  onSidebarCollapsedChange={(value) => saveSetting("sidebarCollapsed", value)}
>
  <Screen />
</AppShell>;
```

`brand.logo` (the program's logo, `@handijitcom/program-identity/react`'s `ProgramLogo` at 22 px)
is drawn as it is; without one, `brand.mark` (e.g. letters) sits on the primary tile.

**A window without a system title bar** is the program's choice (`titleBarStyle: "hidden"` with
`titleBarOverlay` in main). Then the program sets `<html data-platform="mac">` on a Mac so the
brand row leaves room for the traffic lights; the brand row and the title drag the window, the
actions keep clear of Windows' controls (`env(titlebar-area-*)`). With a native frame nothing is
needed.

Section links are `<a href="#<id>">` whose click (and middle click) is kept in the window: the
move goes through the program's stack. The program's `UiProvider` needs no `linkComponent` for
them.

### Wiring the data hooks to main

```ts
export const engine = createDataHooks<Channels>({
  invoke: (channel, input) => desktop.invoke(channel as never, input as never),
  bus: { depends: { stock: ["products", "documents"] } },
  connect: (bus) => {
    desktop.on("data:changed", () => bus.reloadAll());
  },
  messageOf: (error) => messageOf(error),
});
```

A write names the areas it touched: `useAction("products:save")` touches `products`;
`useAction("documents:approve", ["documents", "stock"])` touches both. Every query whose area —
or an area in its `depends` list — matches reads again. Paging: `offsetPaging(200)` as a module
constant, or a `Paging` of your own for keyset pages.

### Failures in Turkish, unsaved work and the quit

```ts
// main
const handlers = withUserErrors(
  {
    "products:save": (input) => {
      if (!canWrite())
        throw new UserError("Bu işlem için yetkiniz yok.", "FORBIDDEN");
      return products.save(input);
    },
  },
  {
    isIpcError: (cause) => cause instanceof IpcError,
    toIpcError: (channel, message) =>
      new IpcError("HANDLER_FAILED", channel, message),
    onUnexpected: (channel, cause) => log.error(channel, cause),
  }
);
const quit = createQuitSequence({
  windows: () => BrowserWindow.getAllWindows(),
  stop: () => Promise.all([scheduler.stop(), dataProcess.close()]),
  quit: () => app.quit(),
});
app.on("before-quit", quit.onBeforeQuit);

// renderer
toast.error(failureText("Ürün kaydedilemedi", error));
```

### The record screen

```tsx
import { RecordScreen } from "@handijitcom/app-kit/records";

<RecordScreen
  definition={PRODUCT} // engine-kit's defineRecord
  invoke={desktop.invoke} // the screen calls PRODUCT's channels through it
  files={{
    pickImport: () => desktop.invoke("files:read-sheet"),
    saveExport: (table, format) =>
      desktop.invoke("files:save-export", { table, format }),
    print: (model) => desktop.invoke("print:record", model),
  }}
  options={(record, search) => desktop.invoke(`${record}:options`, { search })}
  refLabels={refLabels}
  term={term} // "product" → "Lastik" in a tyre program
/>;
```

The screen draws every field kind of engine-kit 1.7, the peer range stays `^1.0.0`: a definition
with a `ref-list` (engine-kit 1.4) or a `rows` field (1.7) needs that engine-kit anyway. A
`wall-time` is a date and time input kept as the company's clock (`13.12.2026 09:30` in the
list, never UTC); a `ref-list` is a set of chips with main's search (its filter takes any of several records); a
`rows` field is a small table whose list column reads `Kabul | 20; Onarım | 80`, engine-kit's
export text form.

The screen follows the definition: it sorts only by sortable non-reference columns, offers the
list print only for `print.list: true`, and deletes several rows through `bulk-remove` only when
`bulk.remove: true` (one by one otherwise), as engine-kit declares its channels. It also covers
the rest of engine-kit 1.0's definition:

```tsx
<RecordScreen
  definition={WORK_ORDER} // class "document", final "closed_at", children, permissions
  client={workOrders}
  can={(key) => session.can(key)} // @handijitcom/access
  childRecords={{ "workorder.line": { definition: LINE, client: lines } }}
  onOpenChild={(record, row) => navigate({ view: record, id: row.id })}
  onCreateChild={(record, parent) =>
    navigate({ view: record, id: null, parent: parent.id })
  }
/>
```

- **Final documents**: once the `final` field has a value the form is read-only with why, and a
  delete leaves the document where it is (data refuses every change of it). engine-kit 1.0 has
  no field that a final document may still take, so none stays editable.
- **Child records**: a tab per entry of `children` the program gives a client for (and the user
  may read), listing the rows whose `via` field is the open record through the child's `ref`
  filter on `via` — a child without one says so in its tab instead of listing.
- **Permissions**: `read`, `write` and `remove` (default `write`) as engine-kit's
  `recordChannelRules` asks main to check them; what the user may not do is not offered.

### The scheduler and the tray

```ts
const scheduler = createScheduler({
  store: {
    load: () => settings.get("jobs") ?? {},
    save: (jobs) => settings.set("jobs", jobs),
  },
  timeZone: company.timeZone,
  onError: (job, cause) => log.warn(job.id, cause),
});
scheduler.register({
  id: "recall.scan",
  label: "Hatırlatma taraması",
  schedule: { kind: "daily", at: "02:00" },
  runAtStart: true,
  run: ({ since, signal }) => recall.scan({ since, signal }),
});
bindSchedulerTray({
  scheduler,
  tray: createTray({ icon, onOpen: showWindow }),
  programName,
});
await scheduler.start();
```

### A package's texts

```ts
export const TREASURY_TEXTS = {
  title: "Kasa",
  receipt: { number: "Makbuz no {number}" },
};
export const {
  TextsProvider: TreasuryTextsProvider,
  useTexts: useTreasuryTexts,
} = createTextsContext(TREASURY_TEXTS, { name: "TreasuryTexts" });

fillText(useTreasuryTexts().receipt.number, { number: "K-000123" }); // "Makbuz no K-000123"
```

### A keyboard map without conflicts

```ts
const MAP = [...PROGRAM_KEYS, ...WIZARD_KEYS, ...RECORD_KEYS];
expect(findShortcutConflicts(MAP, "windows")).toEqual([]);
expect(findShortcutConflicts(MAP, "mac")).toEqual([]);
```

## Semantics

- **Patterns**: a failure wins over loading; an empty pattern shows its empty state with the way
  on; each pattern's keys work while the focus is inside it, a plain key never while a text field
  has the focus, none while a dialog is open.
- **Shortcuts yield**: ⌘1–9, Alt+←, ⌘[, the program's `shortcuts` and the search box's ⌘K and `/`
  do nothing while `hasOpenDialog()` is true or another listener already took the key. A letter's
  Shift is part of the shortcut (⌘⇧Z is not ⌘Z); a symbol's is not.
- **⌘1–9 number the visible sections**; a hidden section takes no number.
- **Navigation**: navigating to the route on top changes nothing; Back on the first route stays;
  the stack keeps 50 routes; routes compare by value.
- **Queries** keep the previous answer while the next loads; answers for an input or a screen
  that is gone are dropped.
- **Notices and action bars**: the stack stands in the bottom corner at the end, above the highest marked
  bar, and is inset by ui's `--app-sidebar-width`.
- **Formatting**: halves round away from zero, once, in the text; parsing reads the digits, never
  a float; "12.34,5" and "0.250,00" are not numbers; `null` shows the empty mark, never "0".
- **Days and times**: a calendar day is shown as it stands; an instant in the company's time zone
  (`@handijitcom/date`). `todayIso` takes only an instant.
- **The scheduler**: a job never runs twice at once; a failed run is retried after `retryMs`; the
  times a closed program missed are made up once with `missed` and `since`; a job with
  `catchUp: false` counts only the times since the start.

## Bundle size

Measured by `npm run size` on the unminified ESM build (the program's bundler minifies and leaves
out what a program does not draw):

| File                      | Gzip      | Budget   |
| ------------------------- | --------- | -------- |
| `build/index.mjs`         | 31.80 kB  | 32.1 kB  |
| `build/main.mjs`          | 4.49 kB   | 5.0 kB   |
| `build/react.mjs`         | 109.85 kB | 111.6 kB |
| `build/records.mjs`       | 44.50 kB  | 45.0 kB  |
| `build/program-react.mjs` | 50.47 kB  | 51.0 kB  |
| `build/styles.css`        | 16.59 kB  | 16.7 kB  |
| `build/records.css`       | 1.52 kB   | 1.8 kB   |

| Entry      | ESM                 | CommonJS            | Types                                        |
| ---------- | ------------------- | ------------------- | -------------------------------------------- |
| `.`        | `build/index.mjs`   | `build/index.cjs`   | `build/index.d.mts` / `build/index.d.ts`     |
| `/main`    | `build/main.mjs`    | `build/main.cjs`    | `build/main.d.mts` / `build/main.d.ts`       |
| `/react`   | `build/react.mjs`   | `build/react.cjs`   | `build/react.d.mts` / `build/react.d.ts`     |
| `/records` | `build/records.mjs` | `build/records.cjs` | `build/records.d.mts` / `build/records.d.ts` |

## TypeScript

Types ship for ESM (`.d.mts`) and CommonJS (`.d.ts`), checked by `attw`. `createNavigation<Route>`
and `createDataHooks<Channels>` carry the program's own route union and channel map through every
hook. The record screen takes engine-kit 1.0's `RecordDefinition` of any fields
(`AnyRecordDefinition`).

## FAQ and troubleshooting

- **A ui control has no name.** ui reads its words from `UiProvider` (`labels`); the shell's own
  are this package's (`DEFAULT_LABELS.shell`).
- **A list never loads its second page.** Pass `hasMore` and `onEndReached` (or `total`); make a
  `Paging` object a module constant.
- **⌘2 does nothing.** A dialog, a drawer, the command palette or a tour is open, or a screen's
  own handler took the key.
- **The screen scrolls the whole window.** Put screens in `Page` (`layout="fill"` lets a table
  scroll inside); the shell's screen box is the window's height under ui's top bar.

## Migrating to 8.0

Ayarlar holds the program itself and nothing of the business (TASARIM §2 "Menü mü, Ayarlar mı").
`SettingsPage` accepts these sections only, and writes their names and order:

| id         | Name                                                    | Usual id before 8.0  |
| ---------- | ------------------------------------------------------- | -------------------- |
| `company`  | Firma (the one section with a `label`: "Kurum bilgisi") | `company`            |
| `messages` | Mesaj metinleri                                         | `messages`, `texts`  |
| `series`   | Belge serileri                                          | `documents`          |
| `devices`  | Cihazlar                                                | `devices`, `readers` |
| `transfer` | İçe ve dışa aktarma                                     | `import`             |
| `backup`   | Yedekleme                                               | `backup`             |
| `sample`   | Örnek veri                                              | `sample`             |
| `license`  | Lisans                                                  | `license`            |

1. Remove `label` from every section but `company`, the type argument of `SettingsPage<…>`, and use
   `SettingsSectionId` in the route.
2. Everything else leaves Ayarlar: a record (staff, services, rooms) becomes a menu item, a small
   list a tab of its page, a rule the "Kurallar" tab of the page it is about.

```tsx
<ListPage
  title="Personel"
  tabs={{ items, activeId: tab, onChange: setTab }}
  search={search}
  empty={empty}
  panel={
    tab === "departments" ? (
      <RecordListSettings record="staff.department" {...departments} />
    ) : tab === "rules" ? (
      <RulesPanel
        sections={[{ id: "commission", label: "Prim", ...commission }]}
      />
    ) : undefined
  }
>
  <DataTable {...table} />
</ListPage>
```

`panel` undefined shows the list. A tab without `count` draws no number. Pass `primaryAction` only
for a panel of your own: `RecordListSettings` puts its "Yeni …" where the page's primary stands (8.1);
while the panel draws several of them, each keeps its button at its own card's heading (8.23.2, `useListActionPlace`), and Ctrl+N
presses that of the card the focus is in, else the first. `SettingsLayout` is not exported.

## Migrating to 7.0

The license-key model (ORTAK §11): no trial, no subscription, no add-ons and no
browser sign-in in a program. Han Dijit installs the program and enters a license key once;
afterwards it works offline, and a license that is not in force leaves it read-only.

- **`startProgram` takes `license`** (`createLicense` of `@handijitcom/license/main` for the build
  target `handijit`, `createLocalLicense` for `test`) instead of `trial`, `auth` and
  `subscription`. A write channel (`writeChannels`) is refused with the license's `READ_ONLY`
  while `license.isWritable()` is false; the extension's `guard.check(channel)` answers
  synchronously. `Program` no longer carries `subscription` or `auth`.
- **The preload** exposes the license's channels (`withLicenseChannels`) instead of the
  session's and the subscription's.
- **`ProgramFrame`** draws `LicenseGate` (the activation screen) and `LicenseBanner`; its
  `subscribeRoute` and `addonKeys` are gone, and it adds no Eklentiler item.
- **Ayarlar > Lisans**: `{ id: LICENSE_SECTION, label: "Lisans", content: <LicenseSettingsSection /> }`
  replaces `SUBSCRIPTION_SECTION` / `SubscriptionSettings`.
- **Removed**: `TrialNotice`, `LimitNotice`, `AppShell`'s `onOpenAddons`, `ADDONS_VIEW`,
  `SettingsTargetProvider`, `useSettingsTarget`, `programSchemeOf`, `PROGRAM_LINK_EVENTS`,
  `TrialUsageLine`, `ProgramTrialLine`, `ProgramClient.trial` and `restart`, the channels
  `program:trial` and `program:restart`, `ProgramInfo.addons` and `canRememberSignIn`,
  `DEFAULT_LABELS.shell.addons`, `limits` and `templates.trial`, `UserErrorCode`'s
  `NOT_ENTITLED` and `LIMIT_REACHED`.
- **Peers**: `@handijitcom/license` ^1.0.0 replaces `@handijitcom/subscription`;
  `@handijitcom/engine-kit` ^2.0.0.

## Migrating to 6.0

- **Back on every screen (TASARIM §2).** `AppShell` draws Back at the top bar's start
  (`data-qa-back="history"`): the previous entry of the navigation history, disabled on its first
  screen. `Page`'s `hasBack` is gone: remove it (a page outside a shell draws Back itself). The
  record crumb (`RecordPage`'s `back`, `ShellBar`'s `crumb`) is a link to its list without an arrow.
- **Enter (TASARIM §5).** `Wizard`: Enter in a one-line field is İleri (on the last step the finish),
  ⌘↵ anywhere; a refused step focuses its first `aria-invalid` field. `SettingsPage`: Enter in a
  dirty section's one-line field is its Kaydet. `RecordForm` and ui's `FormDialog` already submit
  on Enter. A program's own form uses ui's `isMainActionKey` and `focusFirstInvalid`.
- **The way back from handijit.com.** `startProgram` registers `handijit-<slug>://`
  (`programSchemeOf`, electron's `programScheme`), brings the window to the front and refreshes the
  licence on `signed-in`, `subscribed`, `transfer`, `addon` or `open` (`PROGRAM_LINK_EVENTS`); the
  sign-in's done page returns there. The build registers the scheme (electron 1.12's
  `createBuilderConfig`): a program rebuilds with `@handijitcom/electron` ≥ 2.3.
- **"Abone ol" the whole trial.** `TrialNotice` keeps it while a purchase is awaited.
- **Photos.** `PhotoDropZone` (`photos`, `onChange`, `tags` = `PHOTO_TAGS`): one drop zone,
  several photos at once, thumbnails, an optional tag chip each (Ön, Arka, Sol, Sağ, İç, Hasar).
  `PhotoItem.dataUrl` is the picture to save.

## Migrating to 4.0

No feature switches (ORTAK §8): a program has a module or it does not. Its scope is
decided when it is built (the program profile: the items, routes, settings sections and channels
it passes), never by the user. Removed, with nothing in their place:

- `SettingsPage`'s `features` prop, its "Özellikler" card, `FEATURES_SECTION` and the type
  `FeatureToggle`; `current` and `onSelect` take only the program's section ids.
- `startProgram`'s `defaultFeatures`, main's `program:features` and `program:set-feature`
  channels, `ProgramClient.features`, `featuresSchema` (the company's `features.json` is no
  longer read).
- `useFeatures` (`/program-react`); `ProgramFrame`'s `defaultFeatures` and `enabledFeatures`.
- `AppShell`'s `enabledFeatures` and the items' `feature`. A module the program has is simply
  in `items`; one it does not have is left out.
- The menu limit: `ShellMenu` and `SHELL_MENU_LIMIT` are gone and `items` is a plain
  `readonly ShellNavItem[]`. Many items scroll inside the sidebar; Ayarlar, Yardım and the
  trial box stay pinned, and the window never scrolls.

## Migrating to 3.0

A program's React left `/react` for `/program-react`; nothing else changed. Replace the import
of `ProgramFrame`, `BackupSettings`, `useLoad`, `LOAD_FAILED`, `useSeen`,
`useProgramClient`, `useDocumentActions` (and the types `ProgramFrameProps`, `ProgramState`,
`Load`, `DocumentActions`):

```ts
import {
  BackupSettings,
  ProgramFrame,
  useLoad,
} from "@handijitcom/app-kit/program-react";
```

## Migrating from @handijit/app-kit 0.5

| 0.5 (`@handijit/app-kit`)                                                                                                                                            | 1.0 (`@handijitcom/app-kit`)                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| peers `@handijit/data` ^0.9, `decimal` ^0.1, `engine-kit` ^0.3, `tr` ^1.3, `tr-codes` ^0.4, `ui` ^2.5, `@handijit/design`                                            | `@handijitcom/data` ^2, `date` ^1, `decimal` ^1, `engine-kit` ^1, `tr` ^1.1, `tr-codes` ^1, `ui` ^3.20 (tokens from `@handijitcom/ui/design`)                                     |
| `AppShell` drew its own sidebar and title bar; `sidebarWidth`                                                                                                        | ui's `AppShell` underneath (collapsible sidebar, drawer, skip link); `sidebarWidth` removed; `isSidebarCollapsed`, `onSidebarCollapsedChange`, `onOpenAddons`, item `badge` added |
| `licenseFactsOf`, `readOnlyNotice`, `isWritable`, `isDeciding`, `LicenseFacts`, `LicenseStatus`, `SubscriptionStateLike`, `UnavailableReason`, `ReadOnlyAction`      | removed: the license decision is `@handijitcom/subscription`'s (D16)                                                                                                              |
| `ReadOnlyNotice` `{ message, action, offerSignIn, tooltip }`                                                                                                         | `{ message, tooltip }`                                                                                                                                                            |
| `ReadOnlyBanner` `isPurchasePending`, `onSubscribe`, `onSignIn`, `onReleaseDevice`, `onRetry`, `onReopenPurchase`, `onCancelPurchase`, `isSigningIn`, `isRefreshing` | `notice`, `actions` (the license package's buttons)                                                                                                                               |
| `DEFAULT_LABELS.readOnly` (every license sentence)                                                                                                                   | `{ label }`; `shell` gains `addons`, `skipToContent`, `openNavigation`, `collapse`, `expand`, `badge`                                                                             |
| `CallerCard`, `useCallerCard`, `callerNumberOf` and their types, `labels.caller`                                                                                     | removed: no caller-ID device in this version (engine doc Ek A)                                                                                                                    |
| `SyncScreen` and its types, `labels.sync`                                                                                                                            | removed: no local network or sync (D18)                                                                                                                                           |
| `KanbanBoard` `mode="tv"`, `updatedAt`, `labels.kanban.updatedAt`                                                                                                    | removed: the workshop board's TV mode (Ek A)                                                                                                                                      |
| `KanbanCard.tone` `info` · `success` · `warning` · `danger`                                                                                                          | `info` · `ink` · `danger` (ui 3)                                                                                                                                                  |
| `ReturnEntry` badges `success` / `warning`, the current company's badge `success`                                                                                    | `info` / `ink`, `info` (ui 3)                                                                                                                                                     |
| `PASSWORD_REQUIRED`, `WRONG_PASSWORD` as user-facing data codes                                                                                                      | gone with the backup password (D32)                                                                                                                                               |
| a phone shown "0 (532) 123 45 67"                                                                                                                                    | "0532 123 45 67" (`@handijitcom/tr`)                                                                                                                                              |
| `matchesShortcut` matched ⌘⇧Z to "Mod+Z"                                                                                                                             | a letter's Shift must match (see CHANGELOG, Fixed)                                                                                                                                |
| the record screen sorted by a `ref` column, printed the list without `print.list`, called `bulk-remove` without `bulk.remove`                                        | it follows engine-kit 1.0's channels                                                                                                                                              |
| the palette on ⌘K, the search box on ⌘F                                                                                                                              | the global search on Ctrl+K (⌘K) as the engines' shell asks, the palette on Ctrl+Shift+P (⇧⌘P); ⌘F is the screen's own                                                            |
| the record screen ignored `class: "document"` / `final`, `children`, `permissions`; its import fields were a copy                                                    | final documents locked, child tabs, `can`; engine-kit's `recordImportFields` (an import key is no longer required)                                                                |
| `e2e/` Playwright browser test, `program-tools` contract gate, `vendor/`                                                                                             | removed; the program's own tests take the browser checks                                                                                                                          |

## Contributing

```sh
npm install
npm run verify   # lint, architecture, typecheck, tests (100 % coverage), build, build checks, size, publint + attw, smoke test
```

`lib/index.ts` and `lib/shared/` are the pure entry, `lib/main.ts` and `lib/main/` main's,
`lib/react.ts` and `lib/react/` the React one (patterns in `lib/react/patterns/<pattern>/`),
`lib/records.ts` and `lib/records/` the record screen's. An entry reaches another only by the
package's published name (ESLint, dependency-cruiser and `scripts/verify-build.mjs` check it).
`verify-build` also fails on a `--hd-*` token ui's design does not have and on any colour of the
stylesheets' own. The library style is Prettier's library preset of `@handijitcom/config`.

## Releasing

1. The CHANGELOG has the release's section and `package.json` its version.
2. `npm run verify` and `CI=true npm run verify`, also in a Linux container.
3. Push to `master`: `.github/workflows/publish.yml` verifies, publishes with `--provenance` using
   the repository's `NPM_ACCESS_TOKEN` secret (token method; the maintainer account has no 2FA),
   tags `v<version>` and creates the GitHub Release from the CHANGELOG section. A version already
   on npm is skipped.

Its peers reach the registry first: `@handijitcom/date`, `decimal`, `tr`, `tr-codes`, `data`,
`engine-kit` and `ui` are all published.

## License

[MIT](./LICENSE)
