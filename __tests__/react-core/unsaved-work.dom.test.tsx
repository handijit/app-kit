import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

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
  useLossQuestion,
  useNavigation,
  useUnsavedWork,
  WriteFormDialog,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { Main } from "./support";

/** A screen holding unsaved changes while `isDirty`. */
const Work = ({ isDirty }: { isDirty: boolean }) => {
  useUnsavedWork(isDirty);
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
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    screen.getByText("note");
    fireEvent.click(screen.getByText("Menü"));
    fireEvent.click(
      screen.getByRole("button", { name: "Kaydetmeden devam et" })
    );
    screen.getByText("menu");
  });

  test("should let a clean screen go", () => {
    open(false);
    fireEvent.click(screen.getByText("Menü"));
    screen.getByText("menu");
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
    expect(
      screen.queryByRole("button", { name: "Kaydetmeden devam et" })
    ).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should ask and go on with the action on confirm", async () => {
    render(<Work isDirty />);
    render(<UnsavedWorkGuard />, { wrapper: Main });
    const action = vi.fn();
    act(() => {
      askBeforeLosingWork(action);
    });
    expect(
      screen.getByText("Kaydedilmemiş değişiklikler var").textContent
    ).toBe("Kaydedilmemiş değişiklikler var");
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(
      screen.getByRole("button", { name: "Kaydetmeden devam et" })
    );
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
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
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

describe("RecordPage with a draft in a tab", () => {
  const Record = ({
    isDirty,
    onTabChange,
  }: {
    isDirty: boolean;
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
              content: <LeaveQuestion isDirty={isDirty} />,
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
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(screen.queryByText("eskiler")).toBeNull();
    expect(onTabChange).not.toHaveBeenCalled();
    fireEvent.click(past());
    fireEvent.click(
      screen.getByRole("button", { name: "Kaydetmeden devam et" })
    );
    screen.getByText("eskiler");
    expect(onTabChange).toHaveBeenCalledWith("past");
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should change the tab of a clean one at once", () => {
    render(<Record isDirty={false} />);
    fireEvent.click(past());
    screen.getByText("eskiler");
  });
});
