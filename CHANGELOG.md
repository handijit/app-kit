# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [8.40.1] - 2027-01-02

### Fixed

- `StatementTable`: a long name ("Kişi"), type or document kept to one line pushed the amounts out of sight; in a 1280 px
  window with names and 1.234.567,89 TL "Bakiye" stood 476 px outside. They take a second line now, as the description
  does; a code (a plate, a number, up to 16 characters or without a space) and an amount stay in one piece. From
  100.000,00 TL a balance may put "borçlu" under its amount. What still cannot fit (a 16-digit invoice number beside a
  name, a description and amounts of millions) scrolls sideways as before.
- `StatementTable` past 200 rows: every row is 76 px tall with three lines of text at most, the whole text in the cell's
  tip. Rows of several lines were taller than the table reckoned with, and its end could be drawn empty.
- `DebtorsTable`: a firm's long name wraps instead of pushing the debt and its days out of sight.
- `Wizard`, `NewRecordPage`: the edge shade of a table in the form was drawn over the bar at the foot. The form has layers
  of its own now, its foot over its tables; the shell's search list, menus and notices stay above both.

## [8.40.0] - 2027-01-02

### Added

- `useDayRange(range, onChange)`: the last day of a range goes with the first while that is typed. `setStart`, `setEnd` for
  two fields, `setRange` for ui's `DateRange`. What counts is the range the first day's field was entered with: of one day
  the last follows the first; of more days it is the first day only while that is past it, and comes back. With
  `{ keeps: "length" }` the range stays as long as it was (a stay's nights). An empty or
  half-typed first day leaves the last one as it was. "`if (to < next) setTo(next)`" in an `onChange` kept the farthest day
  passed on the way: 28.12.2026 typed over 02.01.2027 wrote a leave up to 28.12.2027. Typed in a `DateRange` it needs ui
  4.36.3, where a bound that moves takes no digit.

## [8.39.2] - 2026-12-31

### Fixed

- `RecordPage` (its title and a `meta` of text) and `Fact`: a line could end between an amount and its currency, "5.820,00"
  over "TL". They are drawn with a no-break space between them; `formatMoney` still answers a plain one, so exports,
  papers and searches are as they were. A test that reads the raw `textContent` of such a line sees U+00A0.

## [8.39.1] - 2026-12-31

### Fixed

- `ListPage`: beside many tabs the search went to a line of its own at 320 px, at the end of an empty row, though it may
  be 260. It narrows first; where even that has no room it fills the row under the tabs.
- `RecordPage`: the first card stands as far under the tabs as the cards stand from each other; it was more than twice that.
- `ReportsList`: the icon and the name stand at the top of their box, so the names of a row are on one line whatever the
  length of their sentences.
- `AppShell`: at the end of a table scrolled sideways a pixel of the hidden columns showed; the pane stood half a pixel
  off.

## [8.39.0] - 2026-12-31

### Changed

- The strip of open screens: every tab has its own edge (3:1 on the page, light and dark) and ground, another ground
  under the pointer; the one on view stands on the page's ground, open to it, under a line and in letters of the primary
  color. Where more tabs are hidden the strip fades out; a line stood there that read as a broken edge.
- `Wizard` and `NewRecordPage` have their name over their steps, where every page has its own, not in the top bar.
  "Vazgeç" stays at the bar's end. **Tests** that look for the name inside the bar look for it in the page.
- `Facts`: four beside each other at the most, in closer rows; a wide screen drew one line of six or seven.

### Fixed

- `Screen`'s head is as high as `ListPage`'s: a page that has both under one strip of tabs moved it 4 px (since 8.38.0).
- "Yazdıklarınız kaydedilmedi" keeps its words and buttons while it fades out: "Sil ve kapat" turned into "Sil ve çık".

### Added

- `Facts` `isOptional`: the whole group leaves out what is empty. A group with nothing in it takes no room.

## [8.38.0] - 2026-12-31

### Added

- `ReasonDialog` `isOptional`: an act that needs no reason (a cancellation, a payment taken back) is done without one;
  `onSubmit` gets "" and the field reads "Neden (isteğe bağlı)".
- `Facts` and `Fact` (`/react`): what a record says of itself, each name over its value, as many beside each other as fit.
  An empty value reads "–" or is left out (`isOptional`), `onOpen` makes it a link, `isWide` gives it a line of its own. A
  long e-mail address or IBAN breaks at its own marks, not in the middle of a word.

### Changed

- The peer `@handijitcom/ui` is 4.35.0.
- The notices stand in the bottom corner at the end, over the figures and a screen's action bar. `AppShell`'s
  `toasts.placement` is deprecated and ignored.
- A supplier's statement calls its running column "Bakiye", as a customer's does; it was "Kalan".
- The strip of figures is a named region. It was a `<footer>` inside `main`, which has no role, so its name was read by
  nobody. **Tests**: `getByRole("contentinfo", { name: "Durum çubuğu" })` becomes `getByRole("region", …)`.

### Fixed

- A guided tour opened a screen on the section the user had left it at: the step's target was not there and the step was
  passed over in silence. The screen is on the section the step's route names, else on its first. A screen with
  something half written in it is left as it is.
- `NavigationProvider`: the rules of the tabs (`identity`, `isForm`, `limit`) were the ones of the first drawing; one a
  program gave later was ignored in silence. The last ones hold.
- A page's head is as high without a button as with the primary one: a tab that brings one moved the strip of tabs 4 px.
- `FirstStart`: the field called "Kurum adı" asked for "Firmanızın adını"; what is missing is said by the field's own
  name. The cards of a choice are of one height, whatever their sentences.
- A required choice in the payment dialog is marked required for a screen reader.
- `ReportsList` and `SettingsPage` have their name over their cards, where Bugün and the lists have theirs, not in the top
  bar. A wizard, one job and no page of the menu, keeps its name there.
- `RecordFormDialog` took a starting value (`initial`) that came after it opened for a change of the user's: the field
  stayed empty and "Vazgeç" of an untouched form asked. It fills a field nobody has touched, never one that was typed in or
  emptied, and only what the user changed makes the form ask. Another record, or the dialog closed by its screen and opened
  again, starts without what was typed before. An engine need not hold the dialog back until its values are read.
- A bar of figures without an amount, which has no "Gizle", ended in a line and an empty cell. Its last figure goes on to
  the window's edge.

## [8.37.1] - 2026-12-31

### Fixed

- `RecordPage`: pressing the tab already on view asked about what was half written there ("Yazdıklarınız kaydedilmedi"),
  though nobody was leaving. It does nothing now, as on `ListPage`.

## [8.37.0] - 2026-12-31

### Added

- `standsAt(route, asked)`: whether a screen already stands where a route asks.

### Fixed

- The bar of figures: a figure whose list is on view did nothing when pressed and did not say why. It is marked now
  (`aria-current="page"`, the look of a selected item).

## [8.36.6] - 2026-12-30

### Fixed

- `useOpeningHours`: a day closed by mistake and opened again took the usual hours (09:00 to 18:00) instead of its own, and
  the week was asked about as unsaved although nothing had changed.
- `ListPage`: a list narrowed by its filter, or opened narrowed from a figure of the bar, did not say so and records
  seemed to be missing. "Süzgeci temizle" now stands before the search box while `isFiltered` is set and nothing is typed.
  The styles grew by this one rule to 16.61 kB gzip; the budget is 16.78 kB.

## [8.36.5] - 2026-12-30

### Fixed

- `StatementTable` on a 1280 screen cut its "Bakiye" at the edge when its rows name a record and say what they were for:
  the description kept 15rem for itself. It keeps 9rem and takes a second line; the balance stays in sight.

## [8.36.4] - 2026-12-30

### Fixed

- `EditableGrid` in a program that is only read wrote its line ("Program şu an yalnız okunur…") under its frame, on the
  page's ground or on its card's edge. It is the frame's last line.

## [8.36.3] - 2026-12-29

### Fixed

- In a window lower than 800 px a page (`.hd-page`) kept the wide gap between its blocks while a list page narrowed it, so
  the tabs moved a few pixels between the two. Both keep the page's rhythm (`--app-rhythm`).
- `StartChecklist` in a side column squeezed its heading to one word a line beside the progress bar. In a card narrower
  than 480 px the bar goes under the heading.

## [8.36.2] - 2026-12-29

### Fixed

- A refusal the data process threw lost its `details` on the way to the page, so a question (`details.accept`, "zaten
  kayıtlı. Yine de ikinci bir kart açılsın mı?") was written as a plain error without "Evet, yine de" and the user could
  not go on. An answered refusal (`{ ok: false }`) always kept them.

## [8.36.1] - 2026-12-29

### Fixed

- A guided tour's selector (`target`, `open`, `tourTargets.recordHeader`) found the first element of the page, also one in
  a tab left open behind the one on view: the step was skipped and the tour lost it from its count. It finds what is seen.

## [8.36.0] - 2026-12-29

### Added

- `EditableGrid` is only read while the program is read-only (`ReadOnlyProvider`), and says why under it. `isWrite={false}`
  leaves a grid that writes nothing (what to print, how many labels) open. A wrapper that passed `isReadOnly` for the
  license goes.

- `ReadOnlyProvider` closes the editable cells of every table below it, with the notice's sentence on them (ui 4.33
  `readOnlyReason`): `textCell`, `moneyCell`, `discountCell` and the rest, and no new row opens. A table that writes
  nothing says `isAlwaysEditable`.

### Changed

- The peer `@handijitcom/ui` is 4.33.1.
- A customer or a supplier who owes nothing reads "Borç yok" (`templates.account.closed`). "Hesabı kapalı" was read as an
  account that had been closed.
- `SuggestField` is ui's `Combobox` with a free text: the list, its keys, its marks and its place are the ones of every
  other list. Its props are the same; `label` names the box as well as its list, so it is the label of the field around
  it. The clear button is there while the box holds a text.
- In a window lower than 800 px the room between things narrows: under the top bar, in the cards, between them, in a
  record's head and under its tabs. A record's content starts 60 px higher at 1280×720. Letters, buttons and rows keep
  their size, and from 800 px up nothing changes.

### Fixed

- An empty `StatementTable` draws the headings of a full one ("Tür, No, Tutar, Ödenen, Bakiye"), not those of rows
  without a type.

## [8.35.0] - 2026-12-29

### Added

- `useShellNavigate` (`/react`): opens a screen as the menu does, for a button the user presses outside the screen
  ("Kaydı aç", "Geri al" in a notice). With `useNavigation` it did nothing once the screen's tab was closed, and changed
  a tab nobody looked at while it was behind another.

### Fixed

- "Yazdır" of a notice did nothing once the tab it came from was closed, and opened the paper in a tab nobody looked at
  while it was behind another: `ProgramFrame` holds the printouts over the tabs, and `EngineProvider` uses those. An
  engine changes nothing.
- `DayStart` prepared the day again, behind "Gün hazırlanıyor…", in every tab that opened. It is prepared once for the
  program, and again after a restore.
- `StatementTable`: a long Açıklama takes a second line. On one line it pushed the amounts out of a 1280 px window.

## [8.34.0] - 2026-12-29

### Added

- `ProgramFrame` `tabs`: every screen opens in a tab of its own over the page and stays as it was left (what is typed,
  the scroll, the search). The same record is one tab, Back returns to the tab looked at before, and closing a tab or the
  window asks about what is typed in it. Twenty screens are kept; beyond that the clean one looked at longest ago is drawn
  anew when it is shown. The program starts with its first screen alone. `NavigationProvider` takes the same `tabs`.
- `ProgramFrame` `bar` (`ProgramBar`, `BarItem`): figures under every screen, each opening the list it is the count or the
  sum of. Read again after every write and when the day turns; "—" until a figure is known. "Gizle" covers the amounts, for
  a screen reader too, and is remembered.
- `useSection` (a screen's section in its route), `useTabState` (a list's search and filter, kept for the tab),
  `useTabTitle`, `useOpenTabs`, `useHasUnsavedWorkHere` (`/react`); `useRecordList` `keepAs`; the event `program:wrote`.
- `HomeListItem.amount`: what a waiting row is about in money, at its end.
- `useLanding`: `land(route, "replace")` puts a saved record in the place of its form.

### Changed

- The peers `react` and `react-dom` 19.2 (a tab behind another is an `Activity`) and `@handijitcom/ui` 4.32.
- The top bar's search stands right after Back at one place and one width on every page; a page's title or crumb comes
  after it and is cut when it is long. Ayarlar, Raporlar and a wizard keep the search too.
- `useLoad`: a read again that fails while something is typed on the screen is said in a notice, and the screen stays; a
  record that is no longer there reads "Bu kayıt silinmiş."
- A record list read again is as long as it was.
- `StatementTable` shows the newest movement first, each with what was owed after it; `opening` is the last row. The rows
  are given oldest first, as before, and the paper and the Excel file keep that order.
- `HomePage`: at most four tiles stand side by side, each label on one line, every figure in one size. A document's number
  and a plate in `StatementTable` are never broken in two.
- `PeriodPicker` stands on one line: the two boxes open with "Tarih seç", which is always offered.
- A move that would drop unsaved work waits for a save under way (two seconds at most) and asks only about what is unsaved
  after it: the menu, Back, a tab, closing the window, installing an update. `pageRequests` counts what the page asks of
  the data process (`createInFlight`).

### Fixed

- What was half written in Ayarlar was gone, unasked, when its tab came back on view: a read that brings the same keeps
  `useLoad`'s `data` the same object, and `useSettingsForm`, `useCompanySettings` and `useDocumentChoiceSettings` keep what
  is typed over a newer answer (a value written elsewhere is a version conflict on "Kaydet"; a restored file drops it).
- A page had a second scrollbar and an empty band under it: every box of the kit that scrolls is the containing block of
  the hidden labels in it.

## [8.33.0] - 2026-12-28

### Added

- An import asks what a save asks (engine-kit 2.33 `report.asks`): the preview says apart from the wrong rows how many rows
  wait for a yes and why, and "İçe aktar" asks it in one window, a line for each reason. "Düzelt" goes back to the preview
  with nothing written; "Evet, yine de" writes the file with `accept`. What came up since the preview is asked too.
- `Column.isMoney`.

### Changed

- `VirtualTable` draws every column: a table wider than its box scrolls sideways, its first column (with the checkbox
  before it) stays in place and an arrow on the header leads to the rest. `Column.drop`, `fitColumns` and a list column's
  `priority` have no effect.
- The cells of every ui `DataTable` keep to one line (`isWrapped` for a long note).
- The peers `@handijitcom/engine-kit` 2.33 and `@handijitcom/ui` 4.31.

## [8.32.0] - 2026-12-28

### Added

- `outputFileName({ of?, document, detail? }, extension?)`: one name for every file a program gives,
  `34-abc-123-is-emri-ie000038.pdf`. `outputs.render`, `outputs.merge` and `outputs.excel` may answer `fileName` as these
  parts (`OutputName`); the PDF of a preview is offered with it. A text is taken as before.
- The period of a list, a report and a statement: `PeriodPicker` (`/react`: Bugün, Bu ay, Geçen ay, Bu yıl, Geçen yıl,
  Tümü and two days), `periodOf`, `periodChoiceOf`, `periodText`, `periodFileDetail`, `EVERY_DAY`, `PERIOD_CHOICES`.
- Ayarlar › Görünüm › "Tema" (`ThemeSettings`): Açık, Koyu or Sistem (the computer's own), in every program; it needs
  `@handijitcom/electron` 2.9. The help has an article on it, found by "tema", "koyu" and "karanlık".
- Ayarlar › Firma › "Banka hesapları", for engine-kit 2.30's `BANK_ACCOUNTS_SETTING`: bank, IBAN, holder and "Belgelerde
  göster", in the order they are printed. A pasted IBAN is written in fours, a wrong or repeated one is said before
  anything is saved, and an account the till already has is offered with "Ekle". Not there in an engine that gives the
  setting no default.
- `CollectDialog` `note`: what the debt is for, over the amount.
- `SuggestField` (`/react`): one field both typed in and picked from. The registered records open under it as it is typed,
  the latest ones when it is pressed empty; one picked goes to the form, none picked leaves the text as a new record's.
  Pressed with a text, it selects it and lists what it finds; Escape gives back the text from before the typing; what was
  typed is marked in the rows.
  `fillFields` and `clearFields` write a pick into a form and take it back, never over what the user typed.
- A discount on the whole of a job or a document: `parseDiscount` reads "250" and "%10" apart (`Discount`, the shape of
  domain-commercial-document's `documentDiscount`), `discountText`, `discountName` ("İskonto (%10)"), and on the screen
  `DiscountField` and `discountCell`, the `edit` of a `DataTable` column.
- `ChargeDialog`: "Borç yaz", a customer's debt written by hand, and "Borcu düzelt".
- `StatementTable` rows may say their `type`, the record they are `about` and a `description`: the table then reads Tarih,
  Tür, No, the record (`aboutLabel`), Açıklama, Tutar, Ödenen, Bakiye. A column no row fills is not drawn.

### Changed

- `StatementTable` writes what was paid below zero ("-1.000,00 TL"); on a supplier's account that is "Ödenen".
- `StatementTable` opens with every movement when it is given no `range`, and changes it by `PeriodPicker`. One that
  opens with two days keeps two days. Without a movement it says "Henüz hareket yok."
- `CollectDialog` asks before it takes more than the amount offered; the yes goes with the input as
  `accept: ["over_debt"]`, to be handed to the operation that writes it.
- The question a dirty form dialog asks on close saves by its main button, "Kaydet ve kapat" (ui 4.30). A check that
  answered it by its main button now saves: `FORM_DISCARD_CONFIRM_TEST_ID` of ui is the one that throws away.
- `FirstStart` wants the company's name ("Firmanızın adını yazın.") and shows no example as if it were filled in.
- `titleOf` takes the names of references as a third argument.
- The peers `@handijitcom/electron` 2.9, `@handijitcom/engine-kit` 2.30 and `@handijitcom/ui` 4.30.

### Fixed

- `EditableGrid` says a cell's problem under its row, at the table's full width, instead of in the cell, where a narrow
  column broke it into many lines and pushed the rows down. The focus stays in the cell with the refused text selected:
  what is typed next replaces it.
- A notice no longer names a record by its id ("Eklendi: 01a2bd49-…"): a record named by a reference is said by that
  reference's name, one without a name by "Eklendi." alone.
- A file named like a Windows device ("con", "lpt1") gets "-belge" after it, as Windows cannot write it.

## [8.31.1] - 2026-12-28

### Fixed

- `Wizard`, the leave guards and `UnsavedWorkGuard` are drawn on the server again (`Missing getServerSnapshot`). Nothing changes
  in a program's window; a package that draws its screens with `react-dom/server` could not be published with 8.31.0.

## [8.31.0] - 2026-12-28

### Added

- A record's form and its dialog (`RecordForm`, `RecordFormDialog`, `ProgramRecordDialog`) ask main's question: a save
  refused with `details.accept` opens "Kaydetmeden önce" with the refusal's sentence. The main button is "Düzelt", which Enter
  presses: nothing is written and the focus is in the box the question names (`details.field`), else the last one typed
  in, its text selected. "Evet, yine de" sends the same record again with `accept: [word]` beside its fields. The record's
  save channel has to take `accept` (engine-kit 2.29.0); with an older one the yes is refused with a sentence.
- `NewRecordPage` and `Wizard` `hasQuestions`: the same for their own save, `onSave(yes)` / `onFinish(yes)` spreading
  `yes` over what it sends. Off by default.
- `useAcceptQuestion()`: the same for a program's own form: `await write((yes) => call(channel, { ...input, ...yes }))`,
  null when the person went back to correct it. `AppKitProvider` draws the question; a form draws nothing itself.
  `isBeingCorrected(error)` tells a refusal that was answered with "Düzelt", about which `CollectDialog` says no more.
- `RecordRefusal.details`.
- "Kaydet ve çık" in "Yazdıklarınız kaydedilmedi": it saves by the screen's own way and then goes where the person was
  going; a refused save keeps the screen, on the field. `RecordForm`, `SettingsPage`, `RulesPanel` and a `Wizard` or
  `NewRecordPage` on its last step give their save; a program's own screen gives it with `LeaveQuestion` `save`,
  `useLeaveGuard(isDirty, save)` or `useUnsavedWork(isDirty, save)` (`SaveWork`: true once written).

### Changed

- The main button of "Yazdıklarınız kaydedilmedi" is no longer "Sil ve çık": it is "Kaydet ve çık", or "Ekranda kal" when
  the screen gives no save. Enter presses the main button.

### Fixed

- `{term:lesson}` and `{lower:lesson}` inside a record's written label are said in the sector's words: a field's label and
  help, an option in the form, the list's cells and the filters, an import's columns (`recordTerms(…).label`).
- A strip that sticks to the foot (`Page` `footer`, `Wizard`, a settings section, any bar with `useFooterClearance`) no
  longer covers the field that is scrolled to: the box that scrolls gets the strip's height as scroll padding. A field
  that comes up under it while a person types in another one ("Fark nedeni") is scrolled into view.
- `EditableGrid` keeps the open cell on its own row and column: a row that came in above took what was being typed. When
  the row itself goes the cell closes and writes nothing.
- `EditableGrid` says a cell whose text could not be read, typed or pasted, to the form around it: a wizard, a record
  form, a settings section and `DocumentEditor`'s write actions do not save until it is typed again or dropped with Escape.

## [8.30.0] - 2026-12-28

### Added

- `useUnreadableCheck()`: a page's own form asks it before it saves; a number field whose text is no number takes the
  focus and the hook gives the sentence to show.
- `ScreenErrorBoundary` `resetKey`: another screen after an error is drawn afresh.

### Changed

- A program's error on a screen no longer leaves the window blank: `ProgramFrame` draws every screen, a further window's
  too, inside `ScreenErrorBoundary`. The menu stays, another screen opens, and the error goes to the log.
- A record form, a wizard, a new record page and a settings section do not save while a number field holds a text that is
  no number ("12,5,5"): it used to be saved as empty.
- `parsePrice` and a record's money field read "1,500" as 1.500, as an amount does.
- `@handijitcom/ui` ^4.29.0.

## [8.29.0] - 2026-12-28

### Changed

- `parseKurus` reads "1,500" as 1.500 in a currency of two minor digits, as ui's `MoneyInput` does: a price or an
  imported debt became 1,50.
- The questions before typed work is dropped name what each button does: "Sil ve çık" / "Ekranda kal", "Sil ve kapat" /
  "Yazmaya devam et" / "Programda kal". "Vazgeç" stood both in the form and in its question.
- "Geri al" stays 15 seconds after a delete.
- `@handijitcom/ui` ^4.27.0.

### Fixed

- The import preview promises no new rows for a file with a wrong row in it: nothing of such a file is written.

## [8.28.0] - 2026-12-28

### Added

- `startProgram`: an update that changes a large file's schema no longer leaves the screen empty (17 s at 60,000 work
  orders). When the program's window has not come 1.5 s after the launch, a small window says that the records are being
  prepared and asks not to close the program, until the program's own is on screen. It cannot be closed, a second launch
  brings it to the front, and an ordinary start never shows it. Programs change nothing; a test sees it only when it
  asks for it with `--handijit-preparing-window`.

## [8.27.2] - 2026-12-28

### Fixed

- `startProgram`: a second launch wrote `companies.json` before it knew that the program was open. Two launches at the same
  moment then ended in "… açılamadı" or opened the same data. The process now claims the data folder before its first
  write; the second one brings the open window to the front and leaves without a word. Needs `@handijitcom/electron`
  2.8.3.
- `startProgram`: a program opened again while it took its backup at close stayed closed. It now ends whole, backup
  included, and then starts once more by itself; not beside an installer, which opens the program itself.

## [8.27.1] - 2026-12-27

### Fixed

- `ImportWizard`: "Geri al" said every row it left had changed since the import, even when the engine refused it for
  another reason. It gives the engine's reason, each once with its count ("3 kayıt geri alınmadı: …"), the three
  commonest under each other and the number of the rest. `RECORD_TEXTS.importing.undoSkipped` takes the reason as an
  optional second argument.
- `NewRecordPage` and `Wizard`: a failed read's sentence and "Yeniden dene" stood under the fold of a form longer than
  the window, so only a greyed button was seen. They come into sight when they appear, above the foot, and again on a
  step they hold; the focus and what is typed stay. `WriteFormDialog` does the same in a long form scrolled down.
- `useFormSave`, `useSettingsForm` and `useCompanySettings`: a field's problem stayed under it, put right or not, until
  the next save. It goes as soon as that field is answered, typed or chosen; the others stay. One drawn outside ui's
  `Field` (over a list of rows) goes with any answer, and two fields that say the same sentence go together. A refusal
  of the whole form stays until the next save. The calls do not change.

## [8.27.0] - 2026-12-27

### Added

- `reads` of `NewRecordPage` and `Wizard`, as `WriteFormDialog` takes it: nothing is written until every read has
  arrived, by the button, Enter or Ctrl/Cmd+Enter, the button says "Bilgiler okunuyor.", and a failed read closes it
  with its own sentence, drawn with "Yeniden dene". The read-only reason comes first.
- In a `Wizard` it holds what writes: the finish and an `isWrite` step's İleri. The other steps are walked meanwhile, so
  nobody waits on a finished step for a later one's read. A step drawn or validated from a read names it in its own
  `reads` (`WizardStep.reads`): its İleri waits for it, and so does the finish.

### Fixed

- `ImportWizard`: "Aktar" pressed while the counts of a changed row were on their way wrote the rows as they were
  before the change; it waits for them. İleri waits for a file that is being read, and "Dosya seç" reads one at a time.

### Upgrading

- Give a `NewRecordPage` and a `Wizard` the `useLoad`s of their component: `reads={[classes, cars]}`
  (`@handijitcom/config` 1.10 finds the ones left out).

## [8.26.0] - 2026-12-27

### Added

- `reads` of `WriteFormDialog` and `WriteButton`: what the form reads, `useLoad`'s answers as they are (`FormRead`). `useLoad`
  keeps the last value on the screen while the next is on its way, and a form saved in between wrote the last one's.
  Until every read has arrived the save is closed, to Enter and Ctrl/Cmd+Enter too, and says "Bilgiler okunuyor."; a
  read that failed closes it with its own sentence, which the dialog draws with "Yeniden dene". The read-only reason
  comes first. `isWrite={false}` does not lift it.
- The label `states.reading`.

### Upgrading

- Give every `useLoad` of a component that draws a `WriteFormDialog`: `reads={[plan, accounts]}`
  (`@handijitcom/config` 1.9 `handijit/form-waits-for-its-reads` finds the ones left out). It closes the save only: a
  field already filled from the last choice is the form's own to fill again.

## [8.25.2] - 2026-12-26

### Fixed

- `StatementTable`'s `onPrint` and `onExport` and `ListPage`'s `moreActions` may answer a promise: the button is at
  work until then and takes no second press, and a rejection is said in a notice. For an action in ⋯ the menu's button
  says it and the item waits. A `RecordPage` action at work shows the spinner too.
- `document.onOpen` of a `StatementTable` row (a receipt printed), `EditableGrid`'s `onRemoveRow` and `DocumentEditor`'s
  `onRemoveLine` may answer a promise as well: the row is at work until then and takes no second press.
- `RecordScreen`'s print and export (their menus, the selection's "Yazdır", ⌘P and ⌘⇧E) say they are on their way and
  take no second press.
- The kit's own buttons that dropped their promise: a settings section's "Kaydet" (without `isSaving` too), "Sil" of a
  `RecordListSettings` row, "Kaldır" of the logo, bringing back from the Trash, the backup's "İkinci klasörü seç" (the
  wait was shown on "Şimdi yedek al"), "Yeniden dene" and "Dosyadan geri yükle" of a data file that did not open,
  "Kopyala" of the WhatsApp dialog.

