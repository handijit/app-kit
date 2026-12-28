/** What an output's file is called after: whose it is, what it is, and which one. */
type OutputName = {
  /** Whose or what's: a plate, a customer, a product. Left out of a list or a bulk print. */
  readonly of?: string | null | undefined;
  /** The document in the user's words: "İş emri", "Hesap dökümü". */
  readonly document: string;
  /** Its number or its days (`periodFileDetail`). */
  readonly detail?: string | null | undefined;
};

/** The most characters of a file's name, its extension among them. */
const MAX_NAME = 100;

/** The names Windows keeps for its devices, whatever their extension is. */
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/;

/** "Merve Koç" → `merve-koc`: small letters without marks, one dash for anything else. */
const slugOf = (text: string): string =>
  text
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i")
    .replaceAll("ß", "ss")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const cut = (slug: string, length: number): string =>
  slug.slice(0, Math.max(0, length)).replace(/-$/, "");

/**
 * The name of an output's file (a PDF, an Excel, an XML), one rule for every program:
 * `34-abc-123-is-emri-ie000038.pdf`. An empty part is left out. A name too long is shortened at whose
 * it is, then at the document: which one it is stays whole as long as it can.
 */
const outputFileName = (
  { of, document, detail }: OutputName,
  extension?: string
): string => {
  const ending = extension === undefined ? "" : `.${extension}`;
  const room = MAX_NAME - ending.length;
  const which = cut(slugOf(detail ?? ""), room);
  // One dash before each part that follows another.
  const what = cut(
    slugOf(document) || "belge",
    room - (which === "" ? 0 : which.length + 1)
  );
  const last = [what, which].filter((part) => part !== "").join("-");
  const whose = cut(slugOf(of ?? ""), room - last.length - 1);
  const name = whose === "" ? last : `${whose}-${last}`;
  return `${DEVICE.test(name) ? `${name}-belge` : name}${ending}`;
};

export type { OutputName };
export { outputFileName };
