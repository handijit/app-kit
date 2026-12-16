/**
 * A company logo made ready for printouts (4.4, the owner, 16 Dec 2026; ORTAK D30): plain white
 * margins trimmed, transparency kept, a raster no larger than it needs (1200 px on its long side;
 * 45 mm at 300 dpi is about 530), an SVG given the view box of what it draws so it scales with its
 * ratio. The result is a `data:` URL the company record keeps.
 */

/** A box in an image's pixels. */
type PixelBox = { x: number; y: number; width: number; height: number };

/** The longest side a stored raster logo keeps (px). */
const LOGO_MAX_SIDE = 1200;

/** A pixel counts as margin when it is (nearly) white or (nearly) see-through. */
const isMargin = (pixels: Uint8ClampedArray, at: number): boolean =>
  (pixels[at + 3] as number) < 8 ||
  ((pixels[at] as number) >= 248 &&
    (pixels[at + 1] as number) >= 248 &&
    (pixels[at + 2] as number) >= 248);

/** The box of what an RGBA image draws, white and see-through margins left out; null for none. */
const contentBox = (
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): PixelBox | null => {
  let top = height;
  let left = width;
  let bottom = -1;
  let right = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isMargin(pixels, (y * width + x) * 4)) continue;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  return bottom < 0
    ? null
    : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
};

/** The size a box keeps, its long side at most `LOGO_MAX_SIDE`. */
const fittedSize = ({
  width,
  height,
}: Pick<PixelBox, "width" | "height">): { width: number; height: number } => {
  const scale = Math.min(1, LOGO_MAX_SIDE / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/**
 * An SVG's text given the view box of what it draws (`box`, in its user units) and that box's
 * size: a drawing without a view box (or with margins) then scales with its own ratio.
 */
const svgWithViewBox = (svg: string, box: PixelBox): string => {
  const view = `${box.x} ${box.y} ${box.width} ${box.height}`;
  return svg.replace(/<svg\b([^>]*)>/u, (_tag, attributes: string) => {
    const rest = attributes
      .replace(/\s(?:viewBox|width|height)\s*=\s*("[^"]*"|'[^']*')/giu, "")
      .trimEnd();
    return `<svg${rest} viewBox="${view}" width="${box.width}" height="${box.height}">`;
  });
};

// What could run or reach out of an SVG (the data package refuses the same): such a file is not
// measured in the page at all.
const SVG_UNSAFE =
  /<script|<foreignObject|\son[a-z]+\s*=|javascript:|(?:xlink:)?href\s*=\s*["']\s*(?!#|data:image\/)/iu;

/** A text as a base64 `data:` URL of its type (UTF-8). */
const textDataUrl = (text: string, type: string): string => {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${type};base64,${btoa(binary)}`;
};

/** Reads a file as text or as a data URL. */
const readFile = (file: Blob, as: "text" | "url"): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    if (as === "text") reader.readAsText(file);
    else reader.readAsDataURL(file);
  });

/** Loads an image from a URL. */
const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("not an image"));
    image.src = url;
  });

/** An SVG's drawn box, measured in the page (hidden), or null when it cannot be measured. */
const drawnBox = (svg: string): PixelBox | null => {
  const host = document.createElement("div");
  host.style.cssText =
    "position:absolute;visibility:hidden;left:-10000px;top:0";
  host.innerHTML = svg;
  document.body.append(host);
  try {
    const element = host.querySelector("svg") as SVGGraphicsElement | null;
    const box = element?.getBBox?.();
    return box === undefined || box.width <= 0 || box.height <= 0
      ? null
      : { x: box.x, y: box.y, width: box.width, height: box.height };
  } finally {
    host.remove();
  }
};

/**
 * A chosen file as the logo to keep: an SVG with the view box of what it draws, a raster trimmed
 * of its white and see-through margins and kept as PNG (transparency kept), no larger than
 * `LOGO_MAX_SIDE`. Throws for a file that is no image.
 */
const prepareLogo = async (file: File): Promise<string> => {
  if (file.type === "image/svg+xml" || /\.svg$/iu.test(file.name)) {
    const svg = await readFile(file, "text");
    if (!/<svg[\s>]/iu.test(svg) || SVG_UNSAFE.test(svg))
      throw new Error("not a drawing-only svg");
    const box = drawnBox(svg);
    return textDataUrl(
      box === null ? svg : svgWithViewBox(svg, box),
      "image/svg+xml"
    );
  }
  const image = await loadImage(await readFile(file, "url"));
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d") as CanvasRenderingContext2D;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const box = contentBox(pixels, canvas.width, canvas.height) ?? {
    x: 0,
    y: 0,
    width: canvas.width,
    height: canvas.height,
  };
  const size = fittedSize(box);
  const out = document.createElement("canvas");
  out.width = size.width;
  out.height = size.height;
  (out.getContext("2d") as CanvasRenderingContext2D).drawImage(
    canvas,
    box.x,
    box.y,
    box.width,
    box.height,
    0,
    0,
    size.width,
    size.height
  );
  return out.toDataURL("image/png");
};

export type { PixelBox };
export { contentBox, fittedSize, LOGO_MAX_SIDE, prepareLogo, svgWithViewBox };