## [8.25.1] - 2026-12-26

### Fixed

- A button that does its work by the press alone says it is at work until the answer. When its handler answers a
  promise, the button is drawn as ui's `isLoading`, takes no second press, and a rejection is said in a notice and opens
  it again. A handler that returns nothing works as before, so an engine returns its promise (`() => attempt(…)`)
  instead of dropping it (`() => void attempt(…)`). It holds for `WriteButton` and with it the actions of `HomePage`,
  `ListPage` and `CustomerSideCard`; for `RecordPage`'s `nextStep`; for `DocumentEditor`'s actions and `SalesRegister`'s
  payments, by their keys too. An action beside `RecordPage`'s step is greyed until its answer.
- The kit's own buttons that waited without a word: putting a company away and back, bringing records back from the
  Trash, a closed day's "Sil", "Tüm verileri sil".

## [8.25.0] - 2026-12-26

### Added

- `StatementTable` takes `opening`, what was owed before the range: its first row, "Önceki dönemden devreden", as the
  printed statement has it. An engine that wrote this row itself passes `opening` instead.

## [8.24.2] - 2026-12-26

### Fixed

- `AccountState` of a debt late in part has one badge; the late part ("gecikmiş 1.200,00 TL (16 gün)") is red text
  beside it, like the due date. Two badges stood stacked 4 px apart in a card.

## [8.24.1] - 2026-12-26

### Fixed

- A tile of Bugün writes its count with the thousands apart ("11.553", not "11553").

## [8.24.0] - 2026-12-26

### Added

- `useKeptPrintouts()`: how many documents were handed out and kept since the program opened. A screen that says
  whether its record's document was given puts it among its `useLoad` keys, and reads again once the document came out.
  It moves only when the engine kept the document: not for a cancelled print, a refusal, a failure or a read-only
  program. What `usePrintouts()` gives stays the same object meanwhile.
- `outputs.keep` is told how the document came out: `{ items, by }`, `by` is `print` or `pdf`. An engine that reads its
  input with `z.object` takes it unchanged; a test that expects exactly `{ items }` now sees `by` too.

## [8.23.2] - 2026-12-26

### Fixed

