import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { toast } from "@handijitcom/ui";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { pageRequests } from "../../lib/index";
import {
  AppKitProvider,
  answerLossQuestion,
  askBeforeLosingWork,
  hasUnsavedWork,
  LeaveQuestion,
  NavigationProvider,
  RecordPage,
  resetLossAcceptance,
  signInKeepingWork,
  UnsavedWorkGuard,
  useLeaveGuard,
  useLossQuestion,
  useNavigation,
  useUnsavedWork,
  WriteFormDialog,
} from "../../lib/react";
import type { SaveWork } from "../../lib/react";
import { UnsavedQuestion } from "../../lib/react/unsaved-work/unsaved-question";
import { saveAtLossQuestion } from "../../lib/react/unsaved-work/unsaved-work";
import { violationsInBothThemes } from "../support/dom";
import { Main } from "./support";

/** A screen holding unsaved changes while `isDirty`. */
const Work = ({ isDirty, save }: { isDirty: boolean; save?: SaveWork }) => {
  useUnsavedWork(isDirty, save);
  return null;
};

const unload = (): Event => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event;
};

beforeEach(() => {
  // ui's dialog restores the page's scroll when it closes; jsdom has no scrolling.
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  act(() => {
    answerLossQuestion(false);
  });
  resetLossAcceptance();
});

/** A screen of its own draft with the menu beside it. */
const Drafting = ({ isDirty }: { isDirty: boolean }) => {
  const { navigate, route } = useNavigation<{ view: string }>();
  return (
    <>
      <button onClick={() => navigate({ view: "menu" })}>Menü</button>
      <p>{route.view}</p>
      <LeaveQuestion isDirty={isDirty} />
    </>
  );
};

describe("LeaveQuestion", () => {
  const open = (isDirty: boolean) =>
    render(
      <AppKitProvider>
        <NavigationProvider initial={{ view: "note" }}>
          <Drafting isDirty={isDirty} />
        </NavigationProvider>
      </AppKitProvider>
    );

  test("should ask before the menu drops a draft, and leave only on the answer", () => {
    open(true);
    expect(hasUnsavedWork()).toBe(true);
    fireEvent.click(screen.getByText("Menü"));
    screen.getByText("note");
    fireEvent.click(screen.getByRole("button", { name: "Ekranda kal" }));
    screen.getByText("note");
    fireEvent.click(screen.getByText("Menü"));
    fireEvent.click(screen.getByRole("button", { name: "Sil ve çık" }));
    screen.getByText("menu");
  });

  test("should let a clean screen go", () => {
    open(false);
    fireEvent.click(screen.getByText("Menü"));
    screen.getByText("menu");
  });
});

/** Lets a save and what follows it finish. */
const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
/** The question's buttons without its ✕, and the one that is the main button. */
const buttons = () => {
  const all = [
    ...(document
      .querySelector("dialog[open] footer")
      ?.querySelectorAll("button") ?? []),
  ];
  return {
    names: all.map((button) => button.textContent),
    main: all
      .filter((button) => button.className.includes("primary"))
      .map((button) => button.textContent),
    focused: document.activeElement?.textContent,
  };
};

