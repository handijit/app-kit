import { useEffect, useMemo, useRef } from "react";

/** What is plainly missing before anything is asked. */
type FieldProblem = { readonly field: string; readonly message: string };

/** ui's `Field`, which holds a control and its error. */
const FIELD = "[data-ui-form-field]";
/** What holds an answer: a native control, a drawn one, a picture, a line of a list. */
const HOLDERS =
  "input, textarea, select, [role=combobox], [role=radio], [role=checkbox], [role=switch], [aria-pressed], img, tr, li:not([role])";
/** What may bring an answer; a list opened from a field may be drawn outside its form. */
const EVENTS = ["input", "change", "click", "keyup"] as const;

/** All an answer may stand in: what is typed, ticked, pressed, chosen or drawn. */
const valueOf = (element: Element): readonly unknown[] => {
  const { checked, src, value } = element as Partial<HTMLInputElement>;
  return [
    value,
    checked,
    src,
    element.getAttribute("aria-checked"),
    element.getAttribute("aria-pressed"),
    element.matches("button, [role=combobox]") ? element.textContent : null,
  ];
};

/** Every answer inside, in order. */
const read = (boxes: readonly Element[]): string =>
  JSON.stringify(
    boxes.map((box) => Array.from(box.querySelectorAll(HOLDERS)).map(valueOf))
  );

type Mark = {
  readonly field: string;
  /** Where the problem is drawn; the whole page for one drawn outside a `Field`. */
  readonly boxes: readonly Element[];
  readonly isOwn: boolean;
  readonly before: string;
};

const markOf = ({ field, message }: FieldProblem): Mark => {
  const own = Array.from(document.querySelectorAll(FIELD)).filter((box) =>
    Array.from(box.querySelectorAll("[role=alert]")).some(
      ({ textContent }) => textContent === message
    )
  );
  const boxes = own.length > 0 ? own : [document.body];
  return { field, boxes, isOwn: own.length > 0, before: read(boxes) };
};

/**
 * Tells which refused fields were answered since their problems were drawn (8.27.1), typed or
 * chosen: a problem is not said under a field that was put right. Each is known by the `Field` that
 * draws its message; one drawn elsewhere (over a list of rows) goes with any answer.
 * `problems` is the same array until they change.
 */
const useAnsweredFields = (
  problems: readonly FieldProblem[],
  onAnswered: (fields: readonly string[]) => void
): void => {
  const marks = useRef<readonly Mark[]>([]);
  const tell = useRef(onAnswered);

  const check = useRef((isAnswer: boolean): void => {
    const answered = marks.current
      .filter(
        ({ boxes, isOwn, before }) =>
          (isOwn || isAnswer) && read(boxes) !== before
      )
      .map(({ field }) => field);
    if (answered.length > 0) tell.current(answered);
  });

  // A value the program sets later (a card added and then chosen) comes with a drawing only.
  useEffect(() => {
    tell.current = onAnswered;
    check.current(false);
  });
  useEffect(() => {
    if (problems.length === 0) return undefined;
    // A field says its first problem.
    marks.current = problems
      .filter(
        ({ field }, index) =>
          problems.findIndex((each) => each.field === field) === index
      )
      .map(markOf);
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Compared once the event is over: by then the answer is drawn.
    const listen = (): void => {
      timer ??= setTimeout(() => {
        timer = undefined;
        check.current(true);
      }, 0);
    };
    for (const type of EVENTS) document.addEventListener(type, listen, true);
    return () => {
      marks.current = [];
      clearTimeout(timer);
      for (const type of EVENTS)
        document.removeEventListener(type, listen, true);
    };
  }, [problems]);
};

type Errors = Readonly<Record<string, string>>;

/** The same for a form that keeps its errors by field. */
const useAnsweredErrors = (
  errors: Errors,
  setErrors: (errors: Errors) => void
): void => {
  const problems = useMemo(
    () =>
      Object.entries(errors).map(([field, message]) => ({ field, message })),
    [errors]
  );
  useAnsweredFields(problems, (answered) =>
    setErrors(
      Object.fromEntries(
        Object.entries(errors).filter(([field]) => !answered.includes(field))
      )
    )
  );
};

export type { FieldProblem };
export { useAnsweredErrors, useAnsweredFields };
