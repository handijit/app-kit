import { formatMoney, standsAt } from "@handijitcom/app-kit";
import type {
  ProgramBridge,
  ProgramClient,
  RouteLike,
} from "@handijitcom/app-kit";
import {
  DataRoundContext,
  useAppKit,
  useFooterClearance,
  useNavigation,
} from "@handijitcom/app-kit/react";
import { asKurus } from "@handijitcom/decimal";
import { formatNumber } from "@handijitcom/ui";
import { useContext, useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

/** A figure at the window's foot and the list it is the count or the sum of. */
type BarItem<Route extends RouteLike> = {
  readonly id: string;
  /** "Açık adisyon tutarı". */
  readonly label: string;
  /** `money`: whole kuruş, hidden by "Gizle". */
  readonly kind: "count" | "money";
  /** The list the figure is of, with its filter and its section. */
  readonly open: Route;
  /** A figure over 0 waits for someone ("Azalan parça") and is drawn as a warning. */
  readonly isWarning?: boolean;
};

/** The strip of figures under every screen (`ProgramFrame` `bar`). Keep it stable (a module constant). */
type ProgramBar<Route extends RouteLike> = {
  readonly items: readonly BarItem<Route>[];
  /**
   * The figures by their item's `id`, each from the query of the list it opens; null: not known.
   * `run` calls a channel of the program (`ProgramClient.run`).
   */
  readonly read: (
    run: ProgramClient["run"]
  ) => Promise<Readonly<Record<string, number | null>>>;
};

const HIDDEN_KEY = "hd-bar-amounts-hidden";
/** What stands for a figure that has not been read. */
const UNKNOWN = "—";
const DAY_CHECK_MS = 30_000;

/** The figures: read at first, after every write, and when the day turns; a failed read keeps the last. */
const useFigures = <Route extends RouteLike>(
  { read }: ProgramBar<Route>,
  run: ProgramClient["run"],
  listen: ProgramBridge["on"]
): Readonly<Record<string, number | null>> => {
  // A restore, and a write of the program's other window.
  const round = useContext(DataRoundContext);
  const [writes, setWrites] = useState(0);
  const [figures, setFigures] = useState<
    Readonly<Record<string, number | null>>
  >({});
  const asked = useRef(0);
  const again = (): void => setWrites((count) => count + 1);
  useEffect(() => listen?.("program:wrote", again), [listen]);
  useEffect(() => {
    let day = new Date().toDateString();
    // A timer to midnight would stop with a sleeping computer.
    const timer = setInterval(() => {
      const now = new Date().toDateString();
      if (now === day) return;
      day = now;
      again();
    }, DAY_CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    asked.current += 1;
    const mine = asked.current;
    read(run).then(
      (answer) => {
        if (mine === asked.current) setFigures(answer);
      },
      () => undefined
    );
  }, [read, run, round, writes]);
  return figures;
};

/** Whether the amounts are hidden, as this computer was left. */
const useHiddenAmounts = (): [boolean, () => void] => {
  const [isHidden, setHidden] = useState(
    () => localStorage.getItem(HIDDEN_KEY) !== null
  );
  return [
    isHidden,
    () => {
      if (isHidden) localStorage.removeItem(HIDDEN_KEY);
      else localStorage.setItem(HIDDEN_KEY, "1");
      setHidden(!isHidden);
    },
  ];
};

/** The figures the owner keeps an eye on, each opening the list it is of. */
const StatusBar = <Route extends RouteLike>({
  bar,
  run,
  listen,
}: {
  bar: ProgramBar<Route>;
  run: ProgramClient["run"];
  listen: ProgramBridge["on"];
}): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.shell;
  const { navigate, route } = useNavigation<Route>();
  const figures = useFigures(bar, run, listen);
  const [isHidden, toggle] = useHiddenAmounts();
  const ref = useFooterClearance<HTMLElement>();
  const hasMoney = bar.items.some(({ kind }) => kind === "money");
  const valueOf = ({ id, kind }: BarItem<Route>): ReactElement | string => {
    const figure = figures[id] ?? null;
    if (figure === null) return UNKNOWN;
    if (kind === "count") return formatNumber(figure);
    return isHidden ? (
      <>
        <span aria-hidden="true">••••</span>
        <span className="hd-visually-hidden">{words.hiddenAmount}</span>
      </>
    ) : (
      formatMoney(asKurus(figure))
    );
  };
  return (
    // A `<footer>` inside `main` has no role: its name would be read by nobody.
    <section ref={ref} className="hd-status-bar" aria-label={words.statusBar}>
      <ul className="hd-status-bar__items">
        {bar.items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="hd-status-bar__item"
              // Its list is on view: pressing it leads nowhere else.
              aria-current={standsAt(route, item.open) ? "page" : undefined}
              onClick={() => navigate(item.open)}
            >
              <span>{item.label}</span>{" "}
              <strong
                className="hd-status-bar__value"
                data-warning={
                  item.isWarning === true && (figures[item.id] ?? 0) > 0
                    ? ""
                    : undefined
                }
              >
                {valueOf(item)}
              </strong>
            </button>
          </li>
        ))}
      </ul>
      {hasMoney && (
        <button type="button" className="hd-status-bar__hide" onClick={toggle}>
          {isHidden ? words.showAmounts : words.hideAmounts}
        </button>
      )}
    </section>
  );
};

export type { BarItem, ProgramBar };
export { StatusBar };
