import { IconButton, Progress } from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement } from "react";
import {
  CheckCircleFill,
  ChevronRight,
  Circle,
  XLg,
} from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

/** A first job ("İlk iş emrini açın"): it opens the screen where it is done. */
type ChecklistItem = {
  id: string;
  label: string;
  /** One sentence under it. */
  hint?: string;
  /** Done: the program checks this from its data, the user never ticks it. */
  isDone: boolean;
  onSelect: () => void;
};

type StartChecklistProps = {
  /** 3–6 first jobs (TASARIM §11). */
  items: readonly ChecklistItem[];
  /** The user hid the list; it does not come back by itself. */
  onDismiss: () => void;
  testId?: string;
};

/**
 * The start checklist on the home page (TASARIM §11): a few first jobs with their progress; each
 * opens its screen and is checked when the work is done. It is gone once every job is done.
 */
const StartChecklist = ({
  items,
  onDismiss,
  testId,
}: StartChecklistProps): ReactElement | null => {
  const { labels } = useAppKit();
  const words = labels.templates.checklist;
  const titleId = useId();
  const done = items.filter((item) => item.isDone).length;
  if (done === items.length) return null;
  return (
    <section
      className="hd-checklist"
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <header className="hd-checklist__head">
        <h3 id={titleId} className="hd-tpl__section-title">
          {words.title}
        </h3>
        <span className="hd-checklist__count">
          {words.progress(done, items.length)}
        </span>
        <IconButton
          icon={<XLg aria-hidden="true" />}
          label={words.dismiss}
          variant="ghost"
          size="sm"
          onClick={onDismiss}
        />
      </header>
      <Progress
        label={words.title}
        value={done}
        max={items.length}
        valueText={words.progress(done, items.length)}
      />
      <ul className="hd-checklist__list">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="hd-checklist__item"
              data-done={item.isDone ? "" : undefined}
              onClick={item.onSelect}
            >
              {item.isDone ? (
                <CheckCircleFill
                  className="hd-checklist__mark"
                  aria-hidden="true"
                />
              ) : (
                <Circle className="hd-checklist__mark" aria-hidden="true" />
              )}
              <span className="hd-checklist__text">
                <span className="hd-checklist__label">
                  {item.label}
                  {item.isDone && (
                    <span className="hd-visually-hidden"> ({words.done})</span>
                  )}
                </span>
                {item.hint !== undefined && (
                  <span className="hd-checklist__hint">{item.hint}</span>
                )}
              </span>
              <ChevronRight
                className="hd-checklist__chevron"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export type { ChecklistItem, StartChecklistProps };
export { StartChecklist };
