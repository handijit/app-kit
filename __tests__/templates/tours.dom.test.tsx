import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
  GuidedTourRunner,
  HelpPanel,
  TOUR_OPEN_WAIT_MS,
  TourOffer,
  tourSteps,
} from "../../lib/react";
import type { GuidedTour } from "../../lib/react";
import { renderUi } from "../react-screens/ui";

// TASARIM §11 "Rehber turları": a general tour and one per main task,
// started from Yardım; the first start offers the general one.

type Route = { view: string };

const TOUR: GuidedTour<Route> = {
  id: "general",
  title: "Programı tanıyın",
  summary: "Menüler ve günlük iş.",
  steps: [
    { id: "menu", target: null, title: "Menü", content: "Soldaki menü." },
    {
      id: "orders",
      target: "#orders",
      title: "Siparişler",
      content: "Siparişler burada.",
      route: { view: "orders" },
    },
  ],
};

describe("tourSteps", () => {
  test("opens a step's screen when the tour gets there, and leaves a step without one alone", () => {
    const navigate = vi.fn();
    const steps = tourSteps(TOUR, navigate);
    expect(steps[0]).toEqual(TOUR.steps[0]);
    expect("route" in (steps[1] as object)).toBe(false);
    steps[1]?.onEnter?.();
    expect(navigate).toHaveBeenCalledWith({ view: "orders" });
  });

  test("clicks a step's `open` element once the route's screen shows it (a record's page)", () => {
    vi.useFakeTimers();
    try {
      const navigate = vi.fn();
      const opened = vi.fn();
      const [step] = tourSteps<Route>(
        {
          id: "record",
          title: "Kayıt",
          steps: [
            {
              id: "record",
              target: "#record",
              title: "Kayıt",
              content: "Kaydın sayfası.",
              route: { view: "orders" },
              open: "#first-row",
            },
          ],
        },
        navigate
      );
      step?.onEnter?.();
      expect(navigate).toHaveBeenCalledWith({ view: "orders" });
      vi.advanceTimersByTime(500);
      expect(opened).not.toHaveBeenCalled();
      const row = document.createElement("button");
      row.id = "first-row";
      row.addEventListener("click", opened);
      document.body.append(row);
      vi.advanceTimersByTime(100);
      expect(opened).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(TOUR_OPEN_WAIT_MS);
      expect(opened).toHaveBeenCalledTimes(1);
      row.remove();
    } finally {
      vi.useRealTimers();
    }
  });

  test("points at what is on view, not at its like in a tab left open behind", () => {
    document.body.innerHTML = `
      <div hidden><header class="head" id="behind"></header></div>
      <div><header class="head" id="seen"></header></div>`;
    const at = (target: GuidedTour<Route>["steps"][number]["target"]) => {
      const step = { id: "head", target, title: "Kayıt", content: "Kayıt." };
      const [aimed] = tourSteps<Route>(
        { id: "tour", title: "Tur", steps: [step] },
        vi.fn()
      );
      return (aimed?.target as () => Element | null)();
    };
    expect(at(".head")?.id).toBe("seen");
    expect(at(() => document.querySelector("#seen"))?.id).toBe("seen");
    expect(at(".gone")).toBeNull();
    document.body.innerHTML = "";
  });

  test("gives up on an `open` element that never comes (an empty list)", () => {
    vi.useFakeTimers();
    let looks = 0;
    try {
      const [step] = tourSteps<Route>(
        {
          id: "record",
          title: "Kayıt",
          steps: [
            {
              id: "record",
              target: "#record",
              title: "Kayıt",
              content: "Kaydın sayfası.",
              // An empty list first, then a getter that breaks: neither clicks nor throws.
              open: () => {
                looks += 1;
                if (looks === 1) return undefined;
                throw new Error("no list");
              },
            },
          ],
        },
        vi.fn()
      );
      step?.onEnter?.();
      vi.advanceTimersByTime(TOUR_OPEN_WAIT_MS + 200);
      expect(looks).toBeGreaterThan(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("GuidedTourRunner", () => {
  test("runs a tour and closes; with none it draws nothing", () => {
    const close = vi.fn();
    const { rerender } = renderUi(
      <GuidedTourRunner<Route>
        tour={TOUR}
        onNavigate={vi.fn()}
        onClose={close}
      />
    );
    expect(screen.getByRole("dialog", { name: "Menü" })).toBeTruthy();
    expect(screen.getByTestId("guided-tour").hasAttribute("data-ui-tour")).toBe(
      true
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).toHaveBeenCalled();
    rerender(
      <GuidedTourRunner<Route>
        tour={null}
        onNavigate={vi.fn()}
        onClose={close}
      />
    );
    expect(screen.queryByTestId("guided-tour")).toBeNull();
  });
});

describe("TourOffer", () => {
  test("offers the general tour once: start or later", async () => {
    const start = vi.fn();
    const later = vi.fn();
    renderUi(<TourOffer isOpen onStart={start} onLater={later} />);
    expect(
      screen.getByRole("heading", { name: "Programı birlikte tanıyalım mı?" })
    ).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Turu başlat" }));
    });
    expect(start).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sonra" }));
    expect(later).toHaveBeenCalled();
  });
});

describe("HelpPanel's tours", () => {
  test("lists the tours first and starts one; a search hides them", () => {
    const start = vi.fn();
    renderUi(
      <HelpPanel<Route>
        isOpen
        onClose={vi.fn()}
        topics={[]}
        tours={[TOUR, { id: "intake", title: "Araç kabul" }]}
        onStartTour={start}
      />
    );
    expect(
      screen.getByRole("heading", { name: "Rehber turları" })
    ).toBeTruthy();
    const button = screen.getByRole("button", { name: /Programı tanıyın/ });
    expect(button.getAttribute("data-qa-tour")).toBe("general");
    expect(button.getAttribute("data-qa-tour-title")).toBe("Programı tanıyın");
    expect(screen.getByRole("button", { name: "Araç kabul" })).toBeTruthy();
    fireEvent.click(button);
    expect(start).toHaveBeenCalledWith("general");
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "kabul" },
    });
    expect(
      screen.queryByRole("heading", { name: "Rehber turları" })
    ).toBeNull();
  });
});
