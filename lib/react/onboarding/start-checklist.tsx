import {
  Button,
  IconButton,
  Progress,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement } from "react";
import { Check2, XLg } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

/** A first job ("İlk aracınızı kabul edin"): it opens the screen where it is done. */
type ChecklistItem = {
  id: string;
  label: string;
  /** Done: the program checks this from its data, the user never ticks it. */
  isDone: boolean;
  /** Opens the screen of the job. */
  onSelect: () => void;
  /** The open job's button ("Aktar", "Başla"); default `templates.checklist.start`. */
  actionLabel?: string;
};

type StartChecklistProps = {
  /** 3–6 first jobs (TASARIM §11). */
  items: readonly ChecklistItem[];
  /** The card's heading; default "Hoş geldiniz. Programı <n> adımda hazırlayın". */
  title?: string;
  /** A sentence after the progress ("Her adım birkaç dakika sürer."). */
  note?: string;
  /** The user hid the list; it does not come back by itself. */
  onDismiss: () => void;
  testId?: string;
};

/**
 * The start checklist on the home page (TASARIM §11, the approved canvas): a welcome card with
 * the progress, each first job a row with its mark and, while open, the button to its screen. It
 * is gone once every job is done.
 */
const StartChecklist = ({
  items,
  title,
  note,
  onDismiss,
  testId,
}: StartChecklistProps): ReactElement | null => {
  const { labels } = useAppKit();
  const words = labels.templates.checklist;
  const titleId = useId();
  const done = items.filter((item) => item.isDone).length;
  if (done === items.length) return null;
  const progress = words.progress(done, items.length);
  return (
    <section
      className="hd-checklist"
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <header className="hd-checklist__head">
        <div className="hd-checklist__titles">
          <h2 id={titleId} className="hd-tpl__section-title">
            {title ?? words.title(items.length)}
          </h2>
          <span className="hd-checklist__count">
            {note === undefined ? progress : `${progress} · ${note}`}
          </span>
        </div>
        <div className="hd-checklist__progress">
          <Progress
            label={words.progressLabel}
            value={done}
            max={items.length}
            valueText={progress}
          />
        </div>
        <IconButton
          icon={<XLg aria-hidden="true" />}
          label={words.dismiss}
          variant="ghost"
          size="sm"
          onClick={onDismiss}
        />
      </header>
      <ul className="hd-checklist__list">
        {items.map((item) => (
          <li
            key={item.id}
            className="hd-checklist__item"
            data-done={item.isDone ? "" : undefined}
          >
            <span className="hd-checklist__mark" aria-hidden="true">
              {item.isDone && <Check2 />}
            </span>
            <span className="hd-checklist__label">
              {item.label}
              {item.isDone && (
                <span className="hd-visually-hidden"> ({words.done})</span>
              )}
            </span>
            {!item.isDone && (
              <Button
                type="button"
                variant={UIVariant.SECONDARY}
                size={UISize.SMALL}
                onClick={item.onSelect}
              >
                {item.actionLabel ?? words.start}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

export type { ChecklistItem, StartChecklistProps };
export { StartChecklist };