- Several `RecordListSettings` in one tab ("Kurallar" of a shop's products) each keep their "Yeni …" at the right
  end of their own card's heading, as secondary buttons; three primaries stood side by side in the top bar. The one list of a tab keeps its button there. Only
  the lists that are drawn count (`useListActionPlace`).
- Ctrl+N on a screen with several "Yeni …" buttons presses the one of the card the focus is in, else the first.

## [8.23.1] - 2026-12-26

### Fixed

- Ctrl+N presses the open screen's "Yeni …" button in every program: `ProgramFrame`'s `newRecordKey` is on unless the
  program's `shortcuts` has a Ctrl+N of its own, and `false` turns it off. Most programs had not asked for it, and the
  key did nothing there.
- `ListDetail`'s and `RecordScreen`'s own new record buttons answer to it wherever the focus is; the key worked there
  only with the focus inside the list.
- A debt late in part is one mark at a record's name, "138.600,00 TL borç, gecikmiş 1.000,00 TL (5 gün)" in amber. Its
  late part stood in the line of facts, run into the text after it.
- `CustomerSideCard` and `AccountState` say the late part on a line of its own, in red; a narrow card split the sentence
  into two columns. In a debt's sentence an amount and its unit, a number and "gün", stay on one line.

### Removed

- `late` of `useAccountStatus` and of `RecordPage`'s `status` (8.23.0): the label says the whole sentence.

## [8.23.0] - 2026-12-26

### Added

- `formatDebt` and `debtParts`: one sentence for a debt and how much of it is late, "8.625,00 TL borç, gecikmiş
  2.875,00 TL (2 gün)"; "8.625,00 TL borç · 2 gün gecikti" when all of it is.
- `overdueAmount` on `AccountBalance` and on a `DebtorsTable` row (domain-party 1.24's). `useAccountStatus`,
  `AccountState`, `CustomerSideCard` and `DebtorsTable` then mark only the late part in red; without it they read as
  before. `RecordPage`'s `status` takes that part as `late`.

## [8.22.4] - 2026-12-25

### Fixed

- What the user closes for good (a start checklist, a tip, the news of a version) goes at the press. It stayed on
  screen until the mark was on the disk, which a busy computer made noticeable.
- Two marks kept at the same moment are both kept: the second was written over the list without the first, which then
  came back at the next start.

## [8.22.3] - 2026-12-25

### Fixed

- An operation that fails unexpectedly is in the log with its name and the error's own text. The log said only that
  `program:invoke` failed, so a customer's log could not tell what broke. The input is never written.

## [8.22.2] - 2026-12-25

### Fixed

- An unexpected fault in the data process is said with the program's general sentence and goes to the log. Its
  developer text ("Cannot destructure property …", "UNIQUE constraint failed: …") was shown to the user as if it were a
  refusal, by an operation, an output, the opening, the erasure and the backup alike. One rule decides, `isFaultCode`.

## [8.22.1] - 2026-12-25

### Fixed

- Going to the screen that is already open (the same screen, record and tab) is no move: "Kaydedilmemiş değişiklikler
  var" is not asked and what is typed stays. The menu, a shortcut and the command search all go this way.
- "Kaydetmeden devam et" drops the changes wherever it leads. A screen that stayed on view (another section of Ayarlar,
  another tab of a record) kept them and asked again at every press.

## [8.22.0] - 2026-12-25

### Added

- A row whose cell was written stays in its place when it no longer fits the open tab or search ("Çalışıyor" unticked
  under Çalışan): a slip is put right where it was made. Every `useMoreList` whose rows are edited with
  `useProgramRecordCells` does it with nothing to set, `RecordListSettings` too, however many pages are read. The row is
  read again as the record is now; it goes when the channel or the input changes, when the list is opened anew, and when
  the record is deleted or merged into another. `total` and `ListCount` count what the filter finds; `data.kept` is the
  number of rows that only stay.

### Fixed

- `tourTargets.firstRow` opens the first record of a list whose first cell is typed in its place; it opened the cell.
- `SalesRegister` keeps the design standard: one primary (the first of `payments`, the others are secondary), the sale and
  what stands beside it in a card each with `--app-rhythm` between them, the scan bar a field with a field's corner in the
  card's head, and a line's remove button at the card's right edge. The totals draw no second frame.

## [8.21.1] - 2026-12-25

### Fixed

- The blocks of a wizard's step and of a new record's page stand 16 px apart (`--app-rhythm`), as on every other page;
  they stood 12 px apart.

## [8.21.0] - 2026-12-24

Takes `@handijitcom/data` 2.19.0 and `@handijitcom/ui` 4.25.0.

### Added

- `RecordListSettings canRemove`: "Sil" at the end of a row, done at once and taken back with "Geri al" in its notice,
  as on a record screen; what main refuses is said. A function says which rows have it. `rowActions` puts a row's own
  buttons before it. An engine's own small list with a remove button can go.
- `EditableGrid`: Ctrl+D (⌘D) takes the cell above, read as if it were typed. `onAddRows(count)` (`DocumentEditor
onAddLines`) adds the rows a longer paste needs; the rest of the paste is written as they come. Without it the grid
  says how many pasted lines found no row; they were dropped without a word.
- `refFilters`: which records a reference offers, in a form and in a list's cell alike. `EngineProvider refFilters={{
"crm.visit-plan": { owner: { active: true } } }}` says it once for every form and cell of a record;
  `useProgramRecordCells`, `ProgramRecordDialog` and `RecordListSettings` take their own over it. A table field's column
  is `lines.product`. The filters are those of the referenced record's list. A value held already keeps its name when it
  no longer fits (someone who left); a key that is no reference throws.
- Ayarlar › Firma › "KDV oranı": one rate for every line whose card and group have none, filled in with the program's own
  until the user writes another; %0 is a rate. The engine gives the program's rate as the default of `VAT_RATE_SETTING`
  in its `createSettingStore` and reads it with `companyVatRate(settings)` when a line is written; a page shows it with
  `useCompanyVatRate()`. Without a default the field is not there.
- `more` of `RecordFormDialog`, `ProgramRecordDialog` and `RecordListSettings`: the fields seldom asked stand in a closed
  "Diğer bilgiler" under the others, which opens by itself when one of them has a problem. `hints` says a field's own
  line in one form; `useVatRateHint()` is a card's: "Boş bırakılırsa %20, Firma ayarından."
- `NewRecordPage`: a new record on one screen (TASARIM §3, `yeni-kayit`): the needed fields, `more` in a closed "Diğer
  bilgiler" that opens when `hasMoreProblem`, `summary` (a total) at the foot beside the one button. A `Wizard` of one
  step draws no "Adım 1 / 1"; `Wizard footerNote` is the last step's middle of the foot.
- An import's preview lists what goes in otherwise than the file says it (`warnings`: a rounded number, a value left
  out); only what kept a row out was shown.
- `RecordPage stagesAt="beside"`: the stages as one thin line under the actions.
- `ProgramFrame isWriteRoute`: the screens that are a form from the start. While the program is read-only no way opens
  one (a key, a help article's link, a notice's button, a search hit): why is said in the greyed button's words and the
  open screen stays. A program's own key that opens a form in a window is marked `writes: true`. `useRefusedRoutes` is
  the navigation's part of it. They opened a form nothing could be saved from.
- The words a screen reader says for a `Timeline`'s events are Turkish in every program.

### Changed

- An Excel or CSV file is built in the data process: a long list (160.000 rows took 2,3 s) no longer holds the window.
- While a recovery code opens the records, the page says so after 0,3 s and asks not to close the program after 2 s;
  only the button turned.

## [8.20.1] - 2026-12-24

### Fixed

- `HomePage`: a waiting row without an `action` no longer has a second way to the same place, an "Aç" button. Its title
  opens the record and looks like the link it is, by mouse and by keyboard. A row with an empty title keeps the button:
  it has no link. **A guided tour or a test that points at that "Aç" now points at the row's title.**

## [8.20.0] - 2026-12-24

### Added

- **A list's cells are edited in place, from the record's definition.** `useProgramRecordCells(record)` (program-react)
  and `useRecordCells` (records) give a `DataTable` column its `edit` or, where a cell must stay closed, `readOnly`
  with the reason: a field main fills, a final document, the record's name, a long text or a list. A cell is checked
  by the form's own check and saved through the record's `save` channel; a value changed elsewhere meanwhile is said,
  not written over.
- `RecordListSettings`: a column whose `key` is a field of the record takes these cells by itself (its own `edit` or
  `readOnly` wins), and the record's name is a link that opens it.
- `StatementTable isSupplier`: a supplier's account reads "Ödenen", "Alacak", "Kalan", as its printed statement does.
- app-kit's own tables (the statement, the debtors, the backups) say why their numbers are not edited.
- The Turkish words of ui's editable cells (`dataTable.edit`, `saveFailed`, `unreadable`, `removeRow`).

### Changed

- Needs `@handijitcom/ui` 4.24.1.

## [8.19.3] - 2026-12-24

### Fixed

- A `ListPage`'s counted tabs no longer move the first time a list is opened on a computer: every counted tab has
  room for five digits from the start, whatever its count comes to. The number of digits a count last had is not kept
  on the computer any more. A tab that says a larger `countDigits` keeps that.

## [8.19.2] - 2026-12-24

### Fixed

- The program's keys (Ctrl+N, Ctrl+K, Ctrl+1–9 …) wait behind a program's own whole screen drawn as a native
  `<dialog>`, such as PDKS's Giriş ekranı: `hasOpenDialog` did not count it, so a form could open under it.

## [8.19.1] - 2026-12-24

### Fixed

- `KanbanBoard`: a card carries `aria-pressed` only while the keyboard holds it. Every movable card said "not pressed",
  so a screen reader announced it as a switch. Picking up, moving and putting down are announced as before.

## [8.19.0] - 2026-12-24

### Added

- **Ctrl+N presses the open screen's own "Yeni …" button** (`ProgramFrame newRecordKey`; off by default, so a program
  whose Ctrl+N is a key of its own keeps it). It presses the first one in reading order that can be pressed, a
  record's open tab before its next step: the main action of a `ListPage` or `HomePage` and a `RecordPage`'s next step
  whose label begins with "Yeni" (or that say `isNew`), the button of a `RecordListSettings`, a `WriteButton isNew`. A
  screen without one says "Bu ekranda yeni kayıt yok"; in a read-only program the key says why. Behind an open window
  it does nothing, so a form opens once. Yardım lists it. A program of its own frame has `pressNewRecord` from
  `/react`.

## [8.18.2] - 2026-12-24

### Fixed

- Ayarlar › Görünüm: going to another section within a second of choosing a text size no longer scrolls back. The
  page holds the pressed button only until the person's next press, wheel or key.

## [8.18.1] - 2026-12-24

### Fixed

- **A receipt prints as long as its content.** `document:print` and `document:save-pdf` gave a receipt roll A4's
  297 mm: a short slip left a hand's length of blank paper and a long one was cut into two pages. Both channels now
  measure a page under 100 mm wide that says no height, or the theme's nominal 297 (`loadHtmlRoll` of
  `@handijitcom/print` 1.6). Receipts merged into one document each take a page as long as the longest. A4, A5 and
  labels print as before.
- A window whose document could not be loaded is closed.

### Changed

- `/program` needs the peer `@handijitcom/print` `^1.6.0` (optional for the other entries); every program has it.

## [8.18.0] - 2026-12-24

### Added

- **A document only looked at follows its record; one handed out is kept as it was given** (ORTAK §15). After a
  successful Yazdır or PDF kaydet, `PrintoutProvider` calls the engine's `outputs.keep` with what the document was
  rendered of (`{ items }`). An engine that adds the operation (a write: `outputs.merge(items)`) renders with
  `{ keep: false }` in `outputs.render` and `outputs.merge`. An engine without it behaves as before; a read-only
  program does not call it. New text: `PRINTOUT_TEXTS.keepFailed`.

### Fixed

- A status tab with a count of three digits or more no longer widens when its count first comes: the computer
  keeps how many digits it had at the last opening (never the count itself), and the tab keeps that room. With ui
  4.23.1.

## [8.17.0] - 2026-12-24

### Fixed

- **A list's status tabs no longer move when the list loads again.** The last known counts stay on the tabs
  during a reload, and when the page is opened again in the same session. On the first load, and after an
  error, no count is written (never a false "0"); with ui 4.23 the tab already keeps the room of a count.
- **The settings page marks the section being read.** Scrolling chooses the section in view, in order, the
  short last one included. A section chosen by a click stays chosen while the page scrolls to it. Scrolling
  changes neither the address nor calls `onSelect`.

### Changed

- **Every box that scrolls has ui's thin scrollbar**, the page and the settings page included, instead of
  the system's.

## [8.16.0] - 2026-12-24

### Added

- **Text size** (Ayarlar › Görünüm, ORTAK §15): Küçük, Normal, Büyük, Çok büyük. The whole window grows or
  shrinks together and the choice is kept for this computer; printed documents do not change.
  `SettingsPage` adds the section by itself under `ProgramFrame`: a program writes nothing.
- **"Tüm verileri sil"** (Ayarlar › Yedekleme): takes a backup, then deletes every record, attachment and
  setting. The word SİL is typed; the license, the backups and the recovery code stay. A backup that could
  not be taken deletes nothing, and a deletion the computer cut short is finished at the next start, so a
  file is never half deleted.
- **Document choices** (Ayarlar › Belge seçenekleri): `useDocumentChoiceSettings()` with doc-template 1.7's
  `documentChoiceOps`: the logo, the phone, the signature boxes, the VAT column, the photos and a note. Only
  what one of the program's documents prints is shown.
- `WizardStep.nextLabel`: what a step's primary button does ("Kabul et"); `WizardStep.isWrite`: a step whose
  own button already writes is greyed while the program is read-only.
- `DocumentPreview` `notice`: what the program says over the document ("Güncel bilgilerle yeni fiş kes").

### Changed

- A `Wizard`'s card no longer repeats the step's name under the steps; a screen reader still reads it as the
  card's heading.
- A settings section's sticky save has square corners while it stands mid-card.

### Upgrading

- Add `{ id: "documents", ...useDocumentChoiceSettings() }` to the program's `SettingsPage` once its engine
  has the two operations (doc-template's README).

## [8.15.2] - 2026-12-23

### Fixed

- `WhatsAppDialog` (and `MessageDialog`) without a ready text that fits opens with an empty message instead
  of failing; what was sent then has the id "".

## [8.15.1] - 2026-12-23

### Changed

- The line under a long list reads the same in every program: "232 kayıttan ilk 100 tanesi" with "Daha
  fazla göster" as plain text beside it, and "232 kayıt" once all of it is on the screen. `ListCount` no
  longer draws `noun` (deprecated); `RecordListSettings` and `HomePage` follow.
- A list shows 100 rows at first (`LIST_ROWS`); `useMoreList` takes another `pageSize` in its fourth
  argument.

## [8.15.0] - 2026-12-23

### Added

- `RecordListSettings`: a list longer than 200 rows is searched on the server and its rest comes with
  "Daha fazla göster". Until now only its first 200 rows could be reached. A shorter list looks as before.
- `useMoreList` and `ListCount`: a list that grows, 200 rows at a time, over a record's list (`cursor`) or a
  channel of your own (`offset`), and the line under it with its count and "Daha fazla göster". `readAll`
  reads every row for a choice or an act over all of them; `LIST_ROWS` is the page.
- `MoreRows`: the line and the button alone, for a list read another way. Labels
  `templates.list.showMore` and `templates.home.shown`.

### Fixed

- `HomePage`: with more than ten waiting rows and no `onShowAll`, the rows after the tenth were dropped
  without a word; now it says so and brings them.

## [8.14.0] - 2026-12-23

### Added

- A program may have further windows (a kitchen's screen on a second monitor): main's
  `ProgramExtensionContext.openWindow({ id, path, title })` and `ProgramFrame`'s `windows`. Such a window
  shows one screen without the menu and the top bar, under the same security rules, license, theme and
  records; it remembers its place and closes with the program's own window.
- Two windows on the same records: a write of one makes the others read again (`program:changed`).
  `DataRoundContext` tells a list of its own to read again.

### Changed

- The least `@handijitcom/electron` is 2.6.1: a start goes on even when macOS never says that the window
  is shown.
- A system dialog (open, save) belongs to the window it was asked in.

### Fixed

- Ayarlar, the opening hours, the company's details and a record's form are drawn as saved before the
  notice says so: a user who pressed the menu at that moment was asked about unsaved changes of saved
  work.

## [8.13.3] - 2026-12-23

### Fixed

- A file the user saves (Excel, CSV, XML, PDF) is written whole or not at all: a full disk or a
  program that stops halfway leaves the file that was there as it was, and never a half-written one.
  Its permissions stay, a link is written through, a read-only file is refused.
- `Wizard`: a step opens on its first field when that is a choice (`Combobox`, `Select`) too, and
  passes over a disabled one.
- `Wizard`: the sentence that keeps a step is brought into sight on a busy computer as well.

## [8.13.2] - 2026-12-23

### Fixed

- A long text field grows up to sixteen lines before it scrolls (it was eight), so a text of several
  headings is seen whole in its dialog.

## [8.13.1] - 2026-12-23

### Fixed

- Enter or Space pressed while a screen or a dialog was still opening presses the button, the choice,
  the check box or the link that has the focus by then, once: the key was held and then lost.
- The focus ring of a field at the edge of the page is whole; the scrolling pane cut its side.

## [8.13.0] - 2026-12-23

### Added

- `client.transfer.readText({ extensions, title })`: a UTF-8 text file the user picks (a calendar's
  `.ics`), at most 50 MB, without its byte order mark. Only the extensions named are read, and the
  path stays in main.
- `useLanding()`: `land(route, how?)` opens what a finished save leads to only for whoever is still on
  the screen that saved; whoever opened another page meanwhile is not pulled back.

### Fixed

- `EditableGrid` leaves Mod+Enter to the page's shortcut, which it took for "edit this cell"; an open
  cell is saved first, and a refused one stops it.

### Changed

- `SalesRegister` sets its payments in two columns: the first across, the others side by side, a last one
  alone across. A till with four of them keeps its buttons on a low screen.
- A calendar's heading over the turn of a year says both: "21 Aralık 2026 – 3 Ocak 2027".

## [8.12.2] - 2026-12-23

### Fixed

- `CalendarBoard` without a pool runs to the edge of its card: the gap of the pool's column was kept.

## [8.12.1] - 2026-12-23

### Fixed

- A form opened by a shortcut or a press no longer takes that same event for an answer: Vazgeç asked
  about changes nobody had made once the form's data arrived.

## [8.12.0] - 2026-12-23

### Added

- Record screens write an amount with the currency its field says (engine-kit 2.21 `currency`): the unit
  beside the box, the list, the child rows and the read-only view, with that currency's own digits. A
  currency chosen while the form is open changes the unit and keeps the amount as it was typed.

### Fixed

- `Wizard`: a step refused for something no box carries scrolls to the sentence that says so.

## [8.11.0] - 2026-12-23

### Added

- After "Geri al" of an import every open screen shows what is there now: each `useLoad` reads again
  and the open screen is drawn anew, so a form filled from a load is filled again. With unsaved work on
  it the screen stays and only its loads read again.
- `useTakenBack` (`/program-react`): the same, for a program's own "Geri al" of many rows.

## [8.10.0] - 2026-12-23

### Added

- `CalendarBoard` `onDayOpen`: a day pressed opens something of the program's own (the list of what
  falls due on it). `onDateChange` is then the arrows', "Bugün"s and the keys' alone, the month marks
  today instead of `date`, and a month turned by the keys keeps the focus on one of its days.

## [8.9.0] - 2026-12-22

### Added

- An encrypted program says when its data is nearly full (data 2.17): from 80 percent how full it is, about
  how long the room lasts and what to do; from 95 percent in the danger tone, and at the limit that nothing
  new is written. `ENCRYPTION_TEXTS` `nearlyFull`, `almostFull`, `full`; `ProgramEncryptionState` `room`.
- An opening that takes more than two seconds says why and that the program is about to be ready
  (`ENCRYPTION_TEXTS` `openingLong`); a file at its limit opens in about six.

### Changed

- The low-memory sentence says at least 8 GB is needed and 16 GB is advised.

## [8.8.0] - 2026-12-22

### Added

- The close button of a notification is named "Bildirimi kapat" (ui 4.22), no longer "Kapat" as a
  dialog's own beside it.
- `SampleSettings` says how many sample records stay and why, when the business's own records use them
  (engine-kit 2.17 `sample.clear` answers `kept`).
- `useOnScreen` (`/react`): whether a component is still on screen, asked after a wait; a finish that
  goes on to a page asks it first, so whoever left meanwhile is not pulled back.

### Fixed

- `DocumentPreview` draws a paper wider than its dialog (A4 on its side) smaller: a course plan and a
  certificate opened with their right edge out of sight.
- `DocumentEditor`: "Satır ekle" stood 7 px under the lines; it has the gap of every other block.
- `Wizard` and `useFormSave`: a refusal that came after the user had left the page was lost; it is said in
  a notice.

## [8.7.1] - 2026-12-22

### Fixed

- `WriteFormDialog` (and `RecordFormDialog`, `ProgramRecordDialog`): a letter typed while the dialog's
  owner had something to draw, such as a list that arrived as it opened, was lost, and so was a whole
  value filled in at once. The dialog noted the change before React had seen it, and React drew the
  field's old value in between. Since 8.4.1; every kind of field. A tick box beside the dialog's
  buttons could lose its tick the same way.

## [8.7.0] - 2026-12-22

### Added

- `isDevelopment()`: whether the page is a development build.
- `DayStart` (`/program-react`): what a new day brings is written before the first screen reads it. The
  scheduler ran it beside the first screen, which showed yesterday's numbers until it was opened again.
- The record dialog says on a development build's console which optional `rows` fields it leaves out:
  a price list opened without its prices. Name the field in `fields`, or in the new
  `omitted` when another screen writes it. Nothing changes in a built program.

## [8.6.1] - 2026-12-22

Needs ui ^4.20.0.

### Changed

- A form with a `rows` table opens in ui's `document` width (1040px).
- `CollectDialog` asks how it is paid under a label ("Ödeme türü"), as separate buttons: the unlabelled
  segments were stretched over the dialog, and the chosen one was hard to tell.

### Fixed

- A table's footer keeps its count ("22 kayıt") on one line; totals that do not fit beside it go
  under it.

## [8.6.0] - 2026-12-22

Needs engine-kit ^2.15.2.

### Added

- The import's preview shows the rows the program already has ("12 satır zaten var"), the rows that
  repeat an earlier row of the file and the records a key would change: what each row is like and
  what happens to it. What the program already has is left out by default; the marked rows, one or
  all, are left out, added anyway or written on the record they are like. The counts are the dry
  run's own with those choices, and the result says how many rows were added, changed and left out.
  A customer file imported a second time doubled every customer without a word.
- `RECORD_TEXTS.importing`: the words of it; `summary` and `done` take the count left out.

### Fixed

- A form with a `rows` table opened 480px wide and its cells shrank until nothing could be read: it is
  640px now, each column keeps a width of its kind, and a table that is still wider slides in its own
  box. `RecordListSettings` gets it with nothing to pass.
- `RecordFormDialog` without `fields` left out a required `rows` field, so the record could not be
  saved and nothing said why: it is asked.
- A dry run main refused (`{ ok: false, message }`) was read as a report and the whole window went
  white: its sentence is the step's problem now. `createRecordClient` throws such a refusal
  (`RecordRefusal`) for a list, an export, a dry run, an undo and a print.

## [8.5.0] - 2026-12-22

Needs engine-kit ^2.14.0.

### Added

- "10.000+": a record's list that the person searched or filtered is counted no further than 10,000, so
  a search in a big file answers sooner. What a list opens on (a card's own records) and an unfiltered
  list are counted whole. `VirtualTable isTotalCapped`, `useRecordList().isTotalCapped`,
  `usePagedQuery().isTotalCapped`; `totalText(page)` writes the count for a list of an engine's own.

### Fixed

- `ImportPage` read a date and time cell of an .xlsx file as its day: a record with a moment
  (a reservation's pick-up) was refused. The wizard's example shows a day and a moment as people
  write them ("05.03.2030 14:30"), not as `2030-03-05T14:30:00`.

## [8.4.1] - 2026-12-22

### Added

- `WriteFormDialog isWrite={false}`: a dialog that writes nothing (what to print, a form to pick) works
  while the program is read-only. No form of a program needs ui's own `FormDialog`.

### Fixed

- `ImportWizard` dropped the chosen file and its matched columns without a word on every way out (the
  menu, Back, a shortcut, the window's close, Vazgeç); it asks first now, and not once the import is
  written. Another record chosen in `intro` keeps the file, and each record keeps its own columns.
- `RecordScreen`: "Geri al" of an earlier import closed the import under way.
- `WriteFormDialog` (so every record's dialog) follows what the person entered by itself: Vazgeç, Escape,
  ✕ and the window's close ask before they drop it. A value put back, a default and data that arrives
  before anything is answered do not count, nor does a form being saved. `isDirty` stays for what the
  form does not show; a dialog that gave none, or named only some of its fields, lost the rest.
- `RecordFormDialog`, `RecordForm`: a new record's text written and deleted again still asked.
- `FirstStart`: the window's close asks when the company's name was typed; `FirstRun` takes `isDirty`.

## [8.4.0] - 2026-12-22

### Added

- `LeaveQuestion`: a screen that keeps a draft of its own asks before the menu, Back, a shortcut, the
  palette or the window's close drops it. Screens that called `useUnsavedWork` alone asked only at the
  window's close and lost the draft on every other way out.

### Fixed

- `RecordPage`: a change of tab dropped what was typed in the tab on view without a word; it asks when
  the draft in it draws `LeaveQuestion`. A draft kept above the tabs stays and is not asked about.

## [8.3.0] - 2026-12-22

### Added

- `useOpeningHours`: the "Çalışma saatleri" section of a calendar's "Kurallar" (the week and the closed
  days) over the `calendar.hours.*` and `calendar.closedDays.*` channels; `useNumberSettings`: a section
  of whole numbers, percentages and money, each with its limits.
- `useFormSave`: a form's save outside a record's dialog, its refusal on the field or over the buttons;
  `ReasonDialog`: the dialog of an act that asks only why.

### Fixed

- `Wizard isDirty`: the menu, Back, a shortcut and the palette dropped what was entered without a word;
  they and the window's close now ask, as Vazgeç and Escape do. `onFinish` and `onCancel` leave without
  a question.
- `tourTargets.action` finds a `Page`'s own actions.
- `formatMoney` and `formatPrice` write fine gold as "12,345 g has", not by its code "HAS-G"; the lira
  and the currencies are as before. Asks for `@handijitcom/tr-codes` 1.4.
- `fillMessage`: an empty mark takes the comma that divided it from the text along, at the start, in
  the middle, at the end and in a row; a message no longer ends with "Demir Market,". The text's own
  punctuation stays.
- The import wizard said a step's description twice and, inside `AppShell`, its title twice.
- `AppShell`: a program's name that does not fit the sidebar's line stands on up to two lines instead of being cut, on macOS under the window's buttons.
- A record without a title is saved with "Kaydedildi." and "Eklendi.", without a colon left alone.
- Örnek veri writes its counts with a thousands separator ("2.238").

## [8.2.0] - 2026-12-22

### Added

- `client.transfer.readSheet({ withTime: true })`: a column of real date-time cells keeps its times
  (a toll file's passages), midnight too. Without it every date is its day, as before. Asks for
  `@handijitcom/data` 2.14.

## [8.1.1] - 2026-12-22

### Fixed

- `SalesRegister`: the scan bar takes the focus once the sale is loaded, and gets it back after a
  payment, a dialog, a drawer, a menu or a notice. A field somebody types in keeps it.
- `SalesRegister`: F2 and the payments' keys work wherever the focus is while the register is on the
  screen, and are silent behind a dialog, a drawer or an open menu and in the read-only mode. They come
  before the program's own (`ProgramFrame shortcuts`) on the same key, never both; the clash is said in
  the console, where `@handijitcom/qa` finds it.
- `SalesRegister`: a key held down, a double press or a press while a payment is on its way takes one
  payment. `onPay` may answer a promise: no other payment is taken until it is over.
- `SalesRegister`: the totals are as wide as the payments under them.

## [8.1.0] - 2026-12-22

### Added

- Closing the window or quitting the program while a screen holds unsaved changes asks first
  ("Vazgeç", "Kaydetmeden kapat"), before the backup at close; installing an update from its
  notice asks too. A shutdown of the computer and an installer that already runs are not held.
  `ProgramFrame` and `startProgram` bring it; a program changes nothing.
- `answerUnsavedWork(app, "stay" | "leave" | "ask")` for tests of a local build, which closes
  without asking until a test says otherwise.
- `SalesRegister`'s scan box is a `data-scan-field`: `useBarcodeScanner({ scope: "scan-fields" })`
  gives a karekod whole there.
- `useHasUnsavedWork`; `ProgramClient.reportUnsaved`.
- `CalendarBoard` `views`: the views offered; a single one draws no picker, and the keys of the
  others are not bound. `calendarKeys(views)` lists the keys that remain.

### Fixed

- `RecordListSettings` in a `ListPage` `panel`: its "Yeni …" is the page's primary in the top bar, where
  every page has it, not a button in the card. A panel of your own learns it with `useInPanel`.
- `Page`: the title and the line under it have the sizes of the page templates (24 px, 14 px), and
  every page's title stands at the same height, with or without a button beside it.
- Bugün › Bekleyenler: the state is as wide as its word and the line beside it takes up to two lines.
- `GlobalSearch`: an Enter whose answer comes late no longer opens a record after the text changed,
  Escape or a click elsewhere, nor replaces a newer text's hits.

## [8.0.0] - 2026-12-22

Ayarlar is a closed list (TASARIM §2 "Menü mü, Ayarlar mı"); see "Migrating to 8.0" in the README.

### Changed

- **Breaking:** `SettingsPage` takes only the sections `company`, `messages`, `series`, `devices`,
  `transfer`, `backup`, `sample` and `license` (`SettingsSectionId`): any other id is a type error and
  throws. The names and the order are app-kit's; only `company` takes a `label` ("Kurum bilgisi").
- **Breaking:** `SettingsPage`, `SettingsPageProps` and `SettingsPageSection` have no type parameter.

### Removed

- **Breaking:** `SettingsLayout`, `SettingsLayoutProps` and `SettingsSection` are not exported.

### Added

- `RulesPanel`: the "Kurallar" tab of a page. Each group of rules is Ayarlar's card: its own sticky
  "Kaydet", Enter to save, greyed while read-only; `useSettingsForm`'s answer is spread into a section.
- `ListPage` `panel`: a tab that shows a small list (`RecordListSettings`) or rules instead of the
  page's records. The title and the tabs stay; `search`, `empty` and `children` are then optional.
- `SETTINGS_SECTION_IDS`, `SETTINGS_SECTION_NAMES`.

### Fixed

- Leaving Ayarlar with unsaved changes by the menu, Back or a shortcut asks first; they were dropped
  without a word. A change of tab asks for the rules the same way.
- `ListPage`: the tabs stay where they are when a tab has no `actions` at the title's right.
- The notices stand above a card's "Kaydet" near the window's bottom.

## [7.16.0] - 2026-12-22

### Added

- `SalesRegister` `onLineOpen(lineId)`: a line's name is a button, and Enter in the empty scan bar opens
  the chosen line. `SaleLine.isQuantityFixed`: a line whose quantity does not change has no − and +, by
  button or key.

### Fixed

- `SalesRegister` changes nothing while the program is read-only: the scan bar, − and +, a line's removal
  and "Satışı temizle" are closed with the payments, which alone were.

## [7.15.3] - 2026-12-22

### Fixed

- The notices stand above a `Wizard`'s buttons: one with "Geri al" lay over "İleri" and took its press.
- The sentence of a failed check leaves the `Wizard` as soon as the step is answered (a value typed, a
  file or a choice picked); it stayed until the next "İleri".
- The program's name in the sidebar has a tooltip: a long one is cut.
- Escape goes to the open dialog, drawer or wizard before a notice. Requires `@handijitcom/ui` ^4.18.6.

## [7.15.2] - 2026-12-22

### Fixed

- The notices stand above the actions of a `DocumentEditor` near the window's bottom: "Kaydedildi" lay over
  "Faturayı kes" and took its press.
- An empty document with its own `addForm` draws no empty table, only the form; without one it says
  "Henüz satır yok." (`document.noLines`) instead of "Satırlar".

## [7.15.1] - 2026-12-22

### Fixed

- A sum in a tile of the home page ("117.650,08 TL") broke into two lines on a 1280 px screen. It stays on
  one line; one longer than its tile is set smaller.

## [7.15.0] - 2026-12-22

### Fixed

- "Bunu kullan" of `DuplicateNotice` sent the form it stands in: the form was saved, or a merge of two cards
  that cannot be undone began, while the user only took the card already kept.
- No button of the kit sends a form by itself any more: each says its type, and lint
  (`handijit/button-has-type`, `@handijitcom/config` 1.6) refuses one that does not.
- A refusal in a record's form and in the print preview is read once by a screen reader, not twice.

### Changed

- `WriteButton` without a `type` is a plain button; one that sends its form says `type="submit"`.

## [7.14.0] - 2026-12-22

### Added

- `startProgram({ serialPort })` and the extension's `context.serialPort`: the one serial port a
  program's user chose (a shop's scale), passed through from `@handijitcom/electron` 2.3. Off by default.

### Changed

- The peer `@handijitcom/electron` is ^2.3.0.

## [7.13.0] - 2026-12-22

### Added

- `ProgramRefusalError.details`: what a refusal says beside its sentence reaches the page.

### Fixed

- `ListPage` without a filter, an action or a "…" draws no empty box after the search: the search ends at
  the card's edge.

## [7.12.0] - 2026-12-22

### Added

- `RecordForm` and `RecordFormDialog` ask a field with engine-kit 2.8's `visibleWhen` only while the answer it
  belongs to is chosen: required, with its mark, only then, and emptied by a save that hides it, whatever
  was typed before.

### Changed

- A closed account's balance reads "–", as every other empty value does; it was "—".

### Fixed

- The open sections of Ayarlar (the company, its logo, the program's settings, its lists) and every
  `useLoad` read again after a backup is restored; they kept the replaced file's values, and a save would have
  written them over the restored ones.
- `ListPage`: the filter and the "…" button stay beside the search; at 1280 they fell to a line of their own.

## [7.11.0] - 2026-12-22

### Added

- `ListPage`'s `moreActions` take `isWrite`: a write in a list's menu is greyed with the reason while the program is
  read-only, as in a record's.

## [7.10.0] - 2026-12-22

### Added

- An encrypted program whose data file lost its beginning on a computer without the key goes to the
  backups. The code was asked for and none could open anything. The damaged screen now lists this
  computer's backups and takes one from a file; its recovery code brings the records and the key back.
  "Boş başla" works there too: it shows and checks a new code first, then puts the damaged file aside.
  The state is `failed`, `damaged` with `isKeyMissing`.
- An import from a workbook with more than one filled sheet asks which one (`ImportSheet.sheets`,
  `ImportSheetPart`); the sheet whose headers fit the record best is offered first.

### Changed

- Needs `@handijitcom/data` 2.12.

### Fixed

- "Boş başla" asks the company's name again, like a first start. The program opened with the company's
  first name, "Firmam", and documents carried it.
- Two backups of the same minute are told apart by their seconds, in Ayarlar > Yedekleme and on the
  damaged data's screen.

## [7.9.0] - 2026-12-22

### Added

- A tile of `HomePage` counts records or shows a sum: `count` takes a formatted text ("12.450,00 TL").

## [7.8.0] - 2026-12-22

### Added

- `StatementTable` takes `footer`, what the range adds up to, and past 200 rows draws only those in sight.

## [7.7.0] - 2026-12-22

### Added

- `ProgramFrame`'s `shortcuts` (`ProgramShortcut`): the program's own keys on every screen (F2, F3, F9). A
  function key or one with Ctrl, ⌘ or Alt also works in a text field, a plain key only outside one; none
  works behind an open dialog, a held key runs once, and a screen that takes the key itself comes first.
  Yardım lists and finds them (`HelpPanel`'s `shortcuts`, the label `templates.help.shortcuts`).
- `programShortcutConflicts`: a key that the shell (Ctrl+K, F1, Ctrl+1…9), the system or another of the
  program's shortcuts has, on any system. `ProgramFrame` throws on one. `useProgramShortcuts`.
- `currency` on `StatementTable`, `AccountBalance` (`AccountState`, `useAccountStatus`,
  `CustomerSideCard`) and `formatBalance` (its third argument): an account in dollars reads "1.200,00 USD
  borçlu". Default the lira, as before.
- `RecordFormDialog` and `ProgramRecordDialog` take `size`.

### Fixed

- `RecordFormDialog`: when main refuses the save with a field's error, the focus goes to that field.
- `SampleSettings` no longer says that every sample record has "(örnek)" in its name; not every engine
  writes it.

## [7.6.0] - 2026-12-22

### Added

- Ayarlar > Yedekleme restores a file from anywhere (a USB drive, another computer) in every program, not
  only an encrypted one: one flow, `client.backups.restore(fileName?, recoveryCode?)`. A wrong file,
  another program's or a newer version's backup, half a zip and a full disk are each said in a sentence
  (`refusal`) and change nothing.
- A data file that does not open is a screen of the program: the last sound backups with their dates, a
  backup from a file, another try, and empty data only after a warning. `startProgram` no longer
  rejects then. The damaged file is kept.
- `client.backups.sound()`, `client.backups.startOver()`; `missing` on a backup, on the backup settings and
  on a restore's answer; `ProgramFrame`'s `backupTexts` and `BACKUP_TEXTS`.

### Changed

- `client.backups.create()` throws a `ProgramRefusalError` with the reason when no backup was taken.
- A backup without all of its files is not called done: Yedekleme names them until a backup has them, and says
  why the second folder's copy was not written.
- Without `backupAttachments` a program's backup takes the company's attachments folder.
- `setup` also runs after a restore, for another computer's or an older version's data.
- `@handijitcom/data` 2.11 or later.

### Fixed

- The backup at close was cut short: electron quits a second time once its log is written, and the program
  ended there. The quit now waits for the backup and the data process.
- `ListDetail` and `RecordScreen` draw their toolbar in the list's card (TASARIM §6), and
  `RecordScreen`'s "no access" is in a card.
- `RecordScreen`: one primary button at a time ("Yeni" is secondary beside an open form), and a form's fields
  stand one rhythm apart.

## [7.5.0] - 2026-12-22

### Added

- `startProgram({ encryption: { databaseFile } })` and `ProgramFrame`'s `encryption`: a program whose data
  file is encrypted. The recovery code of the first start is shown, printed and typed back before the
  data opens; another computer's data or backup asks for its code; a refused key store, a damaged
  file and too little memory are said with the way on; Ayarlar > Yedekleme speaks of the code, restores
  from a file and renews the code. Needs `@handijitcom/electron` 2.2. Without the option nothing
  changes.
- `client.encryption`, `client.backups.restore(fileName?, recoveryCode?)` with `refusal` and
  `areDisposalsUnknown`; `ENCRYPTION_TEXTS`; `createProgramEncryption`, `ENCRYPTION_ERRORS`.
- `ProgramExtensionContext.dataKey` for attachment files, and `ProgramExtension.atQuit`.

### Changed

- `@handijitcom/data` 2.10 or later.

## [7.4.1] - 2026-12-22

### Fixed

- Several `SettingsGroup`s in one `SettingsPage` section (`ImportSettings` with `ExportSettings`)
  stand one rhythm apart; they touched.

## [7.4.0] - 2026-12-22

### Added

- `RecordForm`, `RecordFormDialog`, `RecordScreen`: a `rows` field's `ref` column (engine-kit 2.3) is a
  picker with main's search, its record's name in the list and the form, never its id. The peer
  range stays: a definition with such a column needs that engine-kit anyway.

## [7.3.0] - 2026-12-22

### Added

- `WriteFormDialog`: ui's `FormDialog` whose save is greyed with the reason while the program is
  read-only. `WriteButton` takes `isWrite`.
- `isWrite` on `ListPage`'s and `HomePage`'s actions, on `RecordPage`'s `nextStep`, `actions` and
  `secondaryActions` (`RecordNextStep`, `RecordAction`), on a `SettingsPage` section and on `Wizard`.
- `TableCard isFill`: the card takes the height its page leaves, for a `VirtualTable`.
- `/program-react`: `ExportSettings` (`EXPORT_TEXTS`), the program's records in one Excel file.
- `ImportPage`'s and `ImportWizard`'s `onDone` say how the import ended (`ImportOutcome`,
  `ImportWizardOutcome`).
- `/program`: `programLicense`'s `localState` (`LOCAL_LICENSE_STATES`, `LocalLicenseState`): a local
  build opened in another license state; a production build ignores it.

### Fixed

- While the program is read-only, "Yeni …", a form's "Kaydet", a wizard's finish, "Tahsil et", a
  sale's payments, a document's new line, the logo's upload and a record's destructive actions are
  greyed and say why; their keys do nothing. They looked open and were refused only on the click.
  Reading, printing, exports and backups stay open.
- Taking an import back with "Geri al" no longer resets the next import already under way.
- `VirtualTable`'s foot is a band of the table, not a second block touching it, and the table in a
  `TableCard` draws no second frame and pads its foot like the card's bands. A toolbar without a heading takes the card's whole width.

## [7.2.2] - 2026-12-22

### Fixed

- An empty state right under a page's `h1` (`PatternState`, a list, a table) skips no heading level:
  its title is text, not an `h3`. Peer: `@handijitcom/ui` `^4.18.0`, which draws it so.
- `RecordScreen` without the read permission: "Bu kayıtları görme yetkiniz yok" is an `h2`, the
  screen's only heading.

## [7.2.1] - 2026-12-22

### Fixed

- `Comparison` with no `fields` (pictures only) drew an empty table and the "Yalnız farklar" switch.
  It draws the pictures alone, named by `label`, each side's `subtitle` under its picture; with
  neither fields nor pictures it is empty.

## [7.2.0] - 2026-12-22

The parts every engine needs once, moved out of the service engine (ORTAK-KATMAN §2.2), and the
calendar's timeline. Peers: `@handijitcom/engine-kit` `^2.1.0` (its operation channels; now needed
by `/program-react`), `@handijitcom/ui` `^4.16.0`.

### Added

- `/program-react`: `EngineProvider`, `useEngine`; `PrintoutProvider`, `usePrintouts`;
  `ProgramSearch`; `ProgramRecordDialog`; `loadTiles`; `createHelpScreenOf`; `sayError`;
  `MessageDialog`, `MessageButton`, `PhoneWithMessage`; `useSettingsForm`, `useCompanySettings`,
  `useMessageTextSettings`, `RecordListSettings`, `SampleSettings`, `ImportSettings`, `ImportPage`;
  `FirstStart` with the setup choice. `ProgramFrame` takes `labels`.
- `/program`: `startProgram`'s `outputs` (a document rendered, tables to Excel, an operation's file
  saved, a spreadsheet read), `createOutputHandlers`, `createOperationCall`, `createOperationJobs`,
  `engineProgramOptions`, `programLicense`. The client: `answer`, `outputs`, `transfer`.
- `/react`: `PaymentLines`, `DebtorsTable`, `DuplicateNotice`, `SignatureField`, `Reference`,
  `WholeNumberInput`, `tourTargets`, `useOpen`. `CollectDialog` takes `banks` and the engine's own
  ways to pay. `SettingsGroup`'s `title` may be left out.
- `CalendarBoard layout="timeline"`: resources over `twoWeeks` or a `month`, grouped rows,
  background stretches, `newAction`; `TIMELINE_KEYS`. 300 resources with 1,800 events over a month
  draw in about 33 ms in Chromium.
- Pure entry: `fillMessage`, `messageMoment`, `COMMON_MESSAGE_MARKS`, `paymentBalance`,
  `overlappingPlaces`, `eventPlaceKey`.
- `/records`: `ImportWizard` takes `intro`, drawn above its steps.

### Fixed

- `CalendarBoard`: a move already handed on was sent again with the next one; an event on two
  resources moved the wrong copy, and both copies were marked when one clashed; a background event
  counted as a clash; the calendar's own words had no Turkish, so a keyboard move was not announced
  in it.
- Moving the service engine's parts here: a sample's or a company's failed read looked like "none";
  a first start was marked done when writing it failed, and a retry loaded the sample twice; an
  import read only a workbook's first sheet, even an empty one; a setting written elsewhere was
  overwritten; an Excel or file save that was refused without a sentence looked cancelled; a text's
  mark named like an object's own property was filled with code.

## [7.1.0] - 2026-12-20

### Added

- "WhatsApp'ı metinle aç", one standard for every program (ORTAK §13: the program sends nothing):
  main's channel `external:whatsapp` and `client.whatsapp.open({ phone, text })` open the chat of
  a Turkish mobile phone with a ready text, in WhatsApp's application when one is installed
  (`whatsapp://send`), otherwise at wa.me in the browser; the answer says which, or why not.