describe("Kaydet ve çık", () => {
  type Route = { view: string };
  /** A form over a list; `after` is where its own save goes. */
  const Form = ({
    save,
    after,
  }: {
    save?: () => boolean | Promise<boolean>;
    after?: "back" | "navigate" | "replace";
  }) => {
    const nav = useNavigation<Route>();
    return (
      <>
        <p>{nav.route.view}</p>
        <button onClick={() => nav.navigate({ view: "form" })}>Yeni</button>
        <button onClick={() => nav.navigate({ view: "menu" })}>Menü</button>
        <button onClick={nav.back}>Geri</button>
        {nav.route.view === "form" && (
          <LeaveQuestion
            isDirty
            save={
              save &&
              (async () => {
                if (!(await save())) return false;
                if (after === "back") nav.back();
                else if (after !== undefined) nav[after]({ view: "record" });
                return true;
              })
            }
          />
        )}
      </>
    );
  };
  const open = (props: Parameters<typeof Form>[0]) => {
    render(
      <AppKitProvider>
        <NavigationProvider<Route> initial={{ view: "list" }}>
          <Form {...props} />
        </NavigationProvider>
      </AppKitProvider>
    );
    press("Yeni");
  };
  const view = () => document.querySelector("p")?.textContent;

  test("should be the main button, and go where the person was going", async () => {
    const save = vi.fn(() => true);
    open({ save });
    press("Menü");
    expect(buttons()).toEqual({
      names: ["Ekranda kal", "Sil ve çık", "Kaydet ve çık"],
      main: ["Kaydet ve çık"],
      focused: "Kaydet ve çık",
    });
    press("Kaydet ve çık");
    expect(screen.queryByRole("dialog")).toBeNull();
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(view()).toBe("menu");
  });

  test("should leave 'Ekranda kal' the main button of a screen without a save", () => {
    open({});
    press("Menü");
    expect(buttons()).toEqual({
      names: ["Sil ve çık", "Ekranda kal"],
      main: ["Ekranda kal"],
      focused: "Ekranda kal",
    });
  });

  test("should keep the screen when the save is refused, and ask again next time", async () => {
    open({ save: () => false });
    press("Menü");
    press("Kaydet ve çık");
    await settle();
    expect(view()).toBe("form");
    press("Menü");
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });

  test("should keep the screen and say why when the save throws", async () => {
    const said = vi.spyOn(toast, "error");
    open({ save: () => Promise.reject(new Error("Disk dolu.")) });
    press("Menü");
    press("Kaydet ve çık");
    await settle();
    expect(view()).toBe("form");
    expect(said).toHaveBeenCalledWith("Disk dolu.");
  });

  test.each([
    // The saved record stands in the form's place under the screen asked for.
    ["navigate", "Menü", "menu", "record"],
    ["replace", "Menü", "menu", "record"],
    ["back", "Menü", "menu", "list"],
    ["navigate", "Geri", "list", "list"],
    ["back", "Geri", "list", "list"],
  ] as const)(
    "should go on after a save that ends with %s, asked by %s",
    async (after, way, to, before) => {
      open({ save: () => true, after });
      press(way);
      press("Kaydet ve çık");
      await settle();
      expect(view()).toBe(to);
      press("Geri");
      expect(view()).toBe(before);
    }
  );

  test("should not ask about a save's own move at a session's exit", async () => {
    open({ save: () => true, after: "navigate" });
    render(<UnsavedWorkGuard />, { wrapper: Main });
    const action = vi.fn();
    act(() => askBeforeLosingWork(action));
    press("Kaydet ve çık");
    await settle();
    expect(view()).toBe("record");
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("should need the save of everything unsaved on view", () => {
    render(<Work isDirty />);
    open({ save: () => true });
    press("Menü");
    expect(buttons().main).toEqual(["Ekranda kal"]);
  });

  test("should do nothing when no move waits", async () => {
    const save = vi.fn(() => true);
    const Guarded = () => {
      const { saveAndProceed } = useLeaveGuard(true, save);
      return <button onClick={() => saveAndProceed?.()}>dene</button>;
    };
    render(
      <NavigationProvider initial={{ view: "x" }}>
        <Guarded />
      </NavigationProvider>
    );
    press("dene");
    await settle();
    expect(save).not.toHaveBeenCalled();
  });

  test("should go on with a session's exit once everything is saved, or stay", async () => {
    let isRight = false;
    render(<Work isDirty save={() => isRight} />);
    render(<UnsavedWorkGuard />, { wrapper: Main });
    const action = vi.fn();
    const stay = vi.fn();
    act(() => askBeforeLosingWork(action, stay));
    expect(buttons().main).toEqual(["Kaydet ve çık"]);
    press("Kaydet ve çık");
    await settle();
    expect([action.mock.calls.length, stay.mock.calls.length]).toEqual([0, 1]);
    isRight = true;
    act(() => askBeforeLosingWork(action, stay));
    press("Kaydet ve çık");
    await settle();
    expect(action).toHaveBeenCalledTimes(1);
    // Nothing was dropped, so nothing was agreed to: the next loss is asked about.
    askBeforeLosingWork(action);
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("should save nothing without a question", async () => {
    const save = vi.fn(() => true);
    render(<Work isDirty save={save} />);
    await act(() => saveAtLossQuestion());
    expect(save).not.toHaveBeenCalled();
  });
});

describe("useUnsavedWork", () => {
  test("should count the dirty screens on view", () => {
    expect(hasUnsavedWork()).toBe(false);
    const first = render(<Work isDirty />);
    const second = render(<Work isDirty />);
    expect(hasUnsavedWork()).toBe(true);
    first.unmount();
    expect(hasUnsavedWork()).toBe(true);
    second.rerender(<Work isDirty={false} />);
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should not count a clean screen", () => {
    render(<Work isDirty={false} />);
    expect(hasUnsavedWork()).toBe(false);
  });
});

describe("WriteFormDialog", () => {
  // Guard: the window closed over a half-filled dialog without a word.
  test("should count what was typed into it while it is open", () => {
    const at = (isOpen: boolean, isDirty?: boolean) => (
      <AppKitProvider>
        <WriteFormDialog
          isOpen={isOpen}
          onClose={vi.fn()}
          title="Ödeme"
          submitLabel="Kaydet"
          onSubmit={vi.fn()}
          isDirty={isDirty}
        >
          <input aria-label="Tutar" />
        </WriteFormDialog>
      </AppKitProvider>
    );
    const view = render(at(true));
    expect(hasUnsavedWork()).toBe(false);
    view.rerender(at(true, true));
    expect(hasUnsavedWork()).toBe(true);
    view.rerender(at(false, true));
    expect(hasUnsavedWork()).toBe(false);
  });
});

describe("askBeforeLosingWork", () => {
  test("should run the action at once when nothing is unsaved", () => {
    const action = vi.fn();
    askBeforeLosingWork(action);
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("should ask first while something is unsaved, and run the action on going on", () => {
    render(<Work isDirty />);
    const { result } = renderHook(() => useLossQuestion());
    const action = vi.fn();
    const stay = vi.fn();
    act(() => {
      askBeforeLosingWork(action, stay);
    });
    expect(action).not.toHaveBeenCalled();
    expect(result.current).not.toBeNull();
    act(() => {
      answerLossQuestion(true);
    });
    expect(result.current).toBeNull();
    expect(action).toHaveBeenCalledTimes(1);
    expect(stay).not.toHaveBeenCalled();
  });

  test("should run stay on staying with the work", () => {
    render(<Work isDirty />);
    const action = vi.fn();
    const stay = vi.fn();
    askBeforeLosingWork(action, stay);
    answerLossQuestion(false);
    expect(action).not.toHaveBeenCalled();
    expect(stay).toHaveBeenCalledTimes(1);
  });

  test("should do nothing on staying without a stay", () => {
    render(<Work isDirty />);
    const action = vi.fn();
    askBeforeLosingWork(action);
    answerLossQuestion(false);
    expect(action).not.toHaveBeenCalled();
  });

  test("should not ask again once the loss was agreed to, until reset", () => {
    render(<Work isDirty />);
    const action = vi.fn();
    askBeforeLosingWork(action);
    answerLossQuestion(true);
    askBeforeLosingWork(action);
    expect(action).toHaveBeenCalledTimes(2);
    resetLossAcceptance();
    askBeforeLosingWork(action);
    expect(action).toHaveBeenCalledTimes(2);
  });
});

describe("answerLossQuestion", () => {
  test("should do nothing without a question", () => {
    const { result } = renderHook(() => useLossQuestion());
    act(() => {
      answerLossQuestion(true);
    });
    expect(result.current).toBeNull();
  });
});

describe("signInKeepingWork", () => {
  test("should sign in at once without a locked user", async () => {
    const signIn = vi.fn(() => Promise.resolve({ ok: true }));
    await expect(signInKeepingWork(null, "0002", signIn)).resolves.toEqual({
      ok: true,
    });
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  test("should sign the locked user in again without asking", async () => {
    render(<Work isDirty />);
    const signIn = vi.fn(() => Promise.resolve({ ok: true }));
    await expect(signInKeepingWork("0001", "0001", signIn)).resolves.toEqual({
      ok: true,
    });
  });

  test("should sign another user in at once when nothing is unsaved", async () => {
    const signIn = vi.fn(() => Promise.resolve({ ok: false }));
    await expect(signInKeepingWork("0001", "0002", signIn)).resolves.toEqual({
      ok: false,
    });
  });

  test("should ask before another user signs in over unsaved work", async () => {
    render(<Work isDirty />);
    const { result } = renderHook(() => useLossQuestion());
    const signIn = vi.fn(() => Promise.resolve({ ok: true }));
    let signedIn: Promise<{ ok: boolean } | null> = Promise.resolve(null);
    act(() => {
      signedIn = signInKeepingWork("0001", "0002", signIn);
    });
    expect(signIn).not.toHaveBeenCalled();
    expect(result.current).not.toBeNull();
    act(() => {
      answerLossQuestion(true);
    });
    await expect(signedIn).resolves.toEqual({ ok: true });
    // A session began: the next loss is asked about again.
    const action = vi.fn();
    askBeforeLosingWork(action);
    expect(action).not.toHaveBeenCalled();
  });

  test("should keep the agreement after a failed sign-in", async () => {
    render(<Work isDirty />);
    const signIn = vi.fn(() => Promise.resolve({ ok: false }));
    const signedIn = signInKeepingWork("0001", "0002", signIn);
    answerLossQuestion(true);
    await expect(signedIn).resolves.toEqual({ ok: false });
    const action = vi.fn();
    askBeforeLosingWork(action);
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("should answer null when the user stays with the work", async () => {
    render(<Work isDirty />);
    const signIn = vi.fn(() => Promise.resolve({ ok: true }));
    const signedIn = signInKeepingWork("0001", "0002", signIn);
    answerLossQuestion(false);
    await expect(signedIn).resolves.toBeNull();
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe("UnsavedWorkGuard", () => {
  test("should show nothing while nothing is asked", async () => {
    render(<UnsavedWorkGuard />, { wrapper: Main });
    expect(screen.queryByRole("button", { name: "Sil ve çık" })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should ask and go on with the action on confirm", async () => {
    render(<Work isDirty />);
    render(<UnsavedWorkGuard />, { wrapper: Main });
    const action = vi.fn();
    act(() => {
      askBeforeLosingWork(action);
    });
    expect(screen.getByText("Yazdıklarınız kaydedilmedi").textContent).toBe(
      "Yazdıklarınız kaydedilmedi"
    );
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Sil ve çık" }));
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("should stay with the work on cancel", () => {
    render(<Work isDirty />);
    render(<UnsavedWorkGuard />);
    const action = vi.fn();
    const stay = vi.fn();
    act(() => {
      askBeforeLosingWork(action, stay);
    });
    fireEvent.click(screen.getByRole("button", { name: "Ekranda kal" }));
    expect(stay).toHaveBeenCalledTimes(1);
    expect(action).not.toHaveBeenCalled();
  });

  test("should ask in the provider's words", () => {
    render(<Work isDirty />);
    render(
      <AppKitProvider labels={{ unsavedWork: { confirm: "Discard" } }}>
        <UnsavedWorkGuard />
      </AppKitProvider>
    );
    act(() => {
      askBeforeLosingWork(() => undefined);
    });
    expect(screen.getByRole("button", { name: "Discard" }).textContent).toBe(
      "Discard"
    );
  });

  test("should refuse to unload only while something is unsaved", () => {
    const { unmount } = render(<UnsavedWorkGuard />);
    expect(unload().defaultPrevented).toBe(false);
    const work = render(<Work isDirty />);
    expect(unload().defaultPrevented).toBe(true);
    work.unmount();
    expect(unload().defaultPrevented).toBe(false);
    render(<Work isDirty />);
    unmount();
    expect(unload().defaultPrevented).toBe(false);
  });
});

describe("UnsavedQuestion", () => {
  // Guard: "Sil ve kapat" turned into "Sil ve çık", and the save went, while the dialog faded out.
  test("keeps its words and buttons until it is gone, and asks anew the next time", () => {
    const at = (isOpen: boolean, isClosing: boolean, onSave?: () => void) => (
      <AppKitProvider>
        <UnsavedQuestion
          isOpen={isOpen}
          isClosing={isClosing}
          onStay={vi.fn()}
          onLeave={vi.fn()}
          onSave={onSave}
        />
      </AppKitProvider>
    );
    const save = vi.fn();
    const words = () => document.querySelector("dialog")?.textContent ?? "";
    const { rerender } = render(at(true, true, save));
    const asked = words();
    expect(asked).toContain("Sil ve kapat");
    expect(asked).toContain("Kaydet ve kapat");

    rerender(at(false, false));
    expect(words()).toBe(asked);
    fireEvent.click(screen.getByText("Kaydet ve kapat"));
    expect(save).not.toHaveBeenCalled();

    rerender(at(true, false));
    expect(words()).toContain("Sil ve çık");
    expect(words()).not.toContain("Kaydet ve");
  });
});

describe("RecordPage with a draft in a tab", () => {
  const Record = ({
    isDirty,
    save,
    onTabChange,
  }: {
    isDirty: boolean;
    save?: SaveWork;
    onTabChange?: (id: string) => void;
  }) => (
    <AppKitProvider>
      <NavigationProvider initial={{ view: "record" }}>
        <RecordPage
          title="Kayıt"
          tabs={[
            {
              id: "form",
              label: "Form",
              content: <LeaveQuestion isDirty={isDirty} save={save} />,
            },
            { id: "past", label: "Geçmiş", content: <p>eskiler</p> },
          ]}
          {...(onTabChange === undefined ? {} : { onTabChange })}
        />
      </NavigationProvider>
    </AppKitProvider>
  );
  const past = () => screen.getByRole("tab", { name: "Geçmiş" });

  test("should ask before a change of tab drops it", () => {
    const onTabChange = vi.fn();
    render(<Record isDirty onTabChange={onTabChange} />);
    fireEvent.click(past());
    fireEvent.click(screen.getByRole("button", { name: "Ekranda kal" }));
    expect(screen.queryByText("eskiler")).toBeNull();
    expect(onTabChange).not.toHaveBeenCalled();
    fireEvent.click(past());
    fireEvent.click(screen.getByRole("button", { name: "Sil ve çık" }));
    screen.getByText("eskiler");
    expect(onTabChange).toHaveBeenCalledWith("past");
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should ask nothing when the tab on view is pressed again", () => {
    const onTabChange = vi.fn();
    render(<Record isDirty onTabChange={onTabChange} />);
    fireEvent.click(screen.getByRole("tab", { name: "Form" }));
    expect(screen.queryByRole("button", { name: "Sil ve çık" })).toBeNull();
    expect(onTabChange).not.toHaveBeenCalled();
    expect(hasUnsavedWork()).toBe(true);
  });

  test("should save it first and then change the tab, or stay", async () => {
    let isRight = false;
    render(<Record isDirty save={() => isRight} />);
    fireEvent.click(past());
    press("Kaydet ve çık");
    await settle();
    expect(screen.queryByText("eskiler")).toBeNull();
    isRight = true;
    fireEvent.click(past());
    press("Kaydet ve çık");
    await settle();
    screen.getByText("eskiler");
  });

  test("should change the tab of a clean one at once", () => {
    render(<Record isDirty={false} />);
    fireEvent.click(past());
    screen.getByText("eskiler");
  });
});

// Guard (8.34): the question came while the last line was being written by the press that left it.
describe("a save under way", () => {
  /** A request of the page, answered when the test says. */
  const saving = () => {
    let answer: () => void = () => undefined;
    void pageRequests.track(
      new Promise<void>((resolve) => {
        answer = resolve;
      })
    );
    return async (): Promise<void> => {
      await act(async () => answer());
    };
  };
  const asked = () => screen.queryByRole("button", { name: "Ekranda kal" });
  const Menu = ({ isDirty }: { isDirty: boolean }) => (
    <AppKitProvider>
      <NavigationProvider initial={{ view: "note" }}>
        <Drafting isDirty={isDirty} />
      </NavigationProvider>
    </AppKitProvider>
  );

  test("is waited for before the menu: written, nothing is asked", async () => {
    const { rerender } = render(<Menu isDirty />);
    const answer = saving();
    fireEvent.click(screen.getByText("Menü"));
    screen.getByText("note");
    rerender(<Menu isDirty={false} />);
    await answer();
    await waitFor(() => screen.getByText("menu"));
    expect(asked()).toBeNull();
  });

  test("that failed is asked about", async () => {
    render(<Menu isDirty />);
    const answer = saving();
    fireEvent.click(screen.getByText("Menü"));
    expect(asked()).toBeNull();
    await answer();
    await waitFor(() => expect(asked()).not.toBeNull());
    screen.getByText("note");
  });

  test("is waited for before a session's exit and a record's other tab", async () => {
    const Record = ({ isDirty }: { isDirty: boolean }) => (
      <AppKitProvider>
        <NavigationProvider initial={{ view: "record" }}>
          <RecordPage
            title="Kayıt"
            tabs={[
              {
                id: "form",
                label: "Form",
                content: <LeaveQuestion isDirty={isDirty} />,
              },
              { id: "past", label: "Geçmiş", content: <p>eskiler</p> },
            ]}
          />
        </NavigationProvider>
      </AppKitProvider>
    );
    const { rerender } = render(<Record isDirty />);
    const answer = saving();
    const exit = vi.fn();
    askBeforeLosingWork(exit);
    fireEvent.click(screen.getByRole("tab", { name: "Geçmiş" }));
    expect(exit).not.toHaveBeenCalled();
    rerender(<Record isDirty={false} />);
    await answer();
    await waitFor(() => screen.getByText("eskiler"));
    await waitFor(() => expect(exit).toHaveBeenCalled());
    expect(asked()).toBeNull();
  });
});
