import {
  createRecordClient,
  recordTerms,
  rowOf,
} from "@handijitcom/app-kit/records";
import type {
  AnyRecordDefinition,
  RecordCellsOptions,
  RefFilters,
} from "@handijitcom/app-kit/records";
import { useMemo } from "react";

import { useEngine } from "./engine-provider";

type ListQuery = NonNullable<
  Parameters<ReturnType<typeof createRecordClient>["list"]>[0]
>;

/** How many choices of a reference a search lists. */
const OPTIONS = 20;
/** The name of a reference whose record cannot be read (deleted for good). */
const UNREAD = "Adı okunamadı";

type Named = Readonly<Record<string, unknown>> & { readonly id: string };

type RecordParts = Required<
  Pick<RecordCellsOptions, "definition" | "terms" | "options" | "refLabels">
> & { client: ReturnType<typeof createRecordClient> };

/** Whether a filter's key names a reference: a field, or a table field's column (`lines.product`). */
const isReference = (definition: AnyRecordDefinition, key: string): boolean => {
  const [name, column] = key.split(".") as [string, string | undefined];
  const field = definition.fields[name];
  const named =
    column !== undefined && field?.kind === "rows"
      ? field.columns[column]
      : field;
  return named?.kind === "ref" || named?.kind === "ref-list";
};

/**
 * What a form or a list's cells need of a record over the engine's definitions: its words, its
 * channels and the choices of its references, each named by its own record's title, never its id.
 */
const useRecordParts = (
  record: string,
  /** The caller's own filters, over the engine's (`EngineProvider refFilters`). */
  own?: RefFilters
): RecordParts & { refFilters?: RefFilters } => {
  const { client, recordOf, refFiltersOf, terms } = useEngine();
  const parts = useMemo((): RecordParts => {
    const known = (name: string): AnyRecordDefinition => {
      const definition = recordOf(name);
      if (definition === undefined)
        throw new Error(
          `app-kit: "${name}" is not one of the engine's records`
        );
      return definition;
    };
    const definition = known(record);
    return {
      definition,
      terms: recordTerms(definition, terms),
      client: createRecordClient(definition, client.answer),
      options: async (target, search, filters) => {
        const named = known(target);
        const page = (await createRecordClient(named, client.answer).list({
          search,
          limit: OPTIONS,
          // main checks each value against the list's own filters
          ...(filters === undefined
            ? {}
            : { filters: filters as NonNullable<ListQuery["filters"]> }),
        })) as { rows?: readonly Named[] };
        return (page.rows ?? []).map((each) => ({
          value: each.id,
          label: String(each[named.title] ?? ""),
        }));
      },
      refLabels: async (target: string, ids: readonly string[]) => {
        const named = known(target);
        const reader = createRecordClient(named, client.answer);
        const pairs = await Promise.all(
          ids.map(async (id) => {
            const name = await reader
              .get(id)
              .then((answer) => rowOf(answer)[named.title])
              .catch(() => undefined);
            // One that cannot be read says so instead of loading for ever.
            return [id, typeof name === "string" ? name : UNREAD] as const;
          })
        );
        return new Map(pairs);
      },
    };
  }, [client, record, recordOf, terms]);
  const shared = refFiltersOf(record);
  if (shared === undefined && own === undefined) return parts;
  const refFilters = { ...shared, ...own };
  for (const key of Object.keys(refFilters))
    if (!isReference(parts.definition, key))
      throw new Error(`app-kit: "${key}" is not a reference of "${record}"`);
  return { ...parts, refFilters };
};

export { useRecordParts };
