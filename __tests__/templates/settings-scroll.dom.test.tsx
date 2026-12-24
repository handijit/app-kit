import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { AppKitProvider, SettingsPage } from "../../lib/react";
import type { SettingsSectionId } from "../../lib/react";
import { renderUi } from "../react-screens/ui";

// 8.17: the list at the left follows the cards that are scrolled. jsdom lays nothing out: a pane
// 600 high over five cards, the last two short, is stubbed.
const CARDS: readonly [SettingsSectionId, string, height: number][] = [
  ["company", "Firma", 700],
  ["messages", "Mesaj metinleri", 500],
  ["backup", "Yedekleme", 400],
  ["sample", "Örnek veri", 100],
  ["license", "Lisans", 100],
];
const HEIGHT = 600;
const TOTAL = CARDS.reduce((sum, [, , height]) => sum + height, 0);

const rect = (top: number): DOMRect => ({ top }) as DOMRect;
const chosen = (): string | null =>
  document.querySelector('[data-section][aria-current="page"]')?.textContent ??
  null;

const onSelect = vi.fn();

const Page = ({ start }: { start: SettingsSectionId }): ReactElement => {
  const [current, setCurrent] = useState(start);
  return (
    <AppKitProvider>
      <div data-testid="pane" style={{ overflowY: "auto" }}>
        <SettingsPage
          sections={CARDS.map(([id]) => ({ id, content: <p>{id}</p> }))}
          current={current}
          onSelect={(id) => {
            onSelect(id);
            setCurrent(id);
          }}
        />
      </div>
    </AppKitProvider>
  );
};

const pane = (): HTMLElement => screen.getByTestId("pane");
const scrollTo = (top: number): void => {
  pane().scrollTop = top;
  act(() => {
    fireEvent.scroll(pane());
  });
};

const draw = (start: SettingsSectionId = "company"): void => {
  renderUi(<Page start={start} />);
  const node = pane();
  Object.defineProperties(node, {
    clientHeight: { value: HEIGHT },
    scrollHeight: { value: TOTAL, configurable: true },
  });
  node.getBoundingClientRect = () => rect(0);
  let above = 0;
  for (const [id, , height] of CARDS) {
    const top = above;
    const card = document.getElementById(`hd-settings-${id}`) as HTMLElement;
    card.getBoundingClientRect = () => rect(top - node.scrollTop);
    above += height;
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  onSelect.mockClear();
  Element.prototype.scrollTo = vi.fn() as never;
});
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(Element.prototype, "scrollTo");
});

describe("the settings list follows the scroll (8.17)", () => {
  test("every section is marked on the way down and up, the short last ones too", () => {
    draw();
    const seen: (string | null)[] = [chosen()];
    const max = TOTAL - HEIGHT;
    for (let top = 0; top <= max; top += 10) {
      scrollTo(top);
      if (chosen() !== seen.at(-1)) seen.push(chosen());
    }
    expect(seen).toEqual(CARDS.map(([, name]) => name));

    scrollTo(0);
    expect(chosen()).toBe("Firma");
    // Only the mark: the route is not replaced by a scroll.
    expect(onSelect).not.toHaveBeenCalled();
  });

  test("a chosen section stays marked while its scroll passes the others, and after it", () => {
    draw();
    fireEvent.click(screen.getByRole("button", { name: "Lisans" }));
    for (const top of [100, 700, 1100, TOTAL - HEIGHT]) {
      scrollTo(top);
      expect(chosen()).toBe("Lisans");
    }
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(chosen()).toBe("Lisans");

    // The user's own scroll takes over, and the same section can be chosen again.
    fireEvent.wheel(pane());
    scrollTo(0);
    expect(chosen()).toBe("Firma");
    fireEvent.click(screen.getByRole("button", { name: "Lisans" }));
    expect(chosen()).toBe("Lisans");
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  test("a page that fits keeps the chosen section", () => {
    draw("messages");
    Object.defineProperty(pane(), "scrollHeight", { value: HEIGHT });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    scrollTo(0);
    expect(chosen()).toBe("Mesaj metinleri");
  });
});
