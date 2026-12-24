import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  ERASE_TEXTS,
  TEXT_SIZE_TEXTS,
  TextSizeSettings,
} from "../../lib/program-react";
import { EraseAll } from "../../lib/program-react/backup/erase-all";
import {
  keepInPlace,
  SETTLE_MS,
} from "../../lib/program-react/settings/keep-in-place";
import {
  OwnSettingsSectionsContext,
  ReadOnlyProvider,
  SettingsPage,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { programWith, renderProgram } from "./engine-support";

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};
const press = async (name: string, scope = screen): Promise<void> => {
  fireEvent.click(scope.getByRole("button", { name }));
  await settle();
};
const size = (name: string): HTMLElement => screen.getByRole("radio", { name });

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    }
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Yazı boyutu", () => {
  test("shows the kept size and applies a new one at once", async () => {
    const program = programWith({
      "program:text-size": "large",
      "program:set-text-size": "small",
    });
    renderProgram(program, <TextSizeSettings />);
    await settle();
    expect(size("Büyük").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(size("Küçük"));
    await settle();
    expect(size("Küçük").getAttribute("aria-checked")).toBe("true");
    expect(program.inputs("program:set-text-size")).toEqual([
      { size: "small" },
    ]);
    expect(await violationsInBothThemes(document.body)).toEqual([]);
  });

  test("goes back to the old size when it was not kept", async () => {
    renderProgram(
      programWith({
        "program:text-size": "normal",
        "program:set-text-size": () => {
          throw new Error("x");
        },
      }),
      <TextSizeSettings />
    );
    await settle();
    fireEvent.click(size("Çok büyük"));
    await settle();
    expect(size("Normal").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(TEXT_SIZE_TEXTS.failed)).toBeTruthy();
  });

  test("stands in every program's Ayarlar, once", () => {
    const page = (id: "display" | "license") => (
      <OwnSettingsSectionsContext.Provider
        value={[{ id: "display", content: "ortak" }]}
      >
        <SettingsPage
          sections={[{ id, content: "programın" }]}
          current={id}
          onSelect={vi.fn()}
        />
      </OwnSettingsSectionsContext.Provider>
    );
    const view = renderProgram(programWith({}), page("license"));
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((node) => node.textContent)
    ).toEqual(["Görünüm", "Lisans"]);
    view.unmount();
    renderProgram(programWith({}), page("display"));
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(screen.queryByText("ortak")).toBeNull();
  });
});

describe("the pressed size stays where it is", () => {
  afterEach(() => vi.useRealTimers());

  test.each([
    ["in the part that scrolls", true],
    ["in a page that scrolls whole", false],
  ])("%s", (_name, isInside) => {
    vi.useFakeTimers();
    const { container } = render(
      <div style={{ overflowY: isInside ? "auto" : "visible" }}>
        <button type="button">Büyük</button>
      </div>
    );
    const outer = container.firstElementChild as HTMLElement;
    const scroller = isInside ? outer : document.documentElement;
    Object.defineProperty(outer, "scrollHeight", { value: 900 });
    Object.defineProperty(outer, "clientHeight", { value: 300 });
    const button = screen.getByRole("button");
    let top = 200;
    vi.spyOn(button, "getBoundingClientRect").mockImplementation(
      () => ({ top: top - scroller.scrollTop }) as DOMRect
    );
    scroller.scrollTop = 0;
    keepInPlace(button);
    top = 260;
    fireEvent(window, new Event("resize"));
    expect(scroller.scrollTop).toBe(60);
    top = 300;
    vi.advanceTimersByTime(SETTLE_MS);
    expect(scroller.scrollTop).toBe(100);
    // The person scrolls on by hand from there.
    top = 500;
    fireEvent(window, new Event("resize"));
    expect(scroller.scrollTop).toBe(100);
    scroller.scrollTop = 0;
  });

  test.each(["pointerdown", "wheel", "keydown"])(
    "sentinel: lets go at the person's next %s: the section they went to stays where it is",
    (move) => {
      vi.useFakeTimers();
      render(<button type="button">Büyük</button>);
      const button = screen.getByRole("button");
      const scroller = document.documentElement;
      let top = 200;
      vi.spyOn(button, "getBoundingClientRect").mockImplementation(
        () => ({ top: top - scroller.scrollTop }) as DOMRect
      );
      scroller.scrollTop = 0;
      keepInPlace(button);
      fireEvent(button, new Event(move, { bubbles: true }));
      top = 900;
      fireEvent(window, new Event("resize"));
      vi.advanceTimersByTime(SETTLE_MS);
      expect(scroller.scrollTop).toBe(0);
    }
  );
});

