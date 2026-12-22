import type { KeyBinding } from "@handijitcom/app-kit";
import { Button, Switch, UISize, UIVariant } from "@handijitcom/ui";
import { useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";

import { useShortcuts } from "../../keymap/use-shortcuts";
import { useAppKit } from "../../provider/app-kit-provider";
import { PatternState } from "../pattern-state";

/** A field compared across the versions. */
type ComparisonField = { key: string; label: string };

/** A version: the record as saved and as edited, a document and what was read from it. */
type ComparisonSide = {
  id: string;
  /** "Sizin değişikliğiniz", "Kayıttaki (Ayşe, 14:05)", "Belgeden okunan". */
  title: string;
  subtitle?: string;
  /** Each field's value as shown. */
  values: Readonly<Record<string, ReactNode>>;
  /** Each field's value as compared (text, a number); default the shown value when it is text or a number. */
  raw?: Readonly<Record<string, unknown>>;
};

/** Pictures compared side by side (the same angle at check-in and at delivery). */
type ComparisonMedia = {
  id: string;
  label: string;
  items: readonly ReactNode[];
};

type ComparisonProps = {
  /** The comparison's accessible name. */
  label: string;
  /** The compared fields; empty when only pictures are compared: no table, no "only differences". */
  fields: readonly ComparisonField[];
  sides: readonly ComparisonSide[];
  media?: readonly ComparisonMedia[];
  /**
   * The choice per differing field (data contract §2.4: the record was changed meanwhile; the
   * user picks a version per field). Without it the comparison only shows.
   */
  onResolve?: (choices: Readonly<Record<string, string>>) => void;
  /** The side every differing field starts on. Default the first. */
  defaultSide?: string;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
};

/** The comparison's keys. */
const COMPARISON_KEYS: readonly KeyBinding[] = [
  {
    id: "comparison.field",
    shortcut: "ArrowDown",
    label: "Farklı alanlar arasında gezin (↑ ↓)",
    group: "Karşılaştırma",
    scope: "comparison",
  },
  {
    id: "comparison.choose",
    shortcut: "ArrowRight",
    label: "Alanda öteki sürümü seç (← →)",
    group: "Karşılaştırma",
    scope: "comparison",
  },
  {
    id: "comparison.differences",
    shortcut: "D",
    label: "Yalnız farklar",
    group: "Karşılaştırma",
    scope: "comparison",
  },
  {
    id: "comparison.apply",
    shortcut: "Mod+Enter",
    label: "Seçimi uygula",
    group: "Karşılaştırma",
    scope: "comparison",
  },
];

/**
 * Leaves out React's own fields of an element: in development `_owner` is the fiber that drew it,
 * a circle `JSON.stringify` cannot write.
 */
const withoutReactFields = (key: string, value: unknown): unknown =>
  key.startsWith("_") ? undefined : value;

const comparable = (side: ComparisonSide, key: string): unknown => {
  if (side.raw !== undefined && key in side.raw) return side.raw[key];
  const value = side.values[key];
  return typeof value === "string" || typeof value === "number"
    ? value
    : JSON.stringify(value ?? null, withoutReactFields);
};

/**
 * The `karsilastirma` pattern: versions side by side, field by field, the differing fields marked
 * (in words too), "only differences", pictures by angle, and — with `onResolve` — the conflict
 * screen of the data contract (§2.4): per differing field the user takes one version (← → on the
 * field, a click on its value), "all from this one", then applies (⌘↵).
 */
const Comparison = ({
  label,
  fields,
  sides,
  media = [],
  onResolve,
  defaultSide,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: ComparisonProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.comparison;
  const hasFields = fields.length > 0;
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const base = useId();
  const tableRef = useRef<HTMLTableElement>(null);
  const differing = useMemo(
    () =>
      new Set(
        fields
          .filter((field) => {
            const values = sides.map((side) => comparable(side, field.key));
            return values.some((value) => value !== values[0]);
          })
          .map((field) => field.key)
      ),
    [fields, sides]
  );
  const start = defaultSide ?? sides[0]?.id ?? "";
  const [choices, setChoices] = useState<Readonly<Record<string, string>>>({});
  const choiceOf = (key: string): string => choices[key] ?? start;
  const choose = (key: string, side: string): void => {
    setChoices((all) => ({ ...all, [key]: side }));
  };
  const shown = onlyDifferences
    ? fields.filter((field) => differing.has(field.key))
    : fields;
  const apply = (): void => {
    onResolve?.(
      Object.fromEntries([...differing].map((key) => [key, choiceOf(key)]))
    );
  };

  const onKeyDown = useShortcuts([
    {
      shortcut: "D",
      run: () => setOnlyDifferences((value) => !value),
      isEnabled: hasFields,
    },
    { shortcut: "Mod+Enter", run: apply, isEnabled: onResolve !== undefined },
  ]);

  const onRowKeyDown = (
    event: KeyboardEvent<HTMLTableRowElement>,
    key: string
  ): void => {
    const rows = [
      ...(tableRef.current as HTMLTableElement).querySelectorAll<HTMLElement>(
        "tr[data-differs]"
      ),
    ];
    const at = rows.indexOf(event.currentTarget);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      rows[at + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
      return;
    }
    if (
      (event.key === "ArrowRight" || event.key === "ArrowLeft") &&
      onResolve !== undefined
    ) {
      event.preventDefault();
      const index = sides.findIndex((side) => side.id === choiceOf(key));
      const next = sides[index + (event.key === "ArrowRight" ? 1 : -1)];
      if (next !== undefined) choose(key, next.id);
    }
  };

  return (
    <PatternState
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEmpty={sides.length === 0 || (!hasFields && media.length === 0)}
    >
      <div className="hd-comparison" data-testid={testId} onKeyDown={onKeyDown}>
        {hasFields && (
          <>
            <div className="hd-comparison__bar">
              <Switch
                label={`${words.onlyDifferences} (D)`}
                checked={onlyDifferences}
                onChange={(event) => {
                  setOnlyDifferences(event.target.checked);
                }}
              />
              {onResolve !== undefined &&
                sides.map((side) => (
                  <Button
                    type="button"
                    key={side.id}
                    variant={UIVariant.GHOST}
                    size={UISize.SMALL}
                    onClick={() => {
                      setChoices(
                        Object.fromEntries(
                          [...differing].map((key) => [key, side.id])
                        )
                      );
                    }}
                  >
                    {words.takeAll(side.title)}
                  </Button>
                ))}
            </div>
            <table
              ref={tableRef}
              className="hd-comparison__table"
              aria-label={label}
            >
              <thead>
                <tr>
                  <th scope="col">{words.field}</th>
                  {sides.map((side) => (
                    <th key={side.id} scope="col">
                      {side.title}
                      {side.subtitle !== undefined && (
                        <span className="hd-comparison__subtitle">
                          {side.subtitle}
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((field) => {
                  const differs = differing.has(field.key);
                  const chosen = choiceOf(field.key);
                  return (
                    <tr
                      key={field.key}
                      data-differs={differs || undefined}
                      tabIndex={differs ? 0 : undefined}
                      onKeyDown={
                        differs
                          ? (event) => onRowKeyDown(event, field.key)
                          : undefined
                      }
                    >
                      <th scope="row">
                        {field.label}
                        {differs && (
                          <span className="hd-comparison__badge">
                            {words.different}
                          </span>
                        )}
                      </th>
                      {sides.map((side) => {
                        const isChosen =
                          onResolve !== undefined &&
                          differs &&
                          chosen === side.id;
                        return (
                          <td key={side.id} data-chosen={isChosen || undefined}>
                            {onResolve !== undefined && differs ? (
                              <label className="hd-comparison__choice">
                                <input
                                  type="radio"
                                  name={`${base}-${field.key}`}
                                  checked={chosen === side.id}
                                  aria-label={`${field.label}: ${words.take(side.title)}`}
                                  onChange={() => {
                                    choose(field.key, side.id);
                                  }}
                                />
                                <span>{side.values[field.key]}</span>
                              </label>
                            ) : (
                              side.values[field.key]
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        {media.length > 0 && (
          <section
            className="hd-comparison__media"
            aria-label={hasFields ? words.media : label}
          >
            {media.map((item) => (
              <figure key={item.id} className="hd-comparison__figure">
                <figcaption>{item.label}</figcaption>
                <div className="hd-comparison__pictures">
                  {item.items.map((picture, index) => (
                    <div key={index} className="hd-comparison__picture">
                      {picture}
                      <span className="hd-comparison__caption">
                        {sides[index]?.title}
                        {/* With no table above, the side's subtitle is said here. */}
                        {!hasFields && sides[index]?.subtitle !== undefined && (
                          <span className="hd-comparison__subtitle">
                            {sides[index].subtitle}
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </figure>
            ))}
          </section>
        )}
        {onResolve !== undefined && (
          <div className="hd-comparison__footer">
            <Button
              type="button"
              variant={UIVariant.PRIMARY}
              size={UISize.SMALL}
              onClick={apply}
            >
              {words.apply}
            </Button>
          </div>
        )}
      </div>
    </PatternState>
  );
};

export type {
  ComparisonField,
  ComparisonMedia,
  ComparisonProps,
  ComparisonSide,
};
export { COMPARISON_KEYS, Comparison };
