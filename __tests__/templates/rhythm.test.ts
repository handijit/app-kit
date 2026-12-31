import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

// TASARIM §6: blocks never touch and keep one rhythm. Every stack of a page's
// blocks takes its gap from `--app-rhythm`, which is ui's spacing token; a card is one
// frame with one padding.
const css = readFileSync("lib/react/styles.css", "utf8").replace(
  /\/\*[\s\S]*?\*\//gu,
  ""
);

/** The declarations of a selector's own rule (the last one wins). */
const ruleOf = (selector: string): string => {
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/gu)].filter(
    ([, head = ""]) =>
      head
        .split(",")
        .map((part) => part.trim())
        .includes(selector)
  );
  return rules.map(([, , body = ""]) => body).join(";");
};

const STACKS = [
  // 8.36.3: in a low window its tabs stood 4 px lower than a list page's.
  ".hd-page",
  ".hd-wizard__fields",
  ".hd-tpl",
  ".hd-record__layout",
  ".hd-record__main",
  ".hd-record__side",
  ".hd-reports",
  ".hd-home__columns",
  ".hd-home__aside",
  ".hd-settings__inner",
  ".hd-wizard",
  ".hd-calendar-board",
  ".hd-card",
  // 4.5.1, from oto-servis: the logo's preview and its buttons were 8 px apart.
  ".hd-logo-field",
];

describe("one rhythm between blocks (4.1)", () => {
  test("the rhythm is ui's spacing token and a card's padding is tokens", () => {
    expect(ruleOf(":root")).toMatch(/--app-rhythm:\s*var\(--hd-space-4\)/u);
    expect(ruleOf(":root")).toMatch(
      /--app-card-padding:\s*var\(--hd-space-\d\) var\(--hd-space-\d\)/u
    );
  });

  test.each(STACKS)("%s stacks its blocks one rhythm apart", (selector) => {
    expect(ruleOf(selector)).toMatch(/gap:\s*var\(--app-rhythm\)/u);
  });

  test("the groups of one settings section stand one rhythm apart", () => {
    expect(
      ruleOf(
        ".hd-settings-page__fields > .hd-settings-group + .hd-settings-group"
      )
    ).toMatch(/margin-top:\s*var\(--app-rhythm\)/u);
  });

  test("no page template overrides the rhythm with a gap of its own", () => {
    const overrides = [...css.matchAll(/([^{}]+)\{([^}]*)\}/gu)].filter(
      ([, head = "", body = ""]) =>
        /^\s*\.hd-tpl--[\w-]+\s*$/u.test(head) && /(^|;|\s)gap:/u.test(body)
    );
    expect(overrides.map(([, head]) => head?.trim())).toEqual([]);
  });

  test("the list's search keeps its place at the row's end and room for its hint", () => {
    // Guard: at 1280 the "…" button wrapped to a line by itself under the tabs.
    expect(ruleOf(".hd-list__find")).toMatch(/margin-inline-start:\s*auto/u);
    expect(ruleOf(".hd-list__find")).not.toMatch(/flex-wrap/u);
    expect(ruleOf(".hd-list__tools")).toMatch(/flex-shrink:\s*0/u);
    expect(ruleOf(".hd-list__search")).toMatch(/min-width:\s*260px/u);
  });

  test("the search narrows before it leaves the tabs' row, and fills a row of its own", () => {
    // Guard: seven tabs at 1440 left it 320 px at the end of an empty line. A line is broken by what a box asks
    // for (`width`), not by its `min-width`: it asked for 320 and never narrowed.
    expect(ruleOf(".hd-list__find")).toMatch(/flex:\s*1 1 auto/u);
    expect(ruleOf(".hd-list__search")).toMatch(/\bwidth:\s*260px/u);
    expect(ruleOf(".hd-list__search")).toMatch(/max-width:\s*320px/u);
    expect(ruleOf(".hd-list__toolbar")).toMatch(
      /container-type:\s*inline-size/u
    );
    // As wide as the toolbar is only what has the row to itself.
    expect(
      ruleOf(".hd-list__toolbar > * + .hd-list__find .hd-list__search")
    ).toMatch(/max-width:\s*max\(320px, \(100% - 100cqi \+ 1px\) \* 9999\)/u);
  });

  test("a board in the list's card keeps the card padding (4.1.2)", () => {
    for (const selector of [
      ".hd-list__body > .hd-calendar-board",
      ".hd-list__body > .hd-kanban",
      ".hd-list__body > .hd-card--flat",
    ])
      expect(ruleOf(selector)).toMatch(/padding:\s*var\(--app-card-padding\)/u);
  });

  test("Bugün's tiles have a label of one line and their figures on one (4.3.3, 8.34)", () => {
    expect(ruleOf(".hd-home__tiles")).toMatch(
      /grid-template-columns:\s*repeat\(var\(--app-tile-columns\), minmax\(0, 1fr\)\)/u
    );
    expect(ruleOf(".hd-home__label-text")).toMatch(/white-space:\s*nowrap/u);
    expect(ruleOf(".hd-home__count")).toMatch(/margin-top:\s*auto/u);
  });

  test("a tab's content starts one rhythm under the tabs", () => {
    // Guard: the strip's own gap and the content's came one on the other, 32 px under the line.
    expect(ruleOf(".hd-tpl--record .hd-record__tabs")).toMatch(
      /gap:\s*var\(--app-rhythm\)/u
    );
    expect(ruleOf(".hd-record__layout")).not.toMatch(/padding/u);
  });

  test("a window lower than 800 px narrows the room, in one place (8.36)", () => {
    // Guard: at 1280×720 a job's parts were under the foot of the window.
    expect(
      css.match(/@media[^{]*height[^{]*/gu)?.map((at) => at.trim())
    ).toEqual(["@media (max-height: 799.98px)"]);
    const block =
      /@media \(max-height: 799\.98px\) \{((?:[^{}]*\{[^}]*\})*)/u.exec(
        css
      )?.[1];
    const low = [...(block ?? "").matchAll(/([^{}]+)\{([^}]*)\}/gu)].map(
      ([, head = "", body = ""]) => [
        head.trim(),
        body.trim().split(/\s*\n\s*/u),
      ]
    );
    // Room alone: no letter, button or row changes its size.
    expect(low).toEqual([
      [
        ":root",
        [
          "--app-rhythm: var(--hd-space-3);",
          "--app-card-padding: var(--hd-space-3) var(--hd-space-6);",
        ],
      ],
      [
        ".hd-app-shell__frame .hd-app-shell__content",
        ["padding-block-start: var(--app-rhythm);"],
      ],
      [
        ".hd-record__head",
        ["gap: var(--app-rhythm);", "padding: var(--app-card-padding);"],
      ],
    ]);
  });

  // Guard: a bar without an amount ended in a line and an empty cell.
  test("without Gizle the last figure goes on to the edge of the bar, with no line", () => {
    expect(
      ruleOf(".hd-status-bar:has(> .hd-status-bar__items:last-child)")
    ).toMatch(/padding-inline-end:\s*0/u);
    expect(ruleOf(".hd-status-bar__items:last-child > li:last-child")).toMatch(
      /border-inline-end:\s*0/u
    );
  });

  test("a card is the white surface, a hairline, 14px corners and the card padding", () => {
    const card = ruleOf(".hd-card");
    expect(card).toMatch(/border:\s*1px solid var\(--hd-border\)/u);
    expect(card).toMatch(/border-radius:\s*var\(--hd-radius-md\)/u);
    expect(card).toMatch(/background:\s*var\(--hd-bg-surface\)/u);
    expect(card).toMatch(/padding:\s*var\(--app-card-padding\)/u);
  });
});

