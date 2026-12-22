import { formatDateTime } from "../format/format";

/**
 * A ready text a program opens WhatsApp with (ORTAK section 13: the program sends nothing; the
 * user reads the text and presses Send): what it is for, the setting that keeps its words
 * (Ayarlar › Mesaj metinleri) and the marks it fills. The engine lists its own.
 */
type MessageTextDefinition<Kind extends string = string> = {
  readonly kind: Kind;
  /** Its name in Ayarlar and in the message dialog ("Randevu teyidi"). */
  readonly label: string;
  /** The setting's key (`messaging.text.appointment`). */
  readonly setting: string;
  /** The marks it fills in the program's words, besides `COMMON_MESSAGE_MARKS`. */
  readonly marks: readonly string[];
  /** The rows of its field in Ayarlar. Default 3. */
  readonly rows?: number;
};

/** The marks every ready text fills: the person, the company and the company's phone. */
const COMMON_MESSAGE_MARKS = Object.freeze({
  recipient: "müşteri",
  company: "firma",
  phone: "telefon",
} as const);

/** Stands where a mark had no value until its line is tidied. */
const EMPTY = "\u0000";
/** Marks without a value beside each other, with the spaces and the commas around them. */
const EMPTY_RUN = /(,)?\s*\0(?:[\s,]*\0)*\s*(,)?\s*/g;

/**
 * Takes the empty marks out of a line with the commas that only divided them from the rest
 * ("A, {yok}" reads "A", "A, {yok}, B" reads "A, B"). A comma that belongs to the words around
 * stays: "Merhaba {yok}," reads "Merhaba,".
 */
const withoutEmpty = (line: string): string =>
  line.replace(
    EMPTY_RUN,
    (
      run: string,
      _before: string | undefined,
      after: string | undefined,
      at: number
    ) => {
      const left = line.slice(0, at).trimEnd();
      const right = line.slice(at + run.length);
      const space = /\s/.test(run) ? " " : "";
      if (left === "" || left.endsWith("(")) return "";
      if (right === "" || /^[.!?;:)]/.test(right)) return after ?? "";
      if (/[.!?;:]$/.test(left)) return space;
      return run.includes(",") ? `,${space}` : space;
    }
  );

/**
 * A ready text's marks filled ({müşteri}, {plaka} …): a mark without a value reads as empty with
 * the comma that divided it, and each line is tidied (spaces collapsed, none before a full stop or a comma, none at its ends);
 * the lines stay, so a list of lines reads as a list. A mark is written `{name}`, its name in the
 * program's words.
 */
const fillMessage = (
  text: string,
  values: Readonly<Record<string, string | null | undefined>>
): string =>
  text
    .replace(/\{([^{}\n]+)\}/g, (_mark, key: string) => {
      const value = Object.hasOwn(values, key) ? (values[key] ?? "") : "";
      return value.trim() === "" ? EMPTY : value;
    })
    .split("\n")
    .map((line) =>
      withoutEmpty(line)
        .replace(/[ \t]+/g, " ")
        .replace(/ ([.,;:!?])/g, "$1")
        .trim()
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** A planned moment as the ready texts write it: {tarih} "21.12.2026", {saat} "10:00". */
const messageMoment = (
  instant: string
): { readonly tarih: string; readonly saat: string } => {
  const [tarih, saat] = formatDateTime(instant).split(" ") as [string, string];
  return { tarih, saat };
};

export type { MessageTextDefinition };
export { COMMON_MESSAGE_MARKS, fillMessage, messageMoment };
