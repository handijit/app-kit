import { failureText, isDevelopment } from "@handijitcom/app-kit";
import type { KeyBinding } from "@handijitcom/app-kit";
import {
  Alert,
  Button,
  focusFirstInvalid,
  isMainActionKey,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  ReactElement,
  ReactNode,
} from "react";

import { Check2 } from "react-bootstrap-icons";

import { useAcceptQuestion } from "../../accept/use-accept-question";
import type { AcceptedAnswers } from "../../accept/use-accept-question";
import { useUnreadableCheck } from "../../fields/use-unreadable-check";
import { CardScope } from "../../layout/content-card";
import { useShortcuts } from "../../keymap/use-shortcuts";
import { hasOpenDialog } from "../../platform/has-open-dialog";
import { useOnScreen } from "../../platform/use-on-screen";
import { useReadOnly } from "../../read-only/read-only-provider";
import { useReadsLock } from "../../read-only/reads";
import type { FormRead } from "../../read-only/reads";
import { ReadsFailure } from "../../read-only/reads-failure";
import { useFailureInSight } from "../../read-only/use-failure-in-sight";
import { WriteButton } from "../../read-only/write-button";
import { useFooterClearance } from "../../shell/footer-clearance";
import { ShellBar, useInShell } from "../../shell/shell-bar";
import { useAppKit } from "../../provider/app-kit-provider";
import { useSettingsSection } from "../../templates/settings-section-context";
import { TemplateHeader } from "../../templates/template-header";
import type { LeaveGuard } from "../../navigation/navigation";
import { useOptionalLeaveGuard } from "../../navigation/navigation";
import { UnsavedQuestion } from "../../unsaved-work/unsaved-question";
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
  /** 8.16: what the step's primary button does ("Kabul et"), before the last step. Default "İleri". */
  nextLabel?: string;
  /**
   * 8.16: the step's own button already writes to the company's file (in `validate`), so it is greyed
   * with the reason while the program is read-only, as the finish is.
   */
  isWrite?: boolean;
  /**
   * 8.27: what this step is drawn or checked from (the free rooms of the days chosen before): the
   * step is not left forward until it has arrived, and neither is anything after it written.
   */
  reads?: readonly FormRead[];
};

