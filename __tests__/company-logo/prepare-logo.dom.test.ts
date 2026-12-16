import { afterEach, describe, expect, test, vi } from "vitest";

import {
  contentBox,
  fittedSize,
  LOGO_MAX_SIDE,
  prepareLogo,
  svgWithViewBox,
} from "../../lib/react";

// The owner, 16 Dec 2026 (ORTAK D30): a logo of any shape, white margins trimmed, transparency
// kept, no larger than needed; an SVG with the view box of what it draws.

/** An RGBA image of `width` × `height`, white, with `ink` pixels coloured. */
const image = (
  width: number,
  height: number,
  ink: [number, number][] = [],
  clear: [number, number][] = []
): Uint8ClampedArray => {
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y] of ink) pixels.set([20, 60, 200, 255], (y * width + x) * 4);
  for (const [x, y] of clear) pixels.set([0, 0, 0, 0], (y * width + x) * 4);
  return pixels;
};

describe("contentBox", () => {
  test("finds what the image draws inside white and see-through margins", () => {
    expect(
      contentBox(
        image(
          10,
          6,
          [
            [2, 1],
            [7, 4],
          ],
          [[0, 0]]
        ),
        10,
        6
      )
    ).toEqual({
      x: 2,
      y: 1,
      width: 6,
      height: 4,
    });
  });

  test("gives nothing for an all-white or all-clear image", () => {
    expect(contentBox(image(4, 4), 4, 4)).toBeNull();
    expect(contentBox(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
});

describe("fittedSize", () => {
  test("keeps a small logo's size and brings a huge one's long side to the limit", () => {
    expect(fittedSize({ width: 16, height: 16 })).toEqual({
      width: 16,
      height: 16,
    });
    expect(fittedSize({ width: 6000, height: 3000 })).toEqual({
      width: LOGO_MAX_SIDE,
      height: LOGO_MAX_SIDE / 2,
    });
    expect(fittedSize({ width: 1, height: 9000 })).toEqual({
      width: 1,
      height: 1200,
    });
  });
});

describe("svgWithViewBox", () => {
  test("sets the view box and size of what the drawing draws, its other attributes kept", () => {
    expect(
      svgWithViewBox(
        `<svg xmlns="http://www.w3.org/2000/svg" width="300" height='150' viewBox="0 0 1 1"><rect/></svg>`,
        { x: 10, y: 5, width: 80, height: 20 }
      )
    ).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 5 80 20" width="80" height="20"><rect/></svg>`
    );
  });
});

describe("prepareLogo", () => {
  afterEach(() => vi.restoreAllMocks());

  test("trims a raster's margins, keeps it as PNG and no larger than the limit", async () => {
    vi.spyOn(Image.prototype, "src", "set").mockImplementation(function (
      this: HTMLImageElement
    ) {
      Object.defineProperty(this, "naturalWidth", { value: 10 });
      Object.defineProperty(this, "naturalHeight", { value: 6 });
      queueMicrotask(() => this.onload?.(new Event("load")));
    });
    const draws: unknown[][] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: (...args: unknown[]) => draws.push(args.slice(1)),
      getImageData: () => ({
        data: image(10, 6, [
          [2, 1],
          [7, 4],
        ]),
      }),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,TRIM"
    );
    const file = new File([new Uint8Array([1, 2, 3])], "logo.png", {
      type: "image/png",
    });
    expect(await prepareLogo(file)).toBe("data:image/png;base64,TRIM");
    expect(draws[1]).toEqual([2, 1, 6, 4, 0, 0, 6, 4]);
  });

  test("keeps a blank raster whole", async () => {
    vi.spyOn(Image.prototype, "src", "set").mockImplementation(function (
      this: HTMLImageElement
    ) {
      Object.defineProperty(this, "naturalWidth", { value: 4 });
      Object.defineProperty(this, "naturalHeight", { value: 2 });
      queueMicrotask(() => this.onload?.(new Event("load")));
    });
    const draws: unknown[][] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: (...args: unknown[]) => draws.push(args.slice(1)),
      getImageData: () => ({ data: image(4, 2) }),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,W"
    );
    await prepareLogo(new File(["x"], "white.jpg", { type: "image/jpeg" }));
    expect(draws[1]).toEqual([0, 0, 4, 2, 0, 0, 4, 2]);
  });

  test("refuses a file that is no image, and a file that cannot be read", async () => {
    vi.spyOn(Image.prototype, "src", "set").mockImplementation(function (
      this: HTMLImageElement
    ) {
      queueMicrotask(() => this.onerror?.(new Event("error")));
    });
    await expect(
      prepareLogo(new File(["x"], "a.png", { type: "image/png" }))
    ).rejects.toThrow("not an image");
    vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(
      function (this: FileReader) {
        queueMicrotask(() =>
          this.onerror?.(new ProgressEvent("error") as never)
        );
      }
    );
    await expect(
      prepareLogo(new File(["x"], "b.png", { type: "image/png" }))
    ).rejects.toThrow();
  });

  test("gives an SVG the view box of what it draws, by its type or its name", async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><rect x="4" y="2" width="20" height="10"/></svg>';
    Object.defineProperty(SVGElement.prototype, "getBBox", {
      configurable: true,
      value: () => ({ x: 4, y: 2, width: 20, height: 10 }),
    });
    const url = await prepareLogo(new File([svg], "logo.svg", { type: "" }));
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(url.split(",")[1] as string), (char) =>
        char.charCodeAt(0)
      )
    );
    expect(url.startsWith("data:image/svg+xml;base64,")).toBe(true);
    expect(text).toContain('viewBox="4 2 20 10" width="20" height="10"');
    expect(document.body.querySelector("svg")).toBeNull();
  });

  test("keeps an SVG it cannot measure as it is, and refuses one that is no drawing", async () => {
    Object.defineProperty(SVGElement.prototype, "getBBox", {
      configurable: true,
      value: () => ({ x: 0, y: 0, width: 0, height: 0 }),
    });
    const svg = "<svg><g/></svg>";
    const url = await prepareLogo(
      new File([svg], "a.svg", { type: "image/svg+xml" })
    );
    expect(atob(url.split(",")[1] as string)).toBe(svg);
    delete (SVGElement.prototype as { getBBox?: unknown }).getBBox;
    const kept = await prepareLogo(
      new File(["<svg>ş</svg>"], "b.svg", { type: "image/svg+xml" })
    );
    expect(kept.startsWith("data:image/svg+xml;base64,")).toBe(true);
    for (const bad of [
      "<html/>",
      '<svg onload="x()"/>',
      "<svg><script/></svg>",
    ])
      await expect(
        prepareLogo(new File([bad], "c.svg", { type: "image/svg+xml" }))
      ).rejects.toThrow("not a drawing-only svg");
  });
});