- `WhatsAppDialog` (`/program-react`): the ready texts that fit, the person's mobile phone, the
  message to change, "WhatsApp'ı aç" and "Metni kopyala"; without a mobile phone only the copy
  works and the passive button says why.
- `whatsAppNumber`, `whatsAppLinks`, `WHATSAPP_TEXT_MAX` (pure entry); `createWhatsAppHandlers`,
  `WHATSAPP_ERRORS`, `whatsAppSchema` (`/program`).
- A local build with `--handijit-app-data` opens no link: `recordOpenedLink` keeps it and a test
  reads it with `programOpenedLinks(app)` (`TEST_OPENED_LINKS_KEY`).

## [7.0.2] - 2026-12-20

### Fixed

- Settings list on the white light page (`@handijitcom/ui` 4.14.0, TASARIM §7): a hovered section
  takes the inset ground and the chosen section keeps a `border` hairline beside its shadow; both
  stood off the page by the surface's white alone, so hover showed nothing on a white page.

### Changed

- `@handijitcom/ui` peer and dev range `^4.14.0` (the light page is white).

## [7.0.1] - 2026-12-20

### Fixed

- `SettingsPage`: one primary per view (TASARIM §6). A section's Kaydet is the primary only while
  the section has changes; a program with several saving sections showed two or three primary
  Kaydet at once.