// A sticky box keeps off its scroller's padding (Chromium): a save that sticks to the foot of a
// padded pane offsets that padding, or the card shows under it.
describe("a sticky save on its pane's edge (7.0.1)", () => {
  test("the settings save offsets the cards' pane padding", () => {
    expect(ruleOf(".hd-tpl--settings .hd-settings__content")).toMatch(
      /padding-bottom:\s*var\(--app-settings-edge\)/u
    );
    expect(ruleOf(".hd-tpl--settings .hd-settings-page__save")).toMatch(
      /bottom:\s*calc\(-1 \* var\(--app-settings-edge\)\)/u
    );
  });
});

test("a calendar without a pool keeps no column, and no gap, for one", () => {
  expect(ruleOf(".hd-calendar-board__body")).not.toMatch(/\bauto\b/u);
  expect(
    ruleOf(".hd-calendar-board__body:has(> .hd-calendar-board__pool)")
  ).toMatch(/minmax\(0, 1fr\) auto/u);
});

describe("what stands still", () => {
  test("a page's head is as high without its button as with it", () => {
    // ui draws the screen's one primary 44px high.
    // Both heads: `Screen` beside `ListPage` under one strip of tabs moved it 4 px (8.38.0).
    for (const head of [".hd-tpl__head", ".hd-page__head"])
      expect(ruleOf(head), head).toMatch(/min-height:\s*44px/u);
  });

  // Guard: a report of a short sentence had its name 10 px under its neighbours' in the same row.
  test("the names of a row of reports are on one line, the arrow in the middle", () => {
    expect(ruleOf(".hd-reports__item")).toMatch(/align-items:\s*flex-start/u);
    expect(ruleOf(".hd-reports__chevron")).toMatch(/align-self:\s*center/u);
  });

  // Guard: `--hd-space-1` is 3.5 px in a program. The pane, drawn half a pixel off, let a pixel of what a table
  // had scrolled away through at its edge.
  test("the pane that scrolls stands on whole pixels", () => {
    expect(ruleOf(".hd-app-shell__content")).toMatch(
      /margin-inline:\s*-4px;\s*padding-inline:\s*4px/u
    );
  });

  test("the cards of a choice at the first start are of one height", () => {
    expect(ruleOf(".hd-first-run__choices")).toMatch(/grid-auto-rows:\s*1fr/u);
  });
});
