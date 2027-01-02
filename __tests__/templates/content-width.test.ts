import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

// TASARIM §6: one content width. Every page drawn in the shell (templates, the wizard,
// help) fills the content pane alike; none keeps a narrower column of its own (4.0.1).
const PAGES = [
  "hd-tpl",
  "hd-wizard",
  "hd-help",
  "hd-settings",
  "hd-companies",
  "hd-diagnostics",
];

describe("one content width (4.0.1)", () => {
  test("no page-level block limits its own width", () => {
    const css = readFileSync("lib/react/styles.css", "utf8").replace(
      /\/\*[\s\S]*?\*\//gu,
      ""
    );
    const offenders = [...css.matchAll(/([^{}]+)\{([^}]*)\}/gu)].filter(
      ([, selector = "", body = ""]) => {
        if (!/max-width|max-inline-size/u.test(body)) return false;
        return selector
          .split(",")
          .map((part) => part.trim())
          .some((part) =>
            PAGES.some((page) =>
              new RegExp(`^\\.${page}(\\s*|--[\\w-]+)$`, "u").test(part)
            )
          );
      }
    );
    expect(offenders.map(([, selector]) => selector?.trim())).toEqual([]);
  });
});

describe("one content width with classic scrollbars (4.1.1)", () => {
  const css = readFileSync("lib/react/styles.css", "utf8");
  test("the screen's scrolling pane keeps the scrollbar's room; ui's pane gives its own up", () => {
    expect(css).toMatch(
      /\.hd-app-shell__content \{[^}]*scrollbar-gutter: stable;/u
    );
    expect(css).toMatch(
      /\[class\*="ui-shell__content"\]:has\(> \.hd-app-shell__screen\) \{\s*scrollbar-gutter: auto;/u
    );
  });
});

describe("the pane and the top bar stand still (8.34)", () => {
  const css = readFileSync("lib/react/styles.css", "utf8");
  test("what scrolls runs from the tabs to the figures, and the room over and under a page scrolls with it", () => {
    expect(css).toMatch(
      /\.hd-app-shell__frame \.hd-app-shell__content \{[^}]*padding-block-start: var\(--hd-space-6\);/u
    );
    expect(css).toMatch(
      /\.hd-app-shell__frame > \.hd-app-shell__screen \{[^}]*padding: 0 28px;/u
    );
    expect(css).toMatch(
      /\.hd-app-shell__frame \.hd-app-shell__content::after \{[^}]*height: var\(--app-pane-end\);/u
    );
  });
  test("the search keeps its width, and a long crumb is cut instead", () => {
    expect(css).toMatch(/\.hd-shell-bar__search \{\s*flex: none;/u);
    expect(css).toMatch(
      /\.hd-shell-bar__current \{[^}]*text-overflow: ellipsis;/u
    );
  });
});

// The system's thick scrollbar stood at the right of every screen: the kit's pane, not ui's, scrolls.
// A strip of one line that scrolls sideways has no room for a bar: it draws none.
describe("every box that scrolls has ui's scrollbar (8.17)", () => {
  test.each(["lib/react/styles.css", "lib/records/records.css"])(
    "%s",
    (file) => {
      const rules = [
        ...readFileSync(file, "utf8")
          .replace(/\/\*[\s\S]*?\*\//gu, "")
          .matchAll(/([^{}]+)\{([^}]*)\}/gu),
      ].map(([, selector = "", body = ""]) => ({
        selectors: selector.split(",").map((part) => part.trim()),
        body,
      }));
      const thin = rules
        .filter(({ body }) => /scrollbar-width: (thin|none)/u.test(body))
        .flatMap(({ selectors }) => selectors);
      const scrollers = rules
        .filter(({ body }) => /overflow(-[xy])?: (auto|scroll)/u.test(body))
        .flatMap(({ selectors }) => selectors);

      expect(scrollers.length).toBeGreaterThan(0);
      expect(scrollers.filter((selector) => !thin.includes(selector))).toEqual(
        []
      );
    }
  );
});

// Guard: a hidden label placed on its own (`position: absolute`) in a pane that is no containing block
// is laid out by an ancestor: `main` grew to 1128 px in 648 and drew a second scrollbar beside the pane's.
describe("one scrollbar on a page (8.34)", () => {
  test("every box that scrolls is the containing block of what stands in it", () => {
    const css = readFileSync("lib/react/styles.css", "utf8").replace(
      /\/\*[\s\S]*?\*\//gu,
      ""
    );
    const scrolling = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].filter(
      ([, , body = ""]) =>
        /(?:^|;)\s*overflow(?:-[xy])?:[^;]*\b(?:auto|scroll)\b/u.test(body)
    );
    expect(scrolling.length).toBeGreaterThan(10);
    expect(
      scrolling
        .filter(
          ([, , body = ""]) =>
            !/position:\s*(?:relative|absolute|fixed|sticky)/u.test(body)
        )
        .map(([, selector]) => selector?.trim())
    ).toEqual([]);
  });

  test("a period keeps to one line, its choice as wide whatever it says", () => {
    const css = readFileSync("lib/react/styles.css", "utf8");
    expect(css).toMatch(/\.hd-period \{(?:(?!wrap)[^}])*\}/u);
    expect(css).toMatch(
      /\.hd-period > :first-child \{[^}]*flex: none;[^}]*inline-size:/u
    );
  });
});

// At 15rem the balance of an account was cut at the edge of a 1280 screen (76px of it); beside names and
// amounts of millions at 9rem as well (8.40.1).
describe("the balance of an account stays in sight (8.36.5)", () => {
  const css = readFileSync("lib/react/styles.css", "utf8");
  test("what a movement was for keeps no more than 5rem for itself", () => {
    const [, width] =
      /\.hd-statement__text \{[^}]*min-width: ([\d.]+)rem;/u.exec(css) ?? [];
    expect(Number(width)).toBeLessThanOrEqual(5);
  });

  test("a long text of a cell wraps and keeps no width for itself; a code is one line", () => {
    const [, text = ""] = /\.hd-cell-text \{([^}]*)\}/u.exec(css) ?? [];
    expect(text).toMatch(/white-space: normal;/u);
    expect(text).not.toMatch(/width/u);
    expect(css).toMatch(/\.hd-cell-text--code \{\s*white-space: nowrap;/u);
  });

  // Guard: a text of any length drawn bare in a `DataTable` keeps its column as wide as itself.
  test.each(["account.tsx", "debtors-table.tsx"])(
    "%s draws its names and documents through CellText",
    (file) => {
      const source = readFileSync(`lib/react/account/${file}`, "utf8");
      expect(source).toContain("<CellText");
      expect(source).not.toMatch(/<(?:RecordLink|Reference)\b/u);
    }
  );
});

// The edge shade of a table in the form was drawn over the bar at its foot (8.40.1).
describe("a form's foot stands over its tables, under the shell's menus (8.40.1)", () => {
  const css = readFileSync("lib/react/styles.css", "utf8");
  test("it is on ui's sticky layer, in a form of layers of its own", () => {
    expect(css).toMatch(
      /\.hd-wizard__footer \{[^}]*z-index: var\(--hd-z-sticky\);/u
    );
    expect(css).toMatch(/\.hd-wizard \{[^}]*isolation: isolate;/u);
  });
});
