import { failureText } from "@handijitcom/app-kit";
import type { KeyBinding } from "@handijitcom/app-kit";
import {
  Alert,
  Button,
  ConfirmDialog,
  Steps,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { useShortcuts } from "../../keymap/use-shortcuts";
import { useAppKit } from "../../provider/app-kit-provider";
import { PatternState } from "../pattern-state";

/** A step of a wizard. */
type WizardStep = {
  id: string;
  label: string;
  description?: string;
  /** The step's fields. */
  render: () => ReactNode;
  /**
   * Checks the step before the next one: null to go on, or the sentence that says what is
   * missing. May ask main (a duplicate tax number).
   */
  validate?: () => string | null | Promise<string | null>;
  /** "isteğe bağlı" beside its name. */
  isOptional?: boolean;
};

type WizardProps = {
  /** The wizard's name ("Yeni kayıt", "Dönem kapatma"). */
  title: string;
  steps: readonly WizardStep[];
  /** The step on screen, when the program keeps it (a resumed draft). */
  stepIndex?: number;
  onStepChange?: (index: number) => void;
  /** Runs after the last step validates. A rejection's sentence is shown; the wizard stays. */
  onFinish: () => void | Promise<void>;
  onCancel?: () => void;
  finishLabel?: string;
  /** Whether the user may go back to a step already done by its name in the list. Default true. */
  canJump?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /**
   * Something was entered (1.8): leaving (Vazgeç, Escape) asks first with the kit's
   * `unsavedWork` question (TASARIM §3).
   */
  isDirty?: boolean;
  testId?: string;
};

/** The wizard's keys. */
const WIZARD_KEYS: readonly KeyBinding[] = [
  {
    id: "wizard.next",
    shortcut: "Mod+Enter",
    label: "İleri / Bitir",
    group: "Sihirbaz",
    scope: "wizard",
  },
  {
    id: "wizard.back",
    shortcut: "Mod+Shift+Enter",
    label: "Geri",
    group: "Sihirbaz",
    scope: "wizard",
  },
  {
    id: "wizard.cancel",
    shortcut: "Escape",
    label: "Vazgeç",
    group: "Sihirbaz",
    scope: "wizard",
  },
];

/**
 * The `sihirbaz` pattern: steps in order with ui's `Steps` beside them, one step's fields at a
 * time, a check before every next step and the finish. ⌘↵ goes on (or finishes), ⌘⇧↵ goes back,
 * Escape cancels; a failed check or finish says why above the buttons and keeps the step. The
 * first field of a step takes the focus when it opens.
 */
const Wizard = ({
  title,
  steps,
  stepIndex,
  onStepChange,
  onFinish,
  onCancel,
  finishLabel,
  canJump = true,
  isLoading = false,
  error = null,
  onRetry,
  isDirty = false,
  testId,
}: WizardProps): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.wizard;
  const [ownIndex, setOwnIndex] = useState(0);
  const index = Math.max(0, Math.min(stepIndex ?? ownIndex, steps.length - 1));
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const step = steps[index];
  const isLast = index === steps.length - 1;

  const go = (next: number): void => {
    setProblem(null);
    setOwnIndex(next);
    onStepChange?.(next);
  };

  useEffect(() => {
    bodyRef.current
      ?.querySelector<HTMLElement>(
        "input, select, textarea, [contenteditable='true']"
      )
      ?.focus();
  }, [index]);

  const forward = (): void => {
    if (step === undefined || isBusy) return;
    setBusy(true);
    setProblem(null);
    void Promise.resolve()
      .then(() => step.validate?.() ?? null)
      .then(async (missing) => {
        if (missing !== null) {
          setProblem(missing);
          return;
        }
        if (!isLast) {
          go(index + 1);
          return;
        }
        await onFinish();
      })
      .catch((cause: unknown) => {
        setProblem(failureText(title, cause));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  // Offered only past the first step and while nothing is being checked.
  const back = (): void => {
    go(index - 1);
  };

  const cancel = (): void => {
    if (isDirty) setAsking(true);
    else onCancel?.();
  };

  const onKeyDown = useShortcuts([
    { shortcut: "Mod+Enter", run: forward },
    { shortcut: "Mod+Shift+Enter", run: back, isEnabled: index > 0 && !isBusy },
    {
      shortcut: "Escape",
      run: cancel,
      isEnabled: onCancel !== undefined,
    },
  ]);

  return (
    <PatternState
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEmpty={steps.length === 0}
    >
      <div className="hd-wizard" data-testid={testId} onKeyDown={onKeyDown}>
        <aside className="hd-wizard__steps">
          <Steps
            label={words.steps}
            orientation="vertical"
            currentIndex={index}
            // ui's Steps offers only the steps already done.
            onStepClick={canJump ? go : undefined}
            steps={steps.map((item) => ({
              id: item.id,
              label:
                item.isOptional === true
                  ? `${item.label} (${words.optional})`
                  : item.label,
              description: item.description,
            }))}
          />
        </aside>
        <section className="hd-wizard__body" aria-labelledby={headingId}>
          <header className="hd-wizard__header">
            <p className="hd-wizard__count">
              {words.step(
                (index + 1).toLocaleString(locale),
                steps.length.toLocaleString(locale)
              )}
            </p>
            <h2 id={headingId} className="hd-wizard__title">
              {step?.label}
            </h2>
          </header>
          <div ref={bodyRef} className="hd-wizard__fields">
            {step?.render()}
          </div>
          {problem !== null && <Alert tone="danger">{problem}</Alert>}
          {/*
            1.8 (TASARIM §3): a sticky foot, Back at the left, Next at the right. Back is not drawn
            on the first step (a passive button without a reason is a finding); the primary waits
            while a step is checked.
          */}
          <footer className="hd-wizard__footer">
            {index > 0 && (
              <Button
                variant={UIVariant.SECONDARY}
                size={UISize.MEDIUM}
                disabled={isBusy}
                onClick={back}
              >
                {words.back}
              </Button>
            )}
            <span className="hd-wizard__spacer" />
            {onCancel !== undefined && (
              <Button
                variant={UIVariant.GHOST}
                size={UISize.MEDIUM}
                onClick={cancel}
              >
                {words.cancel}
              </Button>
            )}
            <Button
              variant={UIVariant.PRIMARY}
              size={UISize.MEDIUM}
              isLoading={isBusy}
              onClick={forward}
            >
              {isLast ? (finishLabel ?? words.finish) : words.next}
            </Button>
          </footer>
        </section>
      </div>
      <ConfirmDialog
        isOpen={isAsking}
        onClose={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onCancel?.();
        }}
        variant="warning"
        title={labels.unsavedWork.title}
        description={labels.unsavedWork.description}
        confirmLabel={labels.unsavedWork.confirm}
        cancelLabel={labels.unsavedWork.cancel}
      />
    </PatternState>
  );
};

export type { WizardProps, WizardStep };
export { Wizard, WIZARD_KEYS };
