import { mergeTexts } from "@handijitcom/app-kit";
import type { TextOverrides } from "@handijitcom/app-kit";
import { createContext, useContext, useMemo } from "react";
import type { Context, ReactElement, ReactNode } from "react";

/** Props of a provider made by `createTextsContext`. */
type TextsProviderProps<T> = {
  /** The words to replace; whatever is left out keeps the value of the provider above, or the default. */
  texts?: TextOverrides<T>;
  /** The screens that speak these words. */
  children: ReactNode;
};

/** What `createTextsContext` makes for one package. */
type TextsContext<T> = {
  /** Gives every screen below it the texts, `texts` laid over those of the provider above. */
  TextsProvider: ((props: TextsProviderProps<T>) => ReactElement) & {
    displayName?: string;
  };
  /** The texts of the nearest provider, or the defaults without one. */
  useTexts: () => T;
  /** The React context itself, for a class component or a test. */
  Context: Context<T>;
};

/**
 * One package's text context: `const { TextsProvider, useTexts } = createTextsContext(CARI_TEXTS)`.
 * A provider merges its `texts` over the provider above it (`mergeTexts`), so a program sets its
 * own wording once and a screen may still change a word inside it. Without any provider the
 * screens speak the defaults. Call it once, at module level.
 */
const createTextsContext = <T extends object>(
  defaults: T,
  { name = "Texts" }: { name?: string } = {}
): TextsContext<T> => {
  const Context = createContext<T>(defaults);
  Context.displayName = name;

  const TextsProvider = ({
    texts,
    children,
  }: TextsProviderProps<T>): ReactElement => {
    const above = useContext(Context);
    const value = useMemo(() => mergeTexts(above, texts), [above, texts]);
    return <Context.Provider value={value}>{children}</Context.Provider>;
  };
  TextsProvider.displayName = `${name}Provider`;

  const useTexts = (): T => useContext(Context);

  return { TextsProvider, useTexts, Context };
};

export type { TextsContext, TextsProviderProps };
export { createTextsContext };
