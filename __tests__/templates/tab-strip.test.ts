import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

// Guard: the tabs not on view had no edge and the page's own ground, and the one on view a ground one
// step off it: which tab was open was not to be seen.
const css = readFileSync("lib/react/styles.css", "utf8").replace(
  /\/\*[\s\S]*?\*\//gu,
  ""
);
const tokens = readFileSync(
  "node_modules/@handijitcom/ui/build/design/tokens.css",
  "utf8"
);

type Rgb = readonly [number, number, number];

/** The declarations of the rule written for exactly this selector. */
const ruleOf = (selector: string): Map<string, string> => {
  const [, body = ""] =
    [...css.matchAll(/([^{}]+)\{([^}]*)\}/gu)]
      .map(([, head = "", rule = ""]) => [head.trim(), rule] as const)
      .find(([head]) => head === selector) ?? [];
  return new Map(
    body.split(";").flatMap((line) => {
      const at = line.indexOf(":");
      return at < 0
        ? []
        : [[line.slice(0, at).trim(), line.slice(at + 1).trim()] as const];
    })
  );
};

const hex = (value: string): Rgb =>
  [1, 3, 5].map((at) =>
    parseInt(value.slice(at, at + 2), 16)
  ) as unknown as Rgb;
const luminance = (color: Rgb): number => {
  const [r, g, b] = color.map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one: Rgb, other: Rgb): number => {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return ((high as number) + 0.05) / ((low as number) + 0.05);
};

const token = (name: string, theme: "light" | "dark"): Rgb => {
  const block = [...tokens.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].find(
    ([, head = "", body = ""]) =>
      /\[data-theme=['"]?(\w+)/u.exec(head)?.[1] === theme &&
      body.includes(`--hd-${name}:`)
  )?.[2];
  const value = new RegExp(`--hd-${name}:\\s*(#[0-9a-f]{6})`, "iu").exec(
    block ?? ""
  )?.[1];
  if (value === undefined) throw new Error(`no ${name} in ${theme}`);
  return hex(value);
};
/** A color of the sheet: a token, or a share of one token in another. */
const colorOf = (value: string, theme: "light" | "dark"): Rgb => {
  const names = [...value.matchAll(/var\(--hd-([\w-]+)\)/gu)].map(
    ([, name = ""]) => token(name, theme)
  );
  const [first, second] = names;
  if (first === undefined) throw new Error(`no token in ${value}`);
  if (second === undefined) return first;
  const share = Number(/(\d+)%/u.exec(value)?.[1]) / 100;
  return first.map(
    (part, at) => part * share + (second[at] as number) * (1 - share)
  ) as unknown as Rgb;
};

const TAB = ".hd-tab-strip__tab";
const SHOWN = `${TAB}[data-shown]`;
const edge = (rule: Map<string, string>): string =>
  rule.get("border") ?? rule.get("border-color") ?? "";

describe.each(["light", "dark"] as const)("the open tabs in %s", (theme) => {
  const page = token("bg-page", theme);
  const rest = ruleOf(TAB);
  const shown = ruleOf(SHOWN);
  const hover = ruleOf(`${TAB}:not([data-shown]):hover`);
  const ground = (rule: Map<string, string>): Rgb =>
    colorOf(rule.get("background-color") ?? "", theme);

  test("every tab has an edge that is seen, on the strip and on its own ground", () => {
    const line = colorOf(edge(rest), theme);
    expect(edge(rest)).toMatch(/^1px solid/u);
    expect(contrast(line, page)).toBeGreaterThanOrEqual(3);
    expect(contrast(line, ground(rest))).toBeGreaterThanOrEqual(3);
  });

  test("the one on view goes on into the page, under a line and in letters of the primary color", () => {
    expect(ground(shown)).toEqual(page);
    expect(shown.get("border-block-end-color")).toBe("var(--hd-bg-page)");
    const mark = shown.get("box-shadow") ?? "";
    expect(mark).toMatch(/^inset 0 3px 0/u);
    expect(contrast(colorOf(mark, theme), page)).toBeGreaterThanOrEqual(3);
    expect(
      contrast(colorOf(shown.get("color") ?? "", theme), page)
    ).toBeGreaterThanOrEqual(4.5);
    expect(ruleOf(`${SHOWN} .hd-tab-strip__name`).get("font-weight")).toBe(
      "var(--hd-font-weight-semibold)"
    );
  });

  test("the others stand on a ground of their own, another one under the pointer, and are read on both", () => {
    const grounds = [page, ground(rest), ground(hover)];
    expect(new Set(grounds.map(String)).size).toBe(3);
    expect(
      contrast(colorOf(rest.get("color") ?? "", theme), ground(rest))
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast(colorOf(hover.get("color") ?? "", theme), ground(hover))
    ).toBeGreaterThanOrEqual(4.5);
  });
});

test("where more tabs are hidden the strip fades out, with no line of its own", () => {
  const shade = ruleOf(
    ".hd-tab-strip__list::before,\n.hd-tab-strip__list::after"
  );
  expect(shade.has("background-color")).toBe(false);
  expect(shade.has("box-shadow")).toBe(false);
  expect(ruleOf(".hd-tab-strip__list::before").get("background-image")).toMatch(
    /^linear-gradient\(/u
  );
});