- `SettingsPage`: the sticky Kaydet sits on the cards' pane edge. A sticky box keeps off its
  scroller's padding, so it stood 24px above the edge with the card showing under it.

## [7.0.0] - 2026-12-19

The license-key model (D43, owner, 19 Dec 2026): a program has no trial, no subscription, no
add-ons and no browser sign-in; the owner enters a license key once and a license that is not in
force leaves the program read-only. README "Migrating to 7.0".

### Breaking

- **`startProgram` takes `license`** (`@handijitcom/license/main`'s `createLicense`, or
  `createLocalLicense` for the build target `test`) instead of `trial`, `auth` and
  `subscription`: it registers the license's channels (`registerLicenseIpc`) before the window and
  calls `license.start()` once the window is on screen. A channel of `writeChannels` is refused
  with the license's `READ_ONLY` (its message, fields and details) while `license.isWritable()` is
  false; reads, reports, backups and exports stay open. `createProgramGuard({ license, writes })`
  answers synchronously (`check(channel)`); `GuardLicense` is `Pick<License, "isWritable" |
"require">`. `Program` no longer has `subscription` or `auth`.
- **The preload** exposes the program's, the updater's and the license's channels
  (`withLicenseChannels`); the session's `auth:*` channels are gone.
- **`ProgramFrame`** draws `LicenseGate` (the activation screen, with the program's name and logo)
  and `LicenseBanner` (the last 14 days, or why the program is read-only), and gives every
  `WriteButton` the license's read-only notice (`readOnlyNoticeOf`). `subscribeRoute` and
  `addonKeys` are removed, and the frame adds no Eklentiler item.
- Peers: `@handijitcom/license` ^1.0.0 replaces `@handijitcom/subscription`;
  `@handijitcom/engine-kit` ^2.0.0; `@handijitcom/electron` ^1.12.0 or ^2.0.0.

### Added

- **Ayarlar > Lisans**: `LicenseSettingsSection` (`@handijitcom/license`'s `LicenseSettings`,
  embedded) and `LICENSE_SECTION` (`/program-react`).

### Removed

- The trial and the subscription: `TrialNotice`, `LimitNotice`, `SubscriptionSettings`,
  `SUBSCRIPTION_SECTION`, `TrialUsageLine`, `ProgramTrialLine`, `ProgramClient.trial`, the
  channel `program:trial`, `DEFAULT_LABELS.limits` and `templates.trial`, the `.hd-trial` styles,
  `UserErrorCode`'s `NOT_ENTITLED` and `LIMIT_REACHED`.
- Add-ons: `ADDONS_VIEW`, `AppShell`'s `onOpenAddons`, `DEFAULT_LABELS.shell.addons`,
  `ProgramInfo.addons`, and the add-on restart (`program:restart`, `ProgramClient.restart`).
- The browser sign-in and the way back from handijit.com: `programSchemeOf`,
  `PROGRAM_LINK_EVENTS`, `startApp`'s `deepLink` from `startProgram`, `ProgramInfo.canRememberSignIn`
  and the key-store notice.
- `SettingsTargetProvider`, `useSettingsTarget`, `SettingsTarget`: a settings section was asked
  for only by "Abone ol".

### Migration for programs

1. main: `const license = target.license === "handijit" ? createLicense({ product, appVersion:
app.getVersion() }) : createLocalLicense({ product })`; `startProgram({ …, license })`; delete
   the `trial`, `auth` and `subscription` options and the trial usage channel of the data process.
2. Ayarlar: replace the Abonelik section with
   `{ id: LICENSE_SECTION, label: "Lisans", content: <LicenseSettingsSection /> }`.
3. `ProgramFrame`: drop `subscribeRoute` and `addonKeys`; nothing else changes.
4. Engines and sectors: drop `trialCounters`, `trialCounter`, `isAddonEnabled` and add-on items
   (engine-kit 2.0).
5. `package.json`: `@handijitcom/license` ^1.0.0 instead of `@handijitcom/subscription`;
   `handijitProgram.smoke.activation` names the activation screen's texts (electron 2.0).

## [6.0.1] - 2026-12-18

### Fixed

- **A new form showed a preset reference's id** ("01a28ac5-…", qa `text.id-code`, oto-servis
  "Randevu ver") until a search named it. A reference picker never shows an id now: until its name
  is known it says "Yükleniyor…" (`form.nameLoading`). `RecordForm` and `RecordFormDialog` read the
  names of the references they start with (`initial` and the current values, `ref` and `ref-list`)
  through the new `refLabels` prop (the function `RecordScreen` takes; `RecordScreen` passes its
  own to its form), and a `<field>__display` given with the starting values is used as it is.
  `RecordFormDialog` now names a `ref-list` field's chips too.

## [6.0.0] - 2026-12-18

The owner's feedback of 18 Dec 2026 (S1–S5) for every program. README "Migrating to 6.0".

### Breaking

- **Back on every screen (S1).** `AppShell` draws Back at the start of the top bar: the previous
  entry of the history, disabled on its first screen, `data-qa-back="history"` (qa 3.8's
  `nav.*` rules). `Page`'s `hasBack` is removed; outside a shell `Page` draws Back itself. The
  record crumb has no arrow: its list's name is a link (`hd-shell-bar__crumb-link`).
- **Enter (S2).** `Wizard`: Enter in a one-line field goes on (finishes on the last step); a
  refused step focuses its first invalid field. `SettingsPage`: Enter in a dirty section's one-line
  field saves it (⌘↵ anywhere in it).

### Added

- **The way back from handijit.com (S3).** `startProgram` registers `handijit-<slug>://`, brings the
  window to the front and refreshes the licence on `PROGRAM_LINK_EVENTS`; the sign-in's done page
  returns there (electron 1.12 `returnUrl`). `programSchemeOf`.
- **`PhotoDropZone`, `PHOTO_TAGS`, `PhotoItem` (S5)**: several photos in one drop, thumbnails, an
  optional tag chip each (Ön, Arka, Sol, Sağ, İç, Hasar); labels `photos`.

### Changed

- **"Abone ol" the whole trial (S4).** `TrialNotice` keeps it while a purchase is awaited, the
  awaited note and "Vazgeç" beside it.
- Requires `@handijitcom/ui` 4.8, `@handijitcom/electron` 1.12, `@handijitcom/subscription` 2.4.

## [5.1.0] - 2026-12-17

A production program showed no window at start, only the macOS keychain prompt ("… Safe Storage"):
`startProgram` awaited the session and the subscription, which read the key store, before the
window.

### Fixed

