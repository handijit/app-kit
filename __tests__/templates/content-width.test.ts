import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

// The owner, 15 Dec 2026: one content width. Every page drawn in the shell (templates, the wizard,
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