describe("Tüm verileri sil", () => {
  const open = async (
    answers: Record<string, unknown> = {},
    { isEncrypted = false } = {}
  ) => {
    const program = programWith({
      "backup:erase-summary": { files: 86 },
      "backup:erase-all": { erased: true },
      ...answers,
    });
    const reopen = vi.fn();
    renderProgram(
      program,
      <EraseAll
        client={program.client}
        isEncrypted={isEncrypted}
        reopen={reopen}
      />
    );
    await press(ERASE_TEXTS.button);
    return { program, reopen };
  };
  const type = (value: string): void => {
    fireEvent.change(screen.getByLabelText(ERASE_TEXTS.typeLabel), {
      target: { value },
    });
  };

  test.each(["SİL", "sil", "SIL", "Sil", " sıl  "])(
    "takes the word as it can be typed: %j",
    async (word) => {
      const { reopen } = await open();
      await press(ERASE_TEXTS.next);
      type(word);
      await press(ERASE_TEXTS.confirm);
      expect(reopen).toHaveBeenCalledTimes(1);
    }
  );

  test("says what goes and what stays, then wants the word", async () => {
    const { program, reopen } = await open();
    expect(screen.getByText(ERASE_TEXTS.records)).toBeTruthy();
    expect(screen.getByText("86 fotoğraf ve ek dosya")).toBeTruthy();
    expect(screen.getByText(ERASE_TEXTS.stays)).toBeTruthy();
    expect(await violationsInBothThemes(document.body)).toEqual([]);
    await press(ERASE_TEXTS.next);
    await press(ERASE_TEXTS.confirm);
    expect(screen.getByText(ERASE_TEXTS.typeError)).toBeTruthy();
    expect(program.inputs("backup:erase-all")).toEqual([]);
    type(" sil ");
    expect(screen.queryByText(ERASE_TEXTS.typeError)).toBeNull();
    expect(await violationsInBothThemes(document.body)).toEqual([]);
    await press(ERASE_TEXTS.confirm);
    expect(program.inputs("backup:erase-all")).toEqual([
      { areMissingAccepted: false },
    ]);
    expect(reopen).toHaveBeenCalledTimes(1);
  });

  test("leaves everything at either question", async () => {
    const { program } = await open(
      { "backup:erase-summary": { files: 0 } },
      { isEncrypted: true }
    );
    expect(screen.queryByText(/ek dosya/u)).toBeNull();
    expect(
      screen.getByText(`${ERASE_TEXTS.stays} ${ERASE_TEXTS.codeStays}`)
    ).toBeTruthy();
    await press("Vazgeç");
    await press(ERASE_TEXTS.button);
    await press(ERASE_TEXTS.next);
    await press("Vazgeç");
    expect(program.inputs("backup:erase-all")).toEqual([]);
  });

  test("asks once more for the files a backup could not take", async () => {
    const names = ["a", "b", "c", "d", "e", "f"];
    const answers = [
      { erased: false, missing: names },
      { erased: true, areFilesLeft: true },
    ];
    const { program, reopen } = await open({
      "backup:erase-all": () => answers.shift(),
    });
    await press(ERASE_TEXTS.next);
    type("SİL");
    await press(ERASE_TEXTS.confirm);
    expect(screen.getByText(ERASE_TEXTS.missing(names))).toBeTruthy();
    expect(ERASE_TEXTS.missing(names)).toContain("a, b, c, d, e ve 1 dosya");
    expect(ERASE_TEXTS.missing(["a"])).toContain("silinmedi: a. Yine");
    expect(reopen).not.toHaveBeenCalled();
    await press(ERASE_TEXTS.confirm);
    expect(program.inputs("backup:erase-all")).toEqual([
      { areMissingAccepted: false },
      { areMissingAccepted: true },
    ]);
    expect(reopen).toHaveBeenCalledTimes(1);
    expect(screen.getByText(ERASE_TEXTS.filesLeft)).toBeTruthy();
  });

  test.each([
    [
      "main's sentence",
      { erased: false, refusal: { code: "X", message: "Diskte yer yok." } },
      "Diskte yer yok.",
    ],
    ["its own without one", { erased: false }, ERASE_TEXTS.failed],
    [
      "its own for a fault",
      () => {
        throw new Error("x");
      },
      ERASE_TEXTS.failed,
    ],
  ])("says why nothing was deleted: %s", async (_name, answer, sentence) => {
    const { reopen } = await open({ "backup:erase-all": answer });
    await press(ERASE_TEXTS.next);
    type("SİL");
    await press(ERASE_TEXTS.confirm);
    const dialog = screen.getByTestId("erase-last");
    expect(within(dialog).getByText(sentence)).toBeTruthy();
    expect(reopen).not.toHaveBeenCalled();
  });

  test("does not ask when it cannot say what would go", async () => {
    await open({
      "backup:erase-summary": () => {
        throw new Error("x");
      },
    });
    expect(screen.queryByRole("button", { name: ERASE_TEXTS.next })).toBeNull();
    expect(screen.getByText(ERASE_TEXTS.failed)).toBeTruthy();
  });

  test("is locked while the program is read-only", async () => {
    const program = programWith({});
    renderProgram(
      program,
      <ReadOnlyProvider
        notice={{ message: "Lisans bitti.", tooltip: "Lisans bitti." }}
      >
        <EraseAll client={program.client} isEncrypted={false} />
      </ReadOnlyProvider>
    );
    await settle();
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: ERASE_TEXTS.button,
      }).disabled
    ).toBe(true);
  });

  test("opens the page anew without what it kept", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    localStorage.setItem("hd-draft:x", "1");
    const program = programWith({
      "backup:erase-summary": { files: 0 },
      "backup:erase-all": { erased: true },
    });
    renderProgram(
      program,
      <EraseAll client={program.client} isEncrypted={false} />
    );
    await press(ERASE_TEXTS.button);
    await press(ERASE_TEXTS.next);
    type("SİL");
    await press(ERASE_TEXTS.confirm);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(0);
    vi.unstubAllGlobals();
  });
});