- **`startProgram`** opens the window first and reaches the key store only once it is on screen
  (`@handijitcom/electron` 1.10's `afterWindow`): the key store's check, the session's `attach` and
  the subscription's `start`. The subscription's "checking" cover shows while a prompt waits.

### Added

- **`program:info`'s `canRememberSignIn`**: false when the operating system's key store is
  unavailable or its access was denied. **`ProgramFrame`** then shows a calm strip: "Oturumunuz bu
  bilgisayarda hatırlanamıyor…"; the program goes on working.

### Changed

- The `@handijitcom/electron` peer is `^1.10.0`.

## [5.0.1] - 2026-12-17

### Fixed

- The calendar board's period title ("17 Aralık 2026") sits in the list's card but was drawn at
  the page-heading size (`h3`, 22 px). It is a card title now (`title-4`, 18 px, TASARIM §6), as
  qa 3.6's `layout.card-heading` checks.

## [5.0.0] - 2026-12-16

D41 (program-docs 77cd9fd): the account, the trial, the browser round trips and Eklentiler as a
main menu item.

### Changed (breaking)

- Peer `@handijitcom/subscription` ^2.0.0 (the account-based trial, `sign-in-required`).
- `ProgramFrame`'s `items` is required.
- Size budget of `program-react.mjs` 6.4 kB gzip (Eklentiler and the sign-in).
- `ProgramFrame` adds **Eklentiler** after the program's `items` in every program and draws the
  subscription's shared `AddonsScreen` at the view `ADDONS_VIEW` (`"eklentiler"`); a program's
  route must not use that view. New prop `addonKeys` (the screen's provider keys).
- The trial's "Abone ol" opens handijit.com's subscription page of the program in the browser
  (`subscriptionClient.manage()`, awaited until the subscription arrives) and still shows the
  subscribe screen (`subscribeRoute`, else Ayarlar > Abonelik). Without a subscribe screen the
  box is the same; `TrialStatus` is no longer drawn by the frame.
- The subscription's gate asks for the sign-in in the browser (`auth:sign-in`) while nobody is
  signed in.

## [4.5.1] - 2026-12-16

### Fixed

- **The logo's preview touched its buttons (R3).** In `CompanyLogoField` the preview and
  "Değiştir / Kaldır" were 8 px apart; they are one rhythm apart (`--app-rhythm`), the label with
  its line or preview kept together. A guard holds the field's gap to the rhythm.

## [4.5.0] - 2026-12-16

### Added

- A guided tour's step may carry `open`: the element the tour clicks, once the step's route is
  up, to reach a record's page as the user would (a list's first row). A record's id is the
  user's data, so a tour cannot name its route. Looked for until `TOUR_OPEN_WAIT_MS` (2.5 s);
  an empty list clicks nothing and the step counts as missing.

## [4.4.1] - 2026-12-16

### Fixed

- A tour in Yardım carries its name apart from its summary (`data-qa-tour-title`), so
  `@handijitcom/qa` names its findings by the tour's name alone.

## [4.4.0] - 2026-12-16

Two owner decisions of 16 Dec 2026 (ORTAK D30 "Firma logosu"; TASARIM §11 "Rehber turları").

### Added

- **The company logo, printed only.** `CompanyLogoField`: Ayarlar › Firma's "Logo" with "Logo
  yükle", its preview, "Değiştir" and "Kaldır"; PNG, JPG or SVG. `prepareLogo` makes the file
  ready before it is kept: a raster trimmed of its white and see-through margins, kept as PNG
  (transparency kept), its long side at most 1200 px (`LOGO_MAX_SIDE`); an SVG given the view box
  of what it draws so it scales with its ratio (one that could run or reach out is refused).
  `contentBox`, `fittedSize` and `svgWithViewBox` are its parts. `CompanyLogoSettings`
  (program-react) wires it to engine-kit 1.10's `COMPANY_CHANNELS.logo` and `saveLogo`; a document
  takes the logo from engine-kit's `companyLogoUrl`, and document-theme 1.6 fits any shape.
- **Guided tours.** `GuidedTour` (`{ id, title, summary?, steps }`), each step ui's `TourStep`
  (with `animation: <TourMotion …/>`) and an optional `route` that brings its screen up first
  (`tourSteps`, `GuidedTourRunner`). `ProgramFrame`'s `tours` are listed first in Yardım
  ("Rehber turları"; `HelpPanel`'s `tours` and `onStartTour`); the first start offers the general
  tour once (`offerTour`, default the first; `TourOffer`, the mark `TOUR_OFFER_SEEN`).
- Requires `@handijitcom/ui` ^4.7.0 and `@handijitcom/engine-kit` ^1.10.0.

## [4.3.3] - 2026-12-16

### Fixed

- **Bugün's fifth tile broke the row.** A cari program has five tiles (UX.md item 8 adds
  "Ödenmemiş alacaklar"); at 1280 they wrapped unevenly and a long label pushed its count down.
  The tiles stand in one row, equal in width and height, and the counts and their links line up
  across the row whichever label wraps. Below 1100px they wrap to rows as before.

## [4.3.2] - 2026-12-15

### Fixed

- **A Bugün row's cut line had no tooltip, and its references ran into the line.** The line
  (references and `meta`) carries its whole text as `title`, and " · " stands between them as
  text ("Volkswagen Passat · Osman Kurt"), not a drawn mark the cut text and the tooltip lose.

## [4.3.1] - 2026-12-15

### Fixed

- **A job walked across the plan was booked to every usta it passed.** `CalendarBoard` shows a
  move at once and hands it on once it rests (800 ms), the last place of each event only; a board
  that goes away hands its moves on first. (A drop into the wrong column of a wide week is ui
  4.5.2's fix.)
- **Bugün's rows could not link their customer and vehicle (R5).** A `HomePage` row takes
  `references` (`{ label, onOpen }`), drawn as links before its line; the title still opens the
  row's own record.

## [4.3.0] - 2026-12-15

The owner's rule (15 Dec 2026, "is bakiye debt?"): a balance is never a bare signed number.

### Added

- `formatBalance(kurus)`: "1.200,00 TL borçlu", "50,00 TL alacaklı" or "—".

### Changed

- The account state reads "1.200,00 TL borçlu" / "50,00 TL alacaklı" (was "Borcu: …" /
  "Alacaklı: …"); a closed account stays "Hesabı kapalı".
- `StatementTable`'s running column is "Kalan borç" (was "Bakiye") and reads borçlu / alacaklı /
  —; `CustomerSideCard`'s "Güncel borç" too (it showed 0,00 TL for a customer in credit).
- `templates.account`: `owes` and `inCredit` give the new wording, `settled` ("—") is new,
  `balance` is "Kalan borç".

## [4.2.0] - 2026-12-15

The cari kart (the owner's cari decision, 15 Dec 2026; UX.md item 8, ux/oto-servis.md §1.2), by
the order rules R1–R5. Amounts are kuruş integers, dates ISO days; the program computes them.

### Added

- `useAccountStatus(balance)` for a `RecordPage` `status` and `AccountState` (the state line, its
  due date, the debt's split): "Borcu: X TL" red when overdue and amber when due later,
  "Alacaklı: X TL", or green "Hesabı kapalı".
- `StatementTable`: the account statement as one card (R2): the date range, a visible "Hesap
  dökümünü yazdır" (R4) and "Excel'e aktar" above; Tarih, Belge (a link, R5), Borç, Ödenen,
  Bakiye; a row opens its document.
- `CollectDialog`: "Tahsil et" in one 480 dialog: the amount (the debt offered, a part may be
  paid) and Nakit / Kart / Havale; a failure stays in the dialog.
- `CustomerSideCard`: the customer beside a record of theirs: the name a link, the phone, the
  current debt in the state's colour, the record's other references as links, "Müşteriye git"
  and a secondary "Tahsil et".
- `templates.account` labels.
- Requires `@handijitcom/ui` ^4.5.1 (`RecordLink`).

### Changed

- `RecordPage`'s `back` is documented as the way to the named list: with every reference a link
  (R5) a record opens from anywhere, so the crumb "Müşteriler" opens the customers, not the screen
  before (the reference's customer page went back to an order).

## [4.1.2] - 2026-12-15

### Fixed

- **No card in a card in a list (R2, from the engine's move to 4.1).** `ListPage`'s body is the
  list's card but did not tell what it holds: a `CalendarBoard` there drew a second card. The body
  now marks its content as in a card (`CardScope`), and a board in it (a calendar, a kanban, a
  flat card) keeps the card padding instead of touching the edge; a table still runs edge to edge.

## [4.1.1] - 2026-12-15

### Fixed

- **One content width with classic scrollbars (R1).** On Windows and on a CI runner a long screen
  (Bugün, a full list) was 15px narrower than a short one. The shell's scrolling pane keeps the
  scrollbar's room on every screen (`scrollbar-gutter: stable`); ui's own pane, which never
  scrolls under it, gives up its room.

## [4.1.0] - 2026-12-15

The owner's UI order rules (TASARIM §6 R1–R4, 15 Dec 2026), from the oto-servis screens.

### Added

- `ContentCard` and `TableCard` (R2, R3): a page's card, and a table with its toolbar
  ("Kalem ekle") and its totals as one card. On its own a table card is the table's frame (the
  table edge to edge, the toolbar and totals in bands); inside a card both are flat, their parts
  one rhythm apart. `CardScope` and `useInCard` tell a part it is already in a card.
- `RecordTab.frame` (`"card"` default, `"cards"`) and `RecordPage.secondaryActions` (R4).
- `--app-rhythm` (ui's `--hd-space-4`) and `--app-card-padding`: the one rhythm between
  blocks and the one card padding.

### Changed

- **Nothing stands bare on the page ground (R2).** A record's tab content sits in a card (the
  invoice's and the work order's "Özet" drew Müşteri, Tarih, Not and the totals on the grey
  ground); the side summary flattens what is in it. A list's body is always its card, so an
  empty state is no longer on the ground. A report group is a card with its name inside. The
  calendar board's bar and calendar are one card.
- **One rhythm (R3).** Every stack of a page's blocks (the templates, the record's layout and
  main column, reports, Bugün's columns, settings, the wizard, the calendar board) takes its gap
  from `--app-rhythm`; the list (18px), reports (22px) and the page (24px) had their own.
- **Print is in sight (R4).** `RecordPage` passes its actions to ui 4.4's `NextStepBar`, which
  draws a print action as a visible button beside the next step; `ListPage` draws a print action
  of `moreActions` beside ⋯.
- A record of one tab draws no tab strip (TASARIM §3: 2–7 tabs); its content follows the head
  card. The list's search keeps its place at the row's right end also when many tabs push it to
  a line of its own, and is wide enough for its hint (it was cut: "İş emri no, plaka, müşteri ya
  da").
- Requires `@handijitcom/ui` ^4.4.0.

## [4.0.1] - 2026-12-15

### Fixed

- One content width (owner, 15 Dec 2026): the wizard kept an 820px centred column and help a
  64rem one, so "Araç kabul" was narrower than "Bugün". Every page in the shell now fills the
  content pane alike; a guard test refuses a page-level width limit.

## [4.0.0] - 2026-12-15

Owner's decision (15 Dec 2026): no feature switches and no menu limit. See "Migrating to 4.0"
in the README.

### Removed

- The feature switches: `SettingsPage`'s `features` prop and its "Özellikler" card,
  `FEATURES_SECTION`, `FeatureToggle`; `startProgram`'s `defaultFeatures`, main's
  `program:features` / `program:set-feature` channels and their store, `featuresSchema`,
  `ProgramClient.features`; `useFeatures`; `ProgramFrame`'s `defaultFeatures` and
  `enabledFeatures`; `AppShell`'s `enabledFeatures` and the items' `feature`. A program has a
  module (it is in its items and screens) or it does not; that is decided at build time.
- The menu limit: `ShellMenu` and `SHELL_MENU_LIMIT`. `AppShell`'s `items` takes any number of
  items; when they do not fit, the list scrolls inside the sidebar while Ayarlar, Yardım and the
  trial box stay pinned, and the window never scrolls.

### Added

- Guard tests: no feature channel in main or the client, no Özellikler or switch in
  `SettingsPage`, no `feature` on a menu item, a 20-item menu drawn whole with Ayarlar and Yardım
  apart in the sidebar's foot.

## [3.1.4] - 2026-12-15

### Fixed

- A settings card chosen before the cards above it had loaded (Özellikler, Firma filled in
  after the scroll) was pushed down the pane, half off screen. The chosen card stays pinned in
  view while the cards grow, until the user scrolls, types or clicks in the pane, or 1.5 s pass.

## [3.1.3] - 2026-12-15

### Fixed

- `SettingsPage` opened on a section other than the first (a route, "Abone ol" → Abonelik, a
  program that draws the page anew per section) only marked it in the list; the cards' pane
  still showed the first card. The page now brings the chosen card into view when it opens.

## [3.1.2] - 2026-12-15

### Fixed

- A new installation showed "Yenilikler" right after its first start: the first start's mark
  opened the program before this version's news was marked read. `ProgramFrame`'s first-run
  gate now marks the news first and opens the program on its own mark, when both are kept.

## [3.1.1] - 2026-12-15

### Fixed

- **The first start showed no more** in a program that decided it by "no company yet": since
  3.0 `startProgram` sets the company up before the first window. `ProgramFrame({ firstRun })`
  now holds the one decision: the first start is drawn instead of the program until it is done
  or skipped, once per installation (the mark `FIRST_RUN_SEEN`, kept by main); `done` also marks
  this version's news as read. Nothing is drawn while the marks load.

## [3.1.0] - 2026-12-15

From the oto-servis pilot (the owner's report).

### Added

- **Ayarlar > Abonelik in every program**: `SubscriptionSettings` (`/program-react`, as
  `BackupSettings`): the licence's state, the plans with their prices and their purchase, the
  renewal (`@handijitcom/subscription`'s status embedded in the section's card, peer `^1.4.0`),
  and during a trial each counter's use. Give it as the section `SUBSCRIPTION_SECTION`
  (`"subscription"`) of `SettingsPage`.
- `SettingsTargetProvider`, `useSettingsTarget` (`/react`): a settings section asked for from
  elsewhere; `SettingsPage` opens it once.

### Changed

- **The trial's "Abone ol" opens Ayarlar at Abonelik** by default (`ProgramFrame`'s `settings`
  item, then `SUBSCRIPTION_SECTION`); `subscribeRoute` still overrides it. It went to whatever
  screen a program had named, which had no subscription on it.

### Fixed

- The screen and the settings page fill ui's content pane (`height: 100%`) instead of the
  window's height minus the top bar, which left out the bar's border: with ui 4.3.2 (the shell
  is the window, only its pane scrolls) no program scrolls as a whole any more.

## [3.0.0] - 2026-12-15

A program's React gets its own entry, so `/react` draws without a program. Major: the names
below moved; nothing else changed.

### Breaking

- **`@handijitcom/app-kit/program-react`** (new) holds `ProgramFrame`, `BackupSettings`,
  `useLoad`, `LOAD_FAILED`, `useFeatures`, `useSeen`, `useProgramClient`, `useDocumentActions`
  and the types `ProgramFrameProps`, `ProgramState`, `Load`, `DocumentActions`; `/react` no
  longer exports them. `/react` and `/records` import neither `@handijitcom/electron`, nor
  `@handijitcom/subscription`, nor `@handijitcom/program-identity`: a domain's screens or a web
  panel install app-kit without them. Migration: one import line ("Migrating to 3.0").

### Added

- **The company in every program**: `startProgram` sets a new data file up as the registry's
  company (`core.company.ensure({ id, name })`, engine-kit 1.9) before the program's `setup` and
  the first window; the peer `@handijitcom/engine-kit` is `^1.9.0`.
- **`TrialNotice.pending`** (`{ onCancel }`): while a purchase is awaited the canvas box shows
  "Ödeme bekleniyor." (the full sentence as its tooltip) and "Vazgeç"; `ProgramFrame` uses it, so
  the sidebar keeps one look in every trial state (labels `templates.trial.pending`,
  `pendingHint`, `cancel`).
- **`trial.rules` may be a function of the data client** (`(data) => rules`): a rule that reads
  the file no longer needs a binding through `setup`.
- The smoke test installs the peers at the lockfile's exact versions (`@handijitcom/config`'s
  `handijit-smoke-install`).
- Guards: eslint and dependency-cruiser (`react-no-program-peers`) refuse those packages and
  `/program-react` in `lib/react` and `lib/records`; verify-build checks each entry's imports; the
  smoke test loads `/react` and `/records` from a tarball installed without them, then
  `/program-react` with them.

## [2.4.3] - 2026-12-15

A real user's bug from the oto-servis pilot.

### Fixed

- **Turning on one optional feature on a fresh install switched the default ones off** (and kept
  them off): main built the switch on a stored list that was still empty while the page showed
  `ProgramFrame.defaultFeatures`. Main now holds the one list of defaults,
  `startProgram({ defaultFeatures })`: `program:features` answers the features in force (the
  stored switches, else the defaults) and a switch builds on them; turning a default off is
  kept.

### Deprecated

- `ProgramFrame.defaultFeatures`: give the defaults to `startProgram`. The prop only stands in
  while main answers none (a program's main on an older app-kit).

## [2.4.2] - 2026-12-15

From the oto-servis pilot's screenshots.

### Fixed

- **`Wizard`'s step names were cut short** at 1280px ("Şikâyet ve kabul…"): a long name now
  wraps onto a second line; every word of every step stays on screen. (Measured at 1280 × 800
  with four long names.)
- The sidebar's selected item turning grey under the pointer is ui's (`AppShell`), fixed in
  `@handijitcom/ui` 4.3.1: take it with this release.

## [2.4.1] - 2026-12-15

From the oto-servis pilot's QA.

### Fixed

- Records' `ImportWizard`: "Dosya seç" opens the operating system's file dialog, so it carries
  `data-qa-native` as ui's `FileUpload` does; `@handijitcom/qa` no longer reports it as a button
  without effect.
- A settings section never holds a wizard (every section is a card with its own save, so a wizard
  adds a second primary): a development build warns when a `Wizard`, or `ImportWizard`, is drawn
  inside a `SettingsPage` section; the README's rules say so. A long flow gets its own page with
  one start button.

## [2.4.0] - 2026-12-15

A printout's preview with its own styles (oto-servis pilot). Additive; the peer
`@handijitcom/electron` is `^1.7.0`.

### Fixed

- **`DocumentPreview` showed a printout without its styles** and logged "Applying inline style
  violates … style-src 'self'": a `srcdoc` frame inherits the program window's policy. In a
  program the preview now frames main's one-time address (`hd-doc://preview/<token>`, electron
  1.7), served with the document's own policy (its inline styles, `data:` images and fonts, no
  script); the frame stays sandboxed without `allow-scripts`.

### Added

- Built-in channel `document:preview` (`{ html }` → `{ url }`), `client.documents.preview(html)`,
  `useDocumentActions().loadPreview` (the actions are now stable across renders),
  `DocumentPreview.loadPreview`, label `templates.document.previewFailed`. `startProgram` turns
  the window's previews on (`documentPreviews`).
- Without `loadPreview` (a web page) the document is written into the frame without its scripts
  and event attributes, its own policy first in it.

## [2.3.0] - 2026-12-15

The approved canvas wins (owner, 15 December), on `@handijitcom/ui` 4.1.

### Changed

- Peer `@handijitcom/ui` `^4.2.0`: the dark cobalt `#4d7dff` with dark text on it, the 44px record
  tabs, the 12px `--hd-radius-box`, a status tab's unknown count.
- `ListPage`: while the list loads or has failed its status tabs draw no count (never a false
  "0"); a tab's `count` may be `null` (not known yet).
- `AppShell`: the sidebar is always full, without its collapse toggle or its 64px icon rail (the
  canvas; a 1280px window fits it; the rail's foot overflowed). `isSidebarCollapsed` and `onSidebarCollapsedChange` are deprecated and ignored.
- The canvas's 12px inner boxes take `--hd-radius-box`: the trial box, the tip card, the wizard's
  step boxes, report cards, help topics and the help panel's support box (they were 10px).

## [2.2.0] - 2026-12-15

The error and loading states on demand for the design standard's check, and the canvas's trial
box in every program (template pilot). Additive.

### Added

- **Test faults** (TASARIM section 12: every state is photographed and checked): with the build
  target's test hooks and a test's data folder (`--handijit-app-data`), `startProgram` puts a
  fault board in front of the data channels. A test sets a channel to fail (the screen's error
  state) or hang (its loading state) with `setProgramTestFault(app, channel, "fail" | "hang" |
null)` through Playwright's main-process `evaluate`; nothing of it is reachable from a page and
  a production build never creates it. `createTestFaults`, `installTestFaults`, `TestFaults`
  (`/program`); `setProgramTestFault`, `TEST_FAULTS_KEY`, `TestFault`, `MainEvaluator` (pure).

### Changed

- `ProgramFrame`'s sidebar foot is the canvas's `TrialNotice` ("Deneme sürümü: 6 gün kaldı",
  "Abone ol" to `subscribeRoute`) during a trial; a purchase awaited, or no subscribe screen,
  keeps the subscription's own corner.

### Fixed

- `BackupSettings`: the switch, the second folder, the actions and the list have their distance,
  and the two buttons no longer touch.

## [2.1.0] - 2026-12-15

### Added

- `KanbanColumn.emptyText`: what an empty column says in the board's word ("Bu aşamada iş yok").
- `CalendarBoard`: "Bugün" waits while today's range is on screen and says why ("Bugün
  gösteriliyor", `calendar.todayShown`); it changed nothing there before.

### Fixed

- **One rule for the page's name** (the canvas, every artboard), now tested on every template: the
  name is in the top bar only where the bar has no search (`SettingsPage`, `ReportsList`,
  `Wizard`); where the bar has the program's search (`HomePage`, `ListPage`) the name is the
  body's `h1` and only the primary goes to the bar; `RecordPage` puts its crumb before the search.
  A page has one `h1`. (2.0's entry said `HomePage` and `ListPage` give their title to the bar;
  they never did.)
- `Wizard`: the step count is in its step's colour (white on the current step's blue; it was the
  page's grey, unreadable), and the 1.x strip's right edge line is gone.
- `SettingsPage`: the page fills the screen and choosing a section scrolls only the cards' pane;
  the window no longer scrolls (the shell's sidebar slid away).
- `ReportsList`: a report's sentence is the small size under its name (it was larger).
- `FirstRun`: "Şimdilik geç" lines up with the sentence above it.

### Changed

- No default text uses a banned term (TASARIM §9): the empty column says "Bu aşamada kayıt yok"
  (was "Kart yok"), the board's keys and instructions say "Kayıt" (were "Kart"). A test runs
  `@handijitcom/qa`'s `scanText` with `DEFAULT_TERMS` over every default label, the record texts,
  ui's labels and every keyboard map, so no banned term ships again.

## [2.0.0] - 2026-12-15

The owner-approved application canvas (Temel, Main, Liste, Kayıt, Diyalog, Sihirbaz, Ayarlar,
Raporlar, İlk açılış, Koyu, Sidebar) on `@handijitcom/ui` 4.0. Major: the peer is ui `^4.0.0`, the
top bar is filled by the page, and the templates' layout and headings change.

### Breaking

- **Peer `@handijitcom/ui` `^4.0.0`** (status roles: `info`, `warning`, `success`, `danger`,
  `neutral`; see ui's "Migrating to 4.0"). `react-dom` `^19.0.0` is an optional peer (ui needs
  it already; `ShellBar` portals into the top bar). The peers that accept ui 4:
  `@handijitcom/electron` `^1.6.2`, `@handijitcom/subscription` `^1.2.1`,
  `@handijitcom/program-identity` `^2.0.1`.
- **The page fills the top bar** (`ShellBar`, new): inside `AppShell` a page puts its title
  (`h1`, Archivo 22/700), or a crumb ("← İş emirleri / IE-1042"), at the bar's start and its
  primary action at the bar's end. The program's search shows when no page title is there. The
  trail the shell built from the menu (`shell-trail`) is gone; `AppShell.title` is the fallback
  only. `useInShell()` tells a page whether it sits in a shell.
- **Templates**: `HomePage`, `ListPage`, `SettingsPage`, `ReportsList` and `Wizard` give their
  title and primary to the bar inside a shell (outside one, `HomePage`, `ListPage`,
  `SettingsPage` and `ReportsList` draw a 28/700 `h1` title row; the page title is `h1`, not
  `h2`). `RecordPage` puts `back` + `reference` in the crumb, and its head is ui's card
  `RecordHeader` with "Diğer işlemler" and `nextStepHint`; the tabs are large, and the side is a
  third of each tab.
- **SettingsPage**: every section is a card with its description and its own save, Özellikler
  first; the list at the left scrolls to a section; any dirty section guards leaving.
- **Wizard**: numbered step boxes above a centred 820px card; the foot holds Geri, "Sonraki adım:
  …" and İleri/Bitir. In a shell, the job and Vazgeç are in the bar; outside one the host names
  the job, and Vazgeç opens the foot. ui's `Steps` is no longer used.
- **Tones**: `KanbanBoard` column tones `"info" | "success" | "warning" | "danger"`
  (`ink` → `warning`).

### Added

- `ShellBar`, `useInShell`, `TrialNotice` (the sidebar's trial line: "Deneme sürümü: 6 gün
  kaldı", "Abone ol"); `AppShell.brand.company` (the company under the program's name).
- `HomePage`: a tile's `hint`, a row's `action` (default "Aç"), `aside`, `emptyNextUp: { text,
tip? }`. `ListPage`: `actions`, `footer: { count, hint? }` (table and footer in one card).
  `RecordPage`: `reference`, `nextStepHint`. `ReportEntry.icon`. ``SettingsPage` section `description``.
- `StartChecklist`: `title`, `note`, an item's `actionLabel`; `ContextualTip`: `title`, `action`
  (a dark card, "Anladım"); `HelpPanel`: `support`, "Bu ekranla ilgili".
- `RecordFormDialog.footerNote` (ui `FormDialog.footerNote`).

### Changed

- The canvas measures in `styles.css`: the page edge is ui's 32px content padding, the settings
  list 240px with the chosen section raised, report cards three to a row with icon tiles, the
  home rows with a 120px badge column.

## [1.11.0] - 2026-12-15

A program's own channels, its documents and the program hooks every screen needs (oto-servis
pilot). Additive.

### Added

- `startProgram({ extension })`: a program's or an engine's own main-side channels (printing
  through a window, files in dialogs, attachments, a signature) with their zod contract and
  handlers, merged into the app's; the handlers reach the data client, the window, `dialog`, the
  company's folders and the trial's guard (`ProgramExtension`, `ProgramExtensionContext`). Their
  writing channels go in `writeChannels`. `exposeProgramBridge(extra?)` bridges them
  (`ProgramBridgeExtra`).
- **Built-in document channels** in every program, what `DocumentPreview` calls: `document:print`
  (`{ html, title, widthMm?, heightMm? }` → `{ printed, error }`, the system's print dialog) and
  `document:save-pdf` (`{ html, fileName, title?, widthMm?, heightMm? }` → `{ fileName, error }`,
  the save dialog in Documents), at the document's page size in millimetres (A4 unless given: an
  80 mm receipt, a label), from a hidden, sandboxed, script-free window with its own CSP that
  cannot navigate; a cancel answers no error; open in read-only mode (ORTAK section 11).
  `createDocumentHandlers`, `DOCUMENT_WINDOW_OPTIONS`, `DOCUMENT_CSP`, `documentPrintSchema`,
  `documentPdfSchema`; `createProgramClient(…).documents`, `ProgramDocument`.
- **Program hooks** (`/react`, under `ProgramFrame`): `useDocumentActions()` → `{ onPrint,
onSavePdf }` for `DocumentPreview`; `useLoad(load, keys)` → `{ data, error, isLoading, reload }`
  (a refusal's sentence, never a technical text); `useFeatures()` → `{ enabled, isOn, set,
isLoading }`, the Özellikler switches kept by main per company (`program:features`,
  `program:set-feature`; `ProgramFrame.defaultFeatures`, and the menu follows them);
  `useSeen(key)` → `{ isSeen, markSeen }`, what the user has closed (a checklist, a tip, the
  news), kept by main (`program:seen`, `program:mark-seen`), not in the page; `useProgramClient()`.
- Pure: `createProgramClient(…).run` (a refusal thrown as `ProgramRefusalError { code, message,
fields }`), `fieldError(error, field)` for a form field, `.features`, `.seen`.

### Deprecated

- `ProgramFrame.enabledFeatures`: the switches are main's now (`useFeatures`,
  `defaultFeatures`); given, it still overrides them.

## [1.10.0] - 2026-12-15

Two patterns every engine needs. Additive.

### Added

- **`RecordFormDialog`** (`/records`): a record's form in ui's `FormDialog`, from its definition —
  the chosen `fields` in a `FormGrid` with the control and the span each kind takes (`spanOf`,
  `spans` to override), 480 or 640px by their count, problems under their fields (the checks,
  the definition's rules, main's refusal mapped back; an issue of a field not shown goes into the
  dialog's one sentence), `initial` values of a new record, the fields not shown kept on save, the
  question before typed changes are dropped.
- **`DocumentPreview`** (`/react`): "Belge önizleme" (TASARIM §3) — a doc-template
  `PrintableDocument` in a sandboxed frame in the 1040px dialog, with Yazdır, PDF kaydet and Kapat;
  `onPrint` / `onSavePdf` call main's `document:print` / `document:save-pdf` (the program
  client's `documents`, or `useDocumentActions()`), main's error sentence is shown as it is.
  `templates.document` words.

## [1.9.0] - 2026-12-15

A Han Dijit desktop program's start, bridge and frame, once for every program and engine
(STANDART_PLANI S4); `desktop-app-template` only calls them.

### Added

- **`/program` entry** (Electron's main process): `startProgram` (test data switch, development
  data folder, company registry, data process, session and subscription, trial guard in front of
  every page call with data refusals answered, backup with its automatic job, the program's jobs,
  backup at close, tray, updater, quit order), `createProgramBackup`, `createProgramGuard`,
  `createProgramHandlers`, `PROGRAM_CONTRACT`, `PROGRAM_IPC_CONTRACT`.
- **`/preload` entry**: `exposeProgramBridge`, `PROGRAM_BRIDGE_CHANNELS`.
- **`program.css`**: a program's one stylesheet (ui, app-kit, subscription, updater).
- React: **`ProgramFrame`** (update gate and banner, subscription gate, read-only strip, shell with
  the D35 logo, trial corner opening the subscribe screen, Yardım panel, theme from main) and
  **`BackupSettings`** (Ayarlar > Yedekleme).
- Pure: `PROGRAM_CHANNELS`, `createProgramClient`, `isProgramRefusal` and their types.

## [1.8.0] - 2026-12-15

The page templates of the Han Dijit design standard (TASARIM §2–§4, §11; STANDART_PLANI S2).
Additive; a 1.7 program changes nothing. Needs `@handijitcom/ui` 3.27.

### Added

- **`HomePage`** ("Bugün"): the day's one action, counted tiles that open filtered lists, the
  waiting work (ten rows and "Tümü"), the start checklist and a tip.
- **`ListPage`**: title and "Yeni …", counted status tabs, the search under them, "Süz" and ⋯, the
  table, an empty state that offers its action or "Süzgeci temizle".
- **`RecordPage`**: ui's `RecordHeader` with the stage bar and the `NextStepBar`, the tabs, a side
  summary.
- **`SettingsPage`**: sections, a sticky "Kaydet" per section (leaving with changes asks), the
  "Özellikler" section of optional features (`FEATURES_SECTION`, `FeatureToggle`).
- **`ReportsList`**: reports grouped by subject, a name and one sentence each.
- **First run and help** (from the archived `tour`): `StartChecklist`, `HelpPanel` (offline,
  searchable, the open screen's topics first; `HelpArticle`, `searchHelp`), `ContextualTip`,
  `WhatsNew` and `shouldShowWhatsNew`.
- **`AppShell`**: `items` (at most eight work items, `ShellMenu`, a ninth is a type error;
  `SHELL_MENU_LIMIT`), `settings` and `onOpenHelp` at the sidebar's foot (F1 opens help),
  `enabledFeatures` with `ShellNavItem.feature`.
- **`Wizard.isDirty`**: leaving with entered data asks first.
- `AppKitLabels.templates` (`TemplateLabels`), Turkish by default.
- **ui's words**: `AppKitProvider` gives `@handijitcom/ui` its Turkish labels (`APP_KIT_UI_LABELS`,
  `layerUiLabels`) under an outer `UiProvider`'s and its new `uiLabels` prop: a `FormDialog`'s
  "Vazgeç" is never blank under the kit.
- **The shell's title on a record page** reads "<list> / <record identity>" (`RecordPage` sets it).

### Changed

- **Settings' chosen section** is marked as the sidebar marks its item (cobalt fill and the 2px bar).
- **`Wizard`'s foot** follows the standard: sticky, Back at the left (not drawn on the first step),
  "Vazgeç" and the primary at the right, medium buttons; the primary waits while a step is checked.

### Fixed

- **A failure is one sentence**: `PatternState` (and every template and pattern on it) shows the
  screen's own error sentence alone, or the kit's when the screen gives none; the two were joined
  and a screen that wrote a whole sentence showed two.

### Deprecated

- `AppShell.groups`: use `items` (at most eight, one level). 2.0 removes the groups.

## [1.7.1] - 2026-12-14

### Fixed

- **A phone reads as people write it in the form too** ("0532 900 00 00"): `valuesOf` shows the
  kept E.164 value in that form and the save writes it back (`valuesToSave`), so a phone field
  reads the same in the list, the detail, a read-only field and the editable box; the box showed
  "+905329000000" (audit E23).
- **Money in one form**: an amount (`kurus`) and a unit price (`price4`) read "1.234,56 TL" in the
  list, a read-only field, a print and the bounds' sentences (a unit price keeps up to four
  decimals, "12,3456 TL"), as the engines' screens write money; a unit price read "3.400". Their
  boxes show at least two decimals and "TL" after the number.

## [1.7.0] - 2026-12-14

### Added

- `FirstRun` `logo`: the program's logo beside the welcome (its D35 tile), as the shell's sidebar
  shows it; decorative, the title names the program. A first start showed no logo at all (oto
  servis audit N33).

## [1.6.0] - 2026-12-14

### Added

- `RecordScreen` `revision`: a new value reads the list and the open record again, keeping the
  selection and the detail's tab. A program whose own action changed rows (a goods receipt, a
  payment) passes it instead of remounting the screen with a `key`, which put the detail back on
  its first tab (audit AK3).
- The list columns give way by the definition's `priority` (engine-kit 1.8): the highest first, a
  column without one stays. Without any priority the last column still goes first (audit AK4: a
  work order's state and total went before its type at 1280px).

### Fixed

- **A read-only field reads as text** under its label (an `<output>` the label names), "–" for
  none, instead of a box that refuses typing; the dates, numbers, choices and references read as
  in the list. "Bu alan program tarafından doldurulur." under every such field gave way to one
  sentence above an editable form's fields (`form.readOnly`, now "Kutu içinde olmayan değerleri
  program doldurur."). A switch, a `rows` table and a `ref-list` keep their read-only forms
  (audit AK2).
- An `integer` field whose `grouping` is false (engine-kit 1.8) is written as it is, in the form,
  the list, a print and its bounds' sentences: a model year reads "2019", not "2.019" (audit N06).
- `KanbanBoard`: columns scrolled out of view on a side cast an edge shadow there, as the table
  does (`.hd-kanban__frame--start` / `--end`); a board wider than the screen gave no sign that it
  went on (audit E12).

Needs `@handijitcom/ui` 3.24 (`ScaledInput.isGrouped`).

## [1.5.0] - 2026-12-14

### Added

- `DocumentEditor` (audit A02): `lockedNote`, lines locked while the document is not final (a
  completed work order still delivered or reopened): the lines read only, no line added or
  removed, the sentence over them, and every action left to its own `isDisabled`; `finalNote`, a
  final document's sentence in its type's words (default the texts' `document.final`);
  `headFields`, the head's labelled values laid out as its grid (`DocumentField`);
  `isLineMuted`, a line out of every total drawn muted; `addForm`, the form that adds a line,
  under the lines in place of the "Satır ekle" button; `DocumentTotal.isMuted`, a figure beside
  the total (what waits for approval, what was rejected). `header` is optional.
- `EditableGrid` `isRowMuted`.
- `RecordScreen` `canCreate` (default true): false for records the program opens itself (no
  "Yeni", no ⌘N, the empty list says `list.emptyNone`, a new text).

### Fixed

- `EditableGrid`: every row shares one set of tracks (each row a subgrid of the table), so a
  long cell widens its column instead of its own row; rows were drawn out of line.
- The document's notes stand apart (a gap between them) and its totals keep their height.
- A scrolling `Page`'s sections no longer shrink: a panel's footer was cut off.

## [1.4.0] - 2026-12-14

### Added

- `widenTrack(track, min, rootFontSize?)`: a grid track at least `min` px wide (a fixed track
  grows, a `minmax` minimum rises, a flexible track gets it as its minimum). `trackMinWidth` and
  `fitColumns` read `rem` tracks too (`rootFontSize`, default 16).

### Fixed

- **`VirtualTable` columns follow their content** (audit A03). Each column's minimum rises to what
  its header and its drawn cells need (a sortable header's arrow and the cell padding included, at
  most 320px), measured afresh for new rows and columns and kept while rows scroll by; a column
  gives way by that width. Before, a `rem` track counted as 0px, so no column gave way and the
  right-hand ones were cut at 1280px, and a fixed track cut its header while room was free.
- Columns that still do not fit scroll sideways: the header and the rows are as wide as the
  columns (their lines and the cursor run under every column), and an edge shadow on each side
  shows while columns are hidden there (`.hd-table__frame--start` / `--end`, ui's `DataTable`
  shade). Before, the rows stopped at the box and nothing told an overlay scrollbar's user that
  the table went on.
- A cut cell ends in an ellipsis: every cell's content sits in `.hd-table__content`.
- The record screen's and a child list's columns without a width start at `minmax(4rem, 1fr)`
  (was `8rem`): their content sets the width, so more columns fit.
- A reference picker (a `ref` or `ref-list` field, a `ref` filter) is named by its field's label
  (ui 3.23 `Combobox.label`), not by its placeholder ("Seçin"). Needs `@handijitcom/ui` 3.23.

## [1.3.0] - 2026-12-14

### Added

- `AppShell`'s `brand.logo`: the program's logo (program-identity's `ProgramLogo`, D35) before
  the name, drawn as it is (`.hd-app-shell__logo`, `aria-hidden`). Given, it takes the place of
  `brand.mark`, which stays the letters on the primary tile for a program without a logo.

## [1.2.0] - 2026-12-13

### Added

- **`ref-list` fields** (engine-kit 1.4) on the record screen: the form picks several records
  with main's search (each chosen one a chip with a remove button, read-only as names alone), a
  list column shows their names joined by commas (`useRefLabels` reads them like a `ref`'s), and
  a `ref` filter over a `ref-list` field takes several records (a record that has any of them).
  `RecordField` takes `displays`, the names of a `ref-list`'s ids.
- **`rows` fields** (engine-kit 1.7) as a small table editor: a cell per column with the control
  its kind takes (text, number, integer, boolean, date, time of day, choice), add and remove
  buttons (add off at `maxRows`, default 100), the focus on a new row's first cell; once the save
  finds the field wrong, each refused cell shows under itself a sentence naming its row and
  column. A list column, a comparison and a print show engine-kit's export text form
  (`Kabul | 20; Onarım | 80`).
- **`wall-time` fields** (engine-kit 1.4, the company's clock `YYYY-MM-DDTHH:MM`): ui's date and
  time input in the form, kept as typed (never moved through UTC), checked as a day and a time
  of day, shown as `13.12.2026 09:30`. Until now such a field fell through to the reference
  picker. engine-kit filters only a `date` field by a day range, so it has no filter.
- `fieldProblem` checks a `rows` field's row count and its cells; its fifth argument reads the
  columns' labels (the terms). `valuesToSave` keeps a `ref-list`'s distinct ids and every column
  of a `rows` field's rows (text trimmed, empty null, a boolean false).
- `RecordTexts`: `form.removeChoice`, `form.addRow`, `form.removeRow`, `form.rowActions`,
  `form.cellLabel`, `validation.rowsCell`, `validation.rowsTooMany`.

### Changed

- A list field opens as the empty list, and two forms compare lists and rows by their content.
- `build/records.mjs`'s gzip budget is 33.5 kB (was 26.5 kB) and `build/records.css`'s 1.05 kB
  (was 0.9 kB): the new editors add about 4.6 kB and 0.2 kB.

## [1.1.0] - 2026-12-13

### Added

- **`createRecordClient(definition, invoke)`** (`/records`): engine-kit's `RecordClient` over a
  record's channels (ORTAK §10: `<channel>:list`, `get`, `save`, `remove`, `restore` and what the
  definition declares, `party.account:save` too), typed by the definition. Each method invokes
  its channel with its input as it is; a thrown failure rejects as a `ServiceError` in its IPC
  shape (`{ name, code, message, fields, details }`, rebuilt when it crossed as plain data), a
  fault as it is; an action the record does not declare rejects as `UNKNOWN_METHOD` with nothing
  sent. Type `RecordInvoke`.

### Changed

- **`RecordScreen` takes main's `invoke` instead of a client**: given `invoke`, it makes its
  client over the definition's channels itself (`createRecordClient`), so an engine passes only
  the definition and the invoker. A `client` of the program's own is still taken and wins; with
  neither the screen throws a `TypeError`.

## [1.0.0] - 2026-12-12

The archived `@handijit/app-kit` 0.5.0 (with its unreleased record screen) rebuilt as
`@handijitcom/app-kit` on the `@handijitcom` packages and `@handijitcom/ui` 3. The surface is
0.5.0's except the changes below; on 801,057 seeded random calls of the pure, main and record
functions against the archive's build, every difference is one listed here.

### Added

- The record screen covers engine-kit 1.0's whole definition: a `document` whose `final` field
  has a value is read-only with why and never deleted (`RECORD_TEXTS.form.finalNotice`,
  `remove.final`); the definition's `children` are tabs of the detail (`childRecords`,
  `onOpenChild`, `onCreateChild`; `RECORD_TEXTS.children`), listed through the child's `ref`
  filter on `via`; its `permissions` are obeyed through `can` (no `read`: the screen says so and
  asks nothing, `RECORD_TEXTS.list.noAccess`; no `write`: no new, save, import or bulk change; no
  `remove`: no delete or bring-back).
- `SHELL_KEYS`: the shell's keys for the program's keyboard map and conflict check.
- `AppShell`: `onOpenAddons` (the sidebar's "Eklentiler" entry to `@handijitcom/subscription`'s
  Add-ons screen; the screen is not the shell's), `isSidebarCollapsed` and
  `onSidebarCollapsedChange` (ui's collapsible sidebar, controlled), a section's `badge`.
- `ReadOnlyBanner`'s `actions`: the license package's buttons at the strip's end.
- `DEFAULT_LABELS.shell`: `addons`, `skipToContent`, `openNavigation`, `collapse`, `expand`,
  `badge`, handed to ui's `AppShell`.
- `AnyRecordDefinition` and the `DataPage` alias are exported again (the 0.5.0 barrels had lost
  them).
- `scripts/verify-build.mjs` fails on a `--hd-*` token `@handijitcom/ui/design` does not have and
  on any colour of the stylesheets' own (ORTAK §15).

### Changed

- Shortcuts, as the engines' shell asks: Ctrl+K (⌘K on a Mac) focuses `GlobalSearch` (with `/`
  outside a field); the command palette moves to Ctrl+Shift+P (⇧⌘P: `useCommandPalette`'s
  `paletteProps.hotkey`, `AppShell`'s button); ⌘F is no longer the search box's, so the record
  list keeps its own.
- The import wizard takes engine-kit's `recordImportFields` instead of a copy: the import key is
  no longer required (a row without it is new), a code with a sequence is never required, a
  field's `help` is its hint, `specName` is no header alias.
- Name `@handijit/app-kit` → `@handijitcom/app-kit`. Peers: `@handijitcom/data` ^2,
  `@handijitcom/date` ^1 (days and time zones, formerly `@handijit/tr`'s), `@handijitcom/decimal` ^1,
  `@handijitcom/engine-kit` ^1 (the record types and `recordImportFields`), `@handijitcom/tr` ^1.1, `@handijitcom/tr-codes` ^1,
  `@handijitcom/ui` ^3.20 (its design tokens replace `@handijit/design`), `react` ^19,
  `react-bootstrap-icons` ≥ 1.11.
- `AppShell` renders ui's `AppShell` and `AppShellNav` (sidebar collapsing to icons, drawer below
  the tablet width, skip link, `aria-current`) instead of a sidebar of its own; sections are links
  whose click and middle click move the program's stack. The notices are inset by ui's
  `--app-sidebar-width`. ⌘1–9, Alt+←, ⌘[, the program's keys, the command button (ui's `Button`
  and `Kbd`), the banner, the title-bar drag areas and the footer clearance stay.
- ui 3's palette: `KanbanCard.tone` is `info` · `ink` · `danger`; the kanban's over-limit badge is
  `ink`; `ReturnEntry`'s done and skipped badges are `info` and `ink`; the current company's badge
  is `info`; the stylesheets read `--hd-border-strong`, `--hd-text`, `--hd-info-*` and
  `--hd-primary` / `--hd-on-primary` where they read the removed `warning`, `success` and `band`
  tokens.
- `ReadOnlyNotice` is `{ message, tooltip }` and `ReadOnlyBanner` a generic strip (`notice`,
  `actions`); `DEFAULT_LABELS.readOnly` is `{ label }`.
- `formatMoney` and `parseKurus` call `@handijitcom/tr`'s `formatLira` / `parseLira`; record
  fields check phones, IBANs, VKN and TCKN with its `normalizePhone`, `isIban`, `isVkn`, `isTckn`;
  a phone reads "0532 123 45 67" (formerly "0 (532) 123 45 67"). The keyboard map's search folds
  with `foldTurkish`, record terms lower-case with `toLowerTr`.
- `parseKurus` keeps the data contract's grammar ahead of tr: "0.250" is 0,25 TL, while
  `@handijitcom/tr` 1.1's `parseLira` reads 250 TL; tr reads only an amount with its sign or "TL".
- Error messages of an unknown time zone or a time outside 0001–9999 name
  `instantToZonedTime` (`@handijitcom/date`) instead of tr's `formatDate`.
- The record screen follows engine-kit 1.0: no sorting by a `ref` column (main refuses it), the
  list print only for `print.list: true`, several rows deleted through `bulk-remove` only for
  `bulk.remove: true` (one by one otherwise).
- Folders of the patterns are English (`list-detail`, `editable-grid`, `dashboard`, `wizard`,
  `calendar`, `kanban`, `sales-register`, `document-editor`, `return-entry`, `comparison`).
- Tests: Vitest in node and jsdom only, 100 % in all four metrics, axe in both themes.

### Removed

- `licenseFactsOf`, `readOnlyNotice`, `isWritable`, `isDeciding`, `LicenseFacts`,
  `LicenseStatus`, `SubscriptionStateLike`, `UnavailableReason`, `ReadOnlyAction` and the license
  sentences of the labels: the license decision belongs to `@handijitcom/subscription` (D16).
  `ReadOnlyBanner`'s purchase, sign-in, device and retry props go with them.
- `CallerCard`, `useCallerCard`, `callerNumberOf`, `CallerCall`, `CallerCardOptions`,
  `CallerCardProps`, `CallerEvent`, `CallerMatch`, `labels.caller`: no caller-ID device in this
  version (service engine, Ek A).
- `SyncScreen`, `SyncScreenProps`, `SyncStatus`, `SyncConflict`, `labels.sync`: no local network
  and no sync (D18).
- `KanbanBoard`'s `mode="tv"` and `updatedAt`, `labels.kanban.updatedAt`: the workshop board's TV
  mode (Ek A).
- `AppShell`'s `sidebarWidth`: ui's shell sizes the sidebar.
- `PASSWORD_REQUIRED` and `WRONG_PASSWORD` as user-facing data codes: no backup password (D32).
- The Playwright browser test (`e2e/`), the `program-tools` contract gate (D10), the vendored
  siblings and the dependency-scanning test; the archive's unreleased, unexported drafts
  (`plan` and `istasyon` patterns, a tree view, manual entry, long press, a records app and
  bridge, a main-process program shell, duplicate draft modules) were not carried over.

### Fixed

- `matchesShortcut` matched ⌘⇧Z (redo) to "Mod+Z": `UndoButton` undid one more step; a letter's
  Shift must now match.
- `shiftRange("month", …)` moved the years 0–99 into the 1900s.
- `redact` left an Authorization header's bearer or basic credential readable.
- `messageOf` showed the raw IPC text of a `HANDLER_FAILED` with an empty detail.
- `isUserFacing` and `userMessageOf` read a code from the code table's prototype (`toString`).
- The scheduler did not start when the store's `load` threw at once, rejected `runNow` when
  `save` threw at once, stopped at a damaged last-run time in the store, and called a run of a
  `catchUp: false` job a catch-up with every time since its last run.
- `GlobalSearch` took its keys from a screen that had handled them (the record list's ⌘F) and
  from an open dialog.
- `useCommandPalette` reopened a palette a block had closed, with the words typed before.
- `SalesRegister` scanned an empty code on Enter in a bar of blanks.
- `EditableGrid` dropped the value typed into an editor a refused Delete opened after an edit
  closed by a key.
- `Comparison` threw on a value that is an element drawn in a component's render.

## [0.5.0] - 2026-11-13

The last version of `@handijit/app-kit`, never published; its history is in the archive.

[Unreleased]: https://github.com/handijit/app-kit/compare/v1.3.0...HEAD
[1.3.0]: https://github.com/handijit/app-kit/compare/v1.2.0...v1.3.0
[1.0.0]: https://github.com/handijit/app-kit/releases/tag/v1.0.0
