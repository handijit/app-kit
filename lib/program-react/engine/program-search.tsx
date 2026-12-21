import type { RouteLike } from "@handijitcom/app-kit";
import { GlobalSearch, useNavigation } from "@handijitcom/app-kit/react";
import type { SearchHit } from "@handijitcom/app-kit/react";
import { SEARCH_CHANNELS } from "@handijitcom/engine-kit";
import type { ReactElement, ReactNode } from "react";

import { useProgramClient } from "../program-context";

/** The most characters `shell.search` takes; a longer code (a data matrix) is only routed. */
const MAX_TEXT = 100;

type ProgramSearchProps<Route extends RouteLike> = {
  /** The page a found record opens; null: it has none (the hit is not listed). */
  routeOf: (hit: SearchHit) => Route | null;
  /** The icon of a hit's kind. */
  icons?: Readonly<Record<string, ReactNode>>;
  /** The name of a hit's kind, at its row's end ("Araç"). */
  kindLabels?: Readonly<Record<string, string>>;
  /** "Müşteri, plaka ya da iş emri ara". */
  placeholder?: string;
  channels?: Partial<Record<keyof typeof SEARCH_CHANNELS, string>>;
  tourId?: string;
};

/**
 * Ctrl+K (7.2): `GlobalSearch` over the engine's `shell.search` and `shell.scan.route`, for
 * `ProgramFrame`'s `search`. A text without a space may be a scanned code: its record, when a
 * route knows it, comes first, so the reader's Enter opens it.
 */
const ProgramSearch = <Route extends RouteLike>({
  routeOf,
  channels,
  ...box
}: ProgramSearchProps<Route>): ReactElement => {
  const client = useProgramClient();
  const navigation = useNavigation<Route>();
  const names = { ...SEARCH_CHANNELS, ...channels };
  const search = async (text: string): Promise<readonly SearchHit[]> => {
    const [routed, found] = await Promise.all([
      /\s/.test(text)
        ? null
        : client.run<SearchHit | null>(names.scan, { code: text }),
      text.length > MAX_TEXT
        ? []
        : client.run<readonly SearchHit[]>(names.search, { text }),
    ]);
    const hits =
      routed === null
        ? found
        : [
            routed,
            ...found.filter(
              (hit) => hit.kind !== routed.kind || hit.id !== routed.id
            ),
          ];
    return hits.filter((hit) => routeOf(hit) !== null);
  };
  return (
    <GlobalSearch<SearchHit>
      {...box}
      search={search}
      onOpen={(hit) => navigation.navigate(routeOf(hit) as Route)}
    />
  );
};

export type { ProgramSearchProps };
export { ProgramSearch };
