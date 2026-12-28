import axe from "axe-core";

/**
 * The axe rules jsdom cannot judge: it lays nothing out and paints no colour, so contrast and
 * the target size are the program's browser test's.
 */
const UNMEASURABLE = {
  "color-contrast": { enabled: false },
  "target-size": { enabled: false },
};

/**
 * The accessibility violations of what is on screen, scanned in the light and the dark theme
 * (`<html data-theme>`): "<rule>: <element>" per offending node, empty when clean.
 */
const violationsInBothThemes = async (
  root: Element = document.body
): Promise<string[]> => {
  const found: string[] = [];
  for (const theme of ["light", "dark"]) {
    document.documentElement.setAttribute("data-theme", theme);
    const result = await axe.run(root, { rules: UNMEASURABLE });
    for (const violation of result.violations)
      for (const node of violation.nodes)
        found.push(`${theme} ${violation.id}: ${node.html}`);
  }
  document.documentElement.removeAttribute("data-theme");
  return found;
};

/** What a person reads in an element: its text, and what stands in its fields (else their hint). */
const readIn = (root: Element): string => {
  const fields = root.matches("input")
    ? [root as HTMLInputElement]
    : [...root.querySelectorAll("input")];
  return [
    root.textContent,
    ...fields.map(({ placeholder, value }) =>
      value === "" ? placeholder : value
    ),
  ].join("");
};

export { readIn, violationsInBothThemes };
