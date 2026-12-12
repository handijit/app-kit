import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  createDraftStore,
  DraftNotice,
  memoryStorage,
  RECORD_TEXTS,
  RecordTextsProvider,
  useDraft,
} from "../../lib/records";
import type { DraftStore, UseDraftOptions } from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import { Ui } from "./support/ui";

const T = RECORD_TEXTS.drafts;

type Value = { name: string };

const setup = (
  initial: Partial<UseDraftOptions<Value>> = {},
  store: DraftStore = createDraftStore({ storage: memoryStorage() })
) => {
  const view = renderHook(
    (props: UseDraftOptions<Value>) => useDraft<Value>(props),
    {
      initialProps: {
        key: "cari:new",
        value: { name: "" },
        isDirty: false,
        store,
        ...initial,
      },
    }
  );
  return { ...view, store };
};

describe("useDraft", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-13T11:05:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("should keep a dirty form's value a moment after typing pauses", () => {
    const { result, rerender, store } = setup();
    expect(result.current.draft).toBeNull();
    rerender({ key: "cari:new", value: { name: "A" }, isDirty: true, store });
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(store.load("cari:new")).toBeNull();
    expect(result.current.savedAt).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(store.load<Value>("cari:new")?.value).toEqual({ name: "A" });
    expect(result.current.savedAt).toBe(Date.now());
  });

  test("should keep it at a given delay, and at once when the window hides or quits", () => {
    const { rerender, store } = setup({ delayMs: 50 });
    rerender({
      key: "cari:new",
      value: { name: "A" },
      isDirty: true,
      store,
      delayMs: 50,
    });
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(store.load<Value>("cari:new")?.value).toEqual({ name: "A" });
    rerender({
      key: "cari:new",
      value: { name: "AB" },
      isDirty: true,
      store,
      delayMs: 50,
    });
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(store.load<Value>("cari:new")?.value).toEqual({ name: "AB" });
    rerender({
      key: "cari:new",
      value: { name: "ABC" },
      isDirty: true,
      store,
      delayMs: 50,
    });
    act(() => {
      window.dispatchEvent(new Event("beforeunload"));
    });
    expect(store.load<Value>("cari:new")?.value).toEqual({ name: "ABC" });
  });

  test("should keep nothing for a clean form or without a key", () => {
    const store = createDraftStore({ storage: memoryStorage() });
    const save = vi.spyOn(store, "save");
    const { rerender, unmount } = setup({ key: null }, store);
    rerender({ key: null, value: { name: "A" }, isDirty: true, store });
    act(() => {
      vi.advanceTimersByTime(1_000);
      window.dispatchEvent(new Event("pagehide"));
    });
    rerender({ key: "x", value: { name: "A" }, isDirty: false, store });
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    unmount();
    expect(save).not.toHaveBeenCalled();
  });

  test("should keep the value at once when the form closes, and offer it the next time", () => {
    const { rerender, unmount, store } = setup();
    rerender({
      key: "cari:new",
      value: { name: "Yarım" },
      isDirty: true,
      store,
    });
    unmount();
    expect(store.keys()).toEqual(["cari:new"]);
    const next = setup({}, store);
    expect(next.result.current.draft).toEqual({
      value: { name: "Yarım" },
      savedAt: Date.now(),
    });
    let restored: Value | null = null;
    act(() => {
      restored = next.result.current.restore();
    });
    expect(restored).toEqual({ name: "Yarım" });
    expect(next.result.current.draft).toBeNull();
    expect(next.result.current.restore()).toBeNull();
  });

  test("should throw a found draft away, but not edits kept since the form opened", () => {
    const store = createDraftStore({ storage: memoryStorage() });
    store.save("cari:new", { name: "Eski" });
    const first = setup({}, store);
    act(() => {
      first.result.current.discard();
    });
    expect(first.result.current.draft).toBeNull();
    expect(store.load("cari:new")).toBeNull();
    first.unmount();

    store.save("cari:new", { name: "Eski" });
    const second = setup({}, store);
    expect(second.result.current.draft?.value).toEqual({ name: "Eski" });
    second.rerender({
      key: "cari:new",
      value: { name: "Yeni" },
      isDirty: true,
      store,
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    act(() => {
      second.result.current.discard();
    });
    // The new edits replaced the found draft; they stay.
    expect(store.load<Value>("cari:new")?.value).toEqual({ name: "Yeni" });
  });

  test("should drop the draft when the form is saved and keep nothing more of that value", () => {
    const { result, rerender, unmount, store } = setup();
    rerender({ key: "cari:new", value: { name: "A" }, isDirty: true, store });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.savedAt).not.toBeNull();
    act(() => {
      result.current.clear();
    });
    expect(store.load("cari:new")).toBeNull();
    expect(result.current.savedAt).toBeNull();
    // Closing before isDirty turns false keeps nothing of the cleared value.
    unmount();
    expect(store.load("cari:new")).toBeNull();
  });

  test("should keep a changed value after a clear, and drop the draft when the form turns clean", () => {
    const { result, rerender, store } = setup();
    rerender({ key: "cari:new", value: { name: "A" }, isDirty: true, store });
    act(() => {
      result.current.clear();
    });
    rerender({ key: "cari:new", value: { name: "B" }, isDirty: true, store });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(store.load<Value>("cari:new")?.value).toEqual({ name: "B" });
    rerender({ key: "cari:new", value: { name: "" }, isDirty: false, store });
    expect(store.load("cari:new")).toBeNull();
    expect(result.current.savedAt).toBeNull();
  });

  test("should keep the old form's draft and look for the new one's when the key changes", () => {
    const store = createDraftStore({ storage: memoryStorage() });
    store.save("cari:edit:2", { name: "İki" });
    const { result, rerender } = setup({}, store);
    rerender({ key: "cari:new", value: { name: "A" }, isDirty: true, store });
    rerender({
      key: "cari:edit:2",
      value: { name: "A" },
      isDirty: true,
      store,
    });
    expect(store.load<Value>("cari:new")?.value).toEqual({ name: "A" });
    expect(result.current.draft?.value).toEqual({ name: "İki" });
    // The form that is no longer dirty under a new key drops nothing.
    rerender({ key: null, value: { name: "A" }, isDirty: false, store });
    expect(result.current.draft).toBeNull();
    expect(store.load<Value>("cari:edit:2")?.value).toEqual({ name: "A" });
    act(() => {
      result.current.discard();
      result.current.clear();
    });
    expect(store.load<Value>("cari:edit:2")?.value).toEqual({ name: "A" });
  });

  test("should not claim a value is kept when the storage refuses it", () => {
    const store = createDraftStore({ storage: memoryStorage() });
    vi.spyOn(store, "save").mockReturnValue(false);
    const { result, rerender } = setup({}, store);
    rerender({ key: "cari:new", value: { name: "A" }, isDirty: true, store });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.savedAt).toBeNull();
  });

  test("should use one store of the window's localStorage by default", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    const first = renderHook(() =>
      useDraft({ key: "a", value: 1, isDirty: true })
    );
    act(() => {
      vi.advanceTimersByTime(400);
    });
    first.unmount();
    const second = renderHook(() =>
      useDraft({ key: "a", value: 2, isDirty: false })
    );
    expect(second.result.current.draft?.value).toBe(1);
  });
});

