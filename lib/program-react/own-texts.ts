/** The words of a part a program may say its own way: any text for a text, a like function for one. */
type OwnTexts<Texts> = {
  readonly [Name in keyof Texts]?: Texts[Name] extends string
    ? string
    : Texts[Name];
};

/** A part's words with the program's own over them. */
const withOwnTexts = <Texts extends object>(
  texts: Texts,
  own: OwnTexts<Texts> | undefined
): Required<OwnTexts<Texts>> =>
  ({ ...texts, ...own }) as Required<OwnTexts<Texts>>;

export type { OwnTexts };
export { withOwnTexts };