type WizardProps = {
  /** The wizard's name ("Yeni kayıt", "Dönem kapatma"). */
  title: string;
  steps: readonly WizardStep[];
  /** The step on screen, when the program keeps it (a resumed draft). */
  stepIndex?: number;
  onStepChange?: (index: number) => void;
  /**
   * Runs after the last step validates. A rejection's sentence is shown; the wizard stays. With
   * `hasQuestions` it is given the questions answered with yes, to spread over what it sends.
   */
  onFinish: (yes: AcceptedAnswers) => void | Promise<void>;
  /**
   * 8.31: main may answer the finish with a question (`details.accept`): it is asked, and yes runs
   * `onFinish` again with that word. Only for a finish that sends `yes` on. Default false.
   */
  hasQuestions?: boolean;
  onCancel?: () => void;
  finishLabel?: string;
  /** Whether the user may go back to a step already done by its name in the list. Default true. */
  canJump?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /**
   * Something was entered (1.8): every way out asks first with the kit's `unsavedWork` question
   * (TASARIM §3): Vazgeç, Escape and, since 8.3, the menu, Back, a shortcut, the palette and the
   * window's own close. `onFinish` and `onCancel` move on without a question; a finish that only
   * opens another step of the job (a payment's dialog) sets this false once that has saved.
   */
  isDirty?: boolean;
  /**
   * 7.3: `false` for a wizard whose finish writes nothing to the company's file. Any other's
   * finish is greyed with the reason while the program is read-only. Default true.
   */
  isWrite?: boolean;
  /**
   * 8.27: what the finish writes from (`useLoad`'s answers), as `WriteFormDialog`'s: until every
   * one has arrived nothing is written, by the button, Enter or ⌘↵; the button says why and one that
   * failed stands above the foot with a way to read it again. The steps are walked meanwhile: a read
   * a step itself needs is that step's `reads`.
   */
  reads?: readonly FormRead[];
  /** 8.21: what the last step's foot says in the middle (a total). */
  footerNote?: ReactNode;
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

/** Where typing may begin in a step: ui's choices are buttons with the role of a combobox. */
const FIRST_FIELD = [
  "input:not([type=hidden])",
  "select",
  "textarea",
  "[role=combobox]",
]
  .map((field) => `${field}:not(:disabled)`)
  .concat("[contenteditable='true']")
  .join(", ");

/** What stands in the way of the finish's own move; the guard opens it for a save it asked for. */
type Gate = { readonly release: () => void; readonly hold: () => void };
const NO_GATE: Gate = { release: () => undefined, hold: () => undefined };

/** What answers a step by a press, not by typing: its button, choice, option or file. */
const ANSWERS =
  "button, a, select, [role=option], [role=radio], [role=checkbox], [role=switch]";

/**
 * The `sihirbaz` pattern: the steps as numbered boxes above a card with one step's fields at a
 * time, a check before every next step and the finish. Enter in a one-line field and ⌘↵ anywhere
 * go on (or finish; 6.0, TASARIM §5), a failed check focuses its first invalid field, ⌘⇧↵ goes back,
 * Escape cancels; a failed check or finish says why above the buttons and keeps the step. The
 * first field of a step takes the focus when it opens.
 */
const Wizard = ({
  title,
  steps,
  stepIndex,
  onStepChange,
  onFinish,
  hasQuestions = false,
  onCancel,
  finishLabel,
  canJump = true,
  isLoading = false,
  error = null,
  onRetry,
  isDirty = false,
  isWrite = true,
  reads = [],
  footerNote,
  testId,
}: WizardProps): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.wizard;
  const [ownIndex, setOwnIndex] = useState(0);
  const index = Math.max(0, Math.min(stepIndex ?? ownIndex, steps.length - 1));
  const [problem, setProblem] = useState<string | null>(null);
  /** How many times a check kept the step. */
  const [refusals, setRefusals] = useState(0);
  const [isBusy, setBusy] = useState(false);
  const isOnScreen = useOnScreen();
  const unreadableIn = useUnreadableCheck();
  const write = useAcceptQuestion();
  const [isAsking, setAsking] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const problemRef = useRef<HTMLDivElement>(null);
  const footerRef = useFooterClearance<HTMLElement>();
  const headingId = useId();
  const readOnly = useReadOnly() !== null;
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const nextStep = steps[index + 1];
  const isInShell = useInShell();
  // Every settings section is a card on one page, each with its own save: a wizard there adds a
  // second primary. A long flow gets its own page with one start button (TASARIM section 5).
  const settingsSection = useSettingsSection();
  useEffect(() => {
    if (settingsSection !== null && isDevelopment())
      // eslint-disable-next-line no-console -- a development build's warning to the program's author
      console.warn(
        `@handijitcom/app-kit: a Wizard is drawn inside the settings section "${settingsSection}". A settings section never holds a wizard: give the flow its own page and put one button that starts it in the section.`
      );
  }, [settingsSection]);

  const go = (next: number): void => {
    setProblem(null);
    setOwnIndex(next);
    onStepChange?.(next);
  };

  useEffect(() => {
    bodyRef.current?.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
  }, [index]);
  // 6.0 (TASARIM §5): the first field the check marked takes the focus. No field marked: the sentence
  // is all that says why the step stays, and in a step longer than the window it is under the fold.
  // Only once both are drawn: a busy computer draws them later than a timer runs.
  useEffect(() => {
    if (refusals > 0 && !focusFirstInvalid(bodyRef.current))
      problemRef.current?.scrollIntoView({ block: "nearest" });
  }, [refusals]);

  // The steps can be walked and read while the program is read-only; the finish writes, and a step that says so.
  const isWriting = isLast ? isWrite : step?.isWrite === true;
  const isLocked = readOnly && isWriting;
  // What is written stands on every step so far; a step only read through waits for its own reads.
  const sofar = [
    ...new Set([
      ...reads,
      ...steps.slice(0, index + 1).flatMap((each) => each.reads ?? []),
    ]),
  ];
  const awaited =
    isLast || step?.isWrite === true ? sofar : (step?.reads ?? []);
  const { reason } = useReadsLock(awaited);
  const { failures, retry } = useReadsLock(sofar);
  // After the step's first field took the focus, which brings that field into sight.
  const failureRef = useFailureInSight(
    failures.length > 0,
    reason !== null && failures.includes(reason) ? index : null
  );
  // What the sentence named may be put right: it goes, and the next İleri checks again.
  const onAnswer = (): void => {
    if (problem !== null && !isBusy) setProblem(null);
  };
  // The last step's finish is the page's save; a step before it has nothing to save yet.
  const canFinish =
    isLast && step !== undefined && !isBusy && !isLocked && reason === null;
  /** Goes on, or finishes; true once the finish is done. */
  const goOn = async (gate: Gate): Promise<boolean> => {
    if (step === undefined || isBusy || isLocked || reason !== null)
      return false;
    const unreadable = unreadableIn(bodyRef.current);
    if (unreadable !== null) {
      setProblem(unreadable);
      return false;
    }
    setBusy(true);
    setProblem(null);
    return Promise.resolve()
      .then(() => step.validate?.() ?? null)
      .then(async (missing) => {
        if (missing !== null) {
          setProblem(missing);
          setRefusals((count) => count + 1);
          return false;
        }
        if (!isLast) {
          go(index + 1);
          return false;
        }
        gate.release();
        if (hasQuestions)
          return (
            (await write(async (yes) => {
              await onFinish(yes);
              return true;
            })) === true
          );
        // A handler that asks nothing gets nothing: its own first parameter keeps its default.
        await (onFinish as () => void | Promise<void>)();
        return true;
      })
      .catch((cause: unknown) => {
        const refusal = failureText(title, cause);
        setProblem(refusal);
        // The page that would say it was left while it was being written.
        if (!isOnScreen()) toast.error(refusal);
        return false;
      })
      .finally(() => {
        // Still here: a refused finish, or one that goes on in a dialog. Leaving asks again.
        gate.hold();
        setBusy(false);
      });
  };
  // Asked only inside a provider, which has `proceed` and `stay`. It opens for its own save.
  const guard = useOptionalLeaveGuard(
    isDirty,
    canFinish ? () => goOn(NO_GATE) : undefined
  ) as LeaveGuard & ReturnType<typeof useOptionalLeaveGuard>;
  const forward = (): Promise<boolean> => goOn(guard);

  // Offered only past the first step and while nothing is being checked.
  const back = (): void => {
    go(index - 1);
  };

  const leave = (): void => {
    setAsking(false);
    guard.release();
    onCancel?.();
    guard.hold();
  };
  const cancel = (): void => {
    if (isDirty) setAsking(true);
    else leave();
  };

  const cancelButton =
    onCancel === undefined ? undefined : (
      <Button
        type="button"
        variant={UIVariant.SECONDARY}
        size={UISize.MEDIUM}
        onClick={cancel}
      >
        {words.cancel}
      </Button>
    );

  const onShortcut = useShortcuts([
    { shortcut: "Mod+Enter", run: () => void forward() },
    { shortcut: "Mod+Shift+Enter", run: back, isEnabled: index > 0 && !isBusy },
    {
      shortcut: "Escape",
      run: cancel,
      isEnabled: onCancel !== undefined,
    },
  ]);
  // 6.0 (TASARIM §5): Enter in a one-line field is İleri, on the last step the finish.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !hasOpenDialog() &&
      isMainActionKey(event)
    ) {
      event.preventDefault();
      void forward();
      return;
    }
    onShortcut(event);
  };

  return (
    <PatternState
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEmpty={steps.length === 0}
    >
      {/*
        Inside `AppShell` the job is named over its steps, where every page has its name, and Vazgeç
        stands in the top bar. Outside a shell its host names the job (a dialog, the first run) and
        Vazgeç opens the foot.
      */}
      {isInShell && <ShellBar actions={cancelButton} />}
      <div className="hd-wizard" data-testid={testId} onKeyDown={onKeyDown}>
        {isInShell && <TemplateHeader title={title} />}
        {/* One step is no list of steps: "Adım 1 / 1" says nothing. */}
        {steps.length > 1 && (
          <ol className="hd-wizard__steps" aria-label={words.steps}>
            {steps.map((item, position) => {
              const state =
                position < index
                  ? "done"
                  : position === index
                    ? "current"
                    : "next";
              const content = (
                <>
                  <span className="hd-wizard__mark" aria-hidden="true">
                    {state === "done" ? <Check2 /> : position + 1}
                  </span>
                  <span className="hd-wizard__step-text">
                    <span className="hd-wizard__count">
                      {words.step(
                        (position + 1).toLocaleString(locale),
                        steps.length.toLocaleString(locale)
                      )}
                    </span>
                    <span className="hd-wizard__step-name">
                      {item.isOptional === true
                        ? `${item.label} (${words.optional})`
                        : item.label}
                    </span>
                  </span>
                </>
              );
              return (
                <li
                  key={item.id}
                  className="hd-wizard__step"
                  data-state={state}
                  aria-current={state === "current" ? "step" : undefined}
                >
                  {state === "done" && canJump ? (
                    <button
                      type="button"
                      className="hd-wizard__step-button"
                      onClick={() => go(position)}
                    >
                      {content}
                    </button>
                  ) : (
                    <span className="hd-wizard__step-button">{content}</span>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        <section className="hd-wizard__card" aria-labelledby={headingId}>
          {/* 8.16: the step's name is read in the steps above; the card's own is for a screen reader. */}
          <h2 id={headingId} className="hd-visually-hidden">
            {step?.label}
          </h2>
          {step?.description !== undefined && (
            <p className="hd-wizard__description">{step.description}</p>
          )}
          <div
            ref={bodyRef}
            className="hd-wizard__fields"
            onInput={onAnswer}
            onClick={({ target }) => {
              if ((target as Element).closest(ANSWERS) !== null) onAnswer();
            }}
          >
            <CardScope>{step?.render()}</CardScope>
          </div>
          {failures.length > 0 && (
            <div ref={failureRef} className="hd-wizard__problem">
              <ReadsFailure failures={failures} retry={retry} />
            </div>
          )}
          {problem !== null && (
            <div ref={problemRef} className="hd-wizard__problem">
              <Alert tone="danger">{problem}</Alert>
            </div>
          )}
          {/*
            TASARIM §3, the canvas: the card's foot, Geri at the left (not on the first step), the
            next step's name in the middle, İleri at the right. A click while a step is checked is
            ignored; the primary shows it waits.
          */}
          <footer ref={footerRef} className="hd-wizard__footer">
            <span className="hd-wizard__start">
              {!isInShell && cancelButton}
              {index > 0 && (
                <Button
                  type="button"
                  variant={UIVariant.SECONDARY}
                  size={UISize.MEDIUM}
                  onClick={() => {
                    if (!isBusy) back();
                  }}
                >
                  {words.back}
                </Button>
              )}
            </span>
            <span className="hd-wizard__next">
              {nextStep === undefined
                ? footerNote
                : words.nextStep(nextStep.label)}
            </span>
            <WriteButton
              type="button"
              variant={UIVariant.PRIMARY}
              size={UISize.MEDIUM}
              isWrite={isWriting}
              reads={awaited}
              isLoading={isBusy}
              onClick={() => void forward()}
            >
              {isLast
                ? (finishLabel ?? words.finish)
                : (step?.nextLabel ?? words.next)}
            </WriteButton>
          </footer>
        </section>
      </div>
      {isAsking && (
        <UnsavedQuestion
          onStay={() => setAsking(false)}
          onLeave={leave}
          onSave={
            canFinish
              ? () => {
                  // Closed first: the field a refused finish goes to takes the focus. The finish
                  // leaves the page itself, as "Bitir" does.
                  flushSync(() => setAsking(false));
                  void forward();
                }
              : undefined
          }
        />
      )}
      {guard.isAsking && (
        <UnsavedQuestion
          onStay={guard.stay}
          onLeave={guard.proceed}
          onSave={guard.saveAndProceed ?? undefined}
        />
      )}
    </PatternState>
  );
};

export type { WizardProps, WizardStep };
export { Wizard, WIZARD_KEYS };