describe("DraftNotice", () => {
  test("should show nothing without a draft", () => {
    const { container } = render(
      <DraftNotice
        draft={null}
        onRestore={() => undefined}
        onDiscard={() => undefined}
      />
    );
    expect(container.innerHTML).toBe("");
  });

  test("should offer the draft back with when it was kept, and its buttons never submit", async () => {
    const onRestore = vi.fn();
    const onDiscard = vi.fn();
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    render(
      <Ui>
        <form
          aria-label="Form"
          onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)}
        >
          <DraftNotice
            draft={{ savedAt: Date.parse("2026-11-13T11:05:00.000Z") }}
            onRestore={onRestore}
            onDiscard={onDiscard}
          />
        </form>
      </Ui>
    );
    expect(screen.getByText(T.title)).toBeTruthy();
    expect(screen.getByText(T.found("13.11.2026 14:05"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.restore }));
    fireEvent.click(screen.getByRole("button", { name: T.discard }));
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should take the program's time format and words", () => {
    render(
      <RecordTextsProvider texts={{ drafts: { restore: "Geri yükle" } }}>
        <DraftNotice
          draft={{ savedAt: 0 }}
          onRestore={() => undefined}
          onDiscard={() => undefined}
          formatTime={(savedAt) => `#${String(savedAt)}`}
        />
      </RecordTextsProvider>
    );
    expect(screen.getByText(T.found("#0"))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Geri yükle" })).toBeTruthy();
  });
});
